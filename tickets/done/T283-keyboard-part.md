# T283: 鍵盤の部品(盤・記号・部品カード・設定・実験室)

## 目的
T282 の鍵盤の素子を、実験室の盤に置ける 3 端子の部品にする。測定(▶ 出力・▶ 発音)では「測定で押す音」を観測時間の 60 % まで押した形で計算し、グラフで音量の形が見えるようにする。弾いたその場で鳴らすパネルは T285、ショップのキットは T286。仕様は `docs/spec.md` の「シンセのキット(フェーズ 3.58)」の「鍵盤の部品」。

## 読むもの
- `docs/spec.md` の「シンセのキット(フェーズ 3.58)」
- `docs/arch/sim.md` の 3.3(T282 で足した `keyboard`)、`docs/arch/board.md`(部品の表・端子・`params`)、`docs/architecture.md` の 10 節
- `tickets/done/T282-keyboard-sim.md`・`tickets/done/T247-delay-part.md` の実装メモ(新しい部品を足したときに触った所。T247 のコミット `git show --stat $(git log --format=%h --grep="^T247" | tail -1)` に触ったファイルの一覧がある)
- 信号源(`acSource`)を扱っているファイル(`grep -rl "acSource" src | grep -v test | grep -v sim/`)のうち、部品の種類・記号・名前札・`params`・設定のシートの所。特に `src/ui/screens/sourceSheet.ts`・`labMode.ts`(信号源の設定)、`src/stages/lab.ts`(`labSourceHzMax`・`labDtFor`)

## 作るもの
- **部品の種類**: `PartType` に `keyboard`、表示名「鍵盤」。値はない。`params` に `SourceParams` を持つ(`wave` は `'square' | 'triangle' | 'saw' | 'sine'`、`amplitude` は 5 固定、`hz` は「測定で押す音」)。置いたときの既定は `{ wave: 'saw', amplitude: 5, hz: 440 }`。
- **端子と本体**: 乗算器を左右に反転した形。com (0,0)・out (3,−1)・gate (3,1)、本体の点は乗算器と同じ大きさの箱。端子の並びは com・out・gate。
- **ネットリスト**: `{ kind: 'keyboard', id, out, gate, com, wave, amplitude, hz, notes }`。`notes` は測定用に `[{ t: 0, hz }, { t: 0.6 · duration, hz: null }]`(`NetlistContext` に観測時間がなければ足す)。
- **配線ごとの電流**(`partTerminalCurrents`): out は `<id>:out`、gate は `<id>:gate`、com は 2 つの和の逆向き。
- **電位の色**(`definedNodes`): out・gate は com に対して決まる(信号源と同じ扱い)。
- **記号**: 乗算器と同じ大きさの箱に、白鍵 3〜4 本と黒鍵の小さな絵。端子の印「音」「ゲート」(回し戻して読める向き)。部品の文字は「鍵盤 のこぎり波」のように波の形。4 方向の回転で崩れないこと。
- **焼ける**: 焼けない(信号源と同じ)。
- **実験室**: `LAB_ONLY_TYPES` に入れ、1 個まで。トレイに出すかは T286 でキットを持っているかで決めるので、この時点では実験室・全開放でいつも出す。`PRICES`・`PART_DEBUT_STAGE`・在庫・ショップには入れない。パズルの面・自作の問題の部品には出さない。
- **設定のシート**: 盤で鍵盤を選ぶとツールバーに「設定」(信号源と同じ口)。中身は「波の形」(方形波・三角波・のこぎり波・正弦波のチップ)と「測定で押す音」(C3〜C6 の白鍵の音名と Hz。例「ラ A4 440 Hz」。初めは A4)。変更は信号源のシートと同じく開いている間の履歴 1 件にまとめる。
- **観測の刻み**: `labSourceHzMax` が鍵盤の `hz` も見る(信号源と同じに刻みを細かくする)。
- **部品カード**: 「押した鍵の高さの波(音)と、押している間 9 V になる電圧(ゲート)を出す。ゲートでコンデンサを充電すると音量の形(エンベロープ)になり、乗算器で音に掛けると、押した間だけ鳴るシンセになる。実験室では、画面の鍵盤やパソコンのキーで弾ける」と小さな波形(のこぎり波と、その下にゲートの四角)。
- **データシート**(`partSpecs.ts`): 音 ±5 V・内部抵抗 0.1 Ω・平均律で A4 = 440 Hz・1 音ずつ(後から押した鍵が優先)・押していない間も直前の高さで鳴る。ゲート 9 V・内部抵抗 100 Ω。測定では「測定で押す音」を観測時間の 60 % まで押す。
- **学ぶの記号**(`learnSymbolLayout.ts` など): 型の網羅のために要る分だけ。
- セーブ・回路ファイル・共有の URL で、鍵盤を含む盤面が読み書きできること(`params.wave` が `saw` でも)。
- `docs/arch/board.md` の部品の表・`LAB_ONLY_TYPES` の段落と、触った節を書き換える。

