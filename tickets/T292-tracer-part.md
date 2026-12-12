# T292: カーブトレーサーの部品

## 目的
T291 の素子を、実験室の盤に置ける部品「カーブトレーサー」にする。設定のシートで「測るもの」と「直列の抵抗」を選べ、評価の結果に I-V の線が入る(グラフは T293)。仕様は `docs/spec/3.60-curve-tracer.md` の「カーブトレーサーの部品」。

## 読むもの
- `docs/spec/3.60-curve-tracer.md`
- `docs/arch/board.md` の部品の表(`keyboard` の行)と 45 行目あたりの「実験室だけ」の段落、`boardToNetlist` の段落
- `docs/arch/ui-lab.md` の「設定」の口(`openSourceSheet`・`openKeyboardSheet`)
- `docs/arch/stages.md` の「実験室だけの部品」
- `tickets/done/T283-keyboard-part.md` の実装メモ(鍵盤の部品を足したときに触った所。ここを手本にする)
- `src/sim/tracer.ts`(T291)

## 作るもの
- **部品 `tracer`**: `PartType` に足す。本体・本体の点は鍵盤と同じ。端子 com (0,0)・plus (3,−1)・step (3,1)。記号は箱に小さな画面と曲線(部品と一緒に回す)、端子の印「−」「+」「B」(`terminalMarks.ts` が回さずに描く)。焼けない。
  - `LAB_ONLY_TYPES` に入れ、実験室で 1 個まで。`PRICES`・`PART_DEBUT_STAGE`・ショップの部品には入れない。トレイに出すかは `labUnlockedTypes(save)` が決める(キットを持っている・全開放。T295 で品物とつなぐまでは鍵盤と同じ扱いで `KIT_SYNTH_ID` を見ない仮の条件でよい。save なしは全部)。
  - 部品の設定は新しい欄 `PlacedPart.tracer?: TracerParams`(`{ mode: 'two' | 'npn'; ohms: 100 | 1000 }`。既定 `DEFAULT_TRACER_PARAMS` = 2 端子・1 kΩ。`board/tracer.ts`)。セーブ・回路のファイル・共有の URL・貼り付け・元に戻すで失われないようにする(読むときは不正な値を既定に直す)。
- **ネットリスト**: `{ kind: 'tracer', id, plus, step, mode, ohms, durationS }`(`durationS` は `ctx.durationS`、なければ 2)。**com の端子の格子点は GND と同じ節点**にする(GND マーカーと同じ扱い)。
- **評価**: `Evaluation.ivCurves: IvCurve[] | null`(盤にトレーサーがあれば `tracerCurves` の結果、なければ null。issues があれば null)。焼ける判定(`burned`)はいまの仕組みのまま(直列 100 Ω の LED は焼ける)。
- **設定のシート**: 部品を選ぶとツールバーに「設定」(信号源・鍵盤と同じ口)。`screens/tracerSheet.ts` の `openTracerSheet` に「測るもの」(2 端子 / トランジスタ)と「直列の抵抗」(1 kΩ / 100 Ω。100 Ω の下に小さく「LED は焼けることがあります」)のチップ。変更は履歴 1 件にまとめる。
- 名前札「トレーサー 2 端子」「トレーサー トランジスタ」(`ui/format.ts`)。部品カード(トレイの説明)は「素子の I-V 特性を描く。− は GND」。
- `docs/arch/board.md`(表に `tracer`)・`docs/arch/stages.md`・`docs/arch/ui-lab.md` を更新する。

## テスト
- 置ける数: 実験室は 1 個、2 個目は置けない。ほかの面は 0。
- 盤の評価(`evaluateBoard(LAB_STAGE を観測時間 2 s にしたもの, 盤)`): トレーサー(2 端子・1 kΩ)の + に直接ダイオードのアノード、カソードを GND の行へ配線(− の端子はつながない)。`ivCurves` が 1 本で、t = 0.5 の点で v = 0.79208・i = 9.2079 mA(T291 と同じ)。− の端子だけを GND につないでも同じ。
- 直列 100 Ω・LED で `burned` に LED が入る。1 kΩ では入らない。
- `tracer` の欄がセーブ・回路のファイル・共有の URL を通して残る。壊れた値(`ohms: 5`)は既定に直る。
- トレーサーがない盤は `ivCurves` が null。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室で、トレーサーを置き、回して、設定のシートを開いて切り替えられる(スクショはスマホ幅で 1 枚まで)
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- グラフの I-V(T293)、XY の電流計(T294)、品物・回路例(T295)

## 実装メモ
- 部品は鍵盤(T283)の写し。設定は `PlacedPart.tracer`(`board/tracer.ts`。読み込みは `readTracerParams` で壊れた欄を既定に直す。`save.ts`・`validateParse.ts` が呼ぶ。回路ファイル・共有 URL・貼り付けは `parseBoard`/スプレッドで残る)。com は `boardToNetlist` が GND と union する。
- `Evaluation.ivCurves` を足した(`evaluate.ts` の `curvesOf`。盤の素子が `tracer` のときだけ)。`labUnlockedTypes` は触らず、トレーサーはいつもトレイに出る(T295 でキットの持ち物とつなぐ)。設定シートは `tracerSheet.ts`、データシート・部品カードも足した。
- 気になる点: トランジスタの設定で B を空けたままだと、ベース電流 × 100 MΩ(20 µA で 2 kV)で「火花が飛びそうです」の警告が出る(仕様どおり。数値は変えていない)。回路例ではベースをつなぐので出ないが、設定を切り替えた直後は出る。気になるなら T295 で扱う。
- プレビュー(実験室)で、置く・回す・設定のシートで切り替え(2 回の変更が元に戻す 1 回で戻る)・名前札・端子の印を確かめた。`kitSamples.test.ts` の「1 秒分が 500 ms 以内」は全体実行で 508 ms と 1 回落ちたが、単独では通る(負荷のゆらぎ)。