## テスト
- 端子の位置・本体の点・回転(4 方向)、`placementConflict`、置けるどの位置・向きからでも回せる。
- `boardToNetlist`: 盤に鍵盤(`hz: 1000`・方形波)、out–com に 1 kΩ、gate–com に 1 kΩ、com を接地、測定点を out と gate に。観測 0.01 s の `boardToNetlist` を `simulate`(刻み 1e-5)に通すと、out はステップ 0〜49 が約 +5 V・50〜99 が約 −5 V、gate は t < 0.006 で 8.1818 V・t ≧ 0.006 で 0 V。
- `partTerminalCurrents` と `definedNodes`。
- 名前札(「鍵盤 のこぎり波」)・`params` の保存と読み込み・回路ファイルの書き出しと読み込み。
- 実験室で 2 個目の鍵盤は置けない。パズルの面のトレイ・自作の問題の部品に出ない。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(観測 0.5 s)で、鍵盤 → のこぎり波、ゲート → 10 kΩ → 4.7 µF(接地)を組み、測定点を音とコンデンサに置くと、グラフに 440 Hz ののこぎり波と、0.3 s まで上がって下がるコンデンサの電圧が出る。スピーカー(8 Ω)を音に 1 kΩ を挟んでつなぎ「🔊」で鳴る(スクショ 1 枚)
- [ ] 記号・文字が 4 方向の回転で崩れない(スマホ幅のスクショで確かめる)
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 弾いたその場で鳴らすこと・鍵盤のパネル(T284・T285)
- キットを持っているかでトレイに出すかを変えること・回路例(T286)
- 実験室の信号源(`acSource`)の波の形にのこぎり波を出すこと

## 実装メモ
- 鍵盤は `catalog.ts` で `gate()` を土台に端子だけ差し替え(com・out・gate)、`placeable: false` + `LAB_ONLY_TYPES`。実験室の上限は `stages/types.ts` の `LAB_LIMITS` で 1 個。`board/keyboard.ts` に定数(`KEYBOARD_AMPLITUDE`・`KEY_HOLD_RATIO` = 0.6・`DEFAULT_KEYBOARD_PARAMS`)と音名(`KEY_NOTES`)。
- `NetlistContext.durationS` を足し、`netlistContextOf` が入れる(なければ押しっぱなし)。端子の印「音」「ゲート」は文字なので `ui/board/terminalMarks.ts` が回さずに描く。名前札は箱が高いので `labelCands.ts` の距離・間隔を 58 に(鍵盤だけ)。
- 設定は `sourceSheet.ts` が鍵盤を `keyboardSheet.ts` へ渡す。部品カードは `partCardKeyboard.ts`。プレビュー(観測 0.5 s)で、のこぎり波 440 Hz と 0.3 s まで上がって下がるコンデンサの電圧、スピーカー付きの回路、4 方向の記号(スマホ幅)、設定シート(2 回の変更が履歴 1 件)を確かめた。
- トレイの鍵盤は T283 時点では実験室・全開放でいつも出る。キットの持ち物で出し分けるのは T286。実験室のセーブから鍵盤を読むのは `params` 経由で既に通る(`readSourceParams` は T282 で `saw` に対応済み)。

