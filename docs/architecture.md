# アーキテクチャ

docs/spec.md と docs/spec/(設計書)を実装に落とすための共通の決めごとです。各チケットはこの文書の型と規約に従います。
**インターフェースを追加・変更したチケットは、この文書も同じコミットで更新してください。** 後続のセッションはこの文書と `docs/arch/`(3〜8 節)を頼りに既存コードとつなぎます。

## 1. 技術スタック

| 項目 | 採用 | 理由 |
| --- | --- | --- |
| 言語 | TypeScript(`strict: true`) | 設計書の「ブラウザ(JavaScript)」をそのまま満たし、セッションをまたいでも型で整合を保てる |
| ビルド | Vite | 静的ファイルを出力するだけで静的ホスティングに載る |
| テスト | Vitest(node 環境) | ロジックはすべて DOM なしでテストする |
| UI | フレームワークなし。DOM + SVG を素の TS で描く | 画面が少なく、依存を増やさない |
| 状態 | 自作の小さなストア(`src/ui/store.ts`) | 購読と再描画だけで足りる |
| 保存 | localStorage(書き出し・読み込み付き) | 設計書の推奨に従う |

ランタイム依存は入れません。devDependencies は `vite` `typescript` `vitest` のみ。追加が必要ならチケットに明記されている場合に限ります。

## 2. ディレクトリ構成

ディレクトリごとの役割と入口になるファイルだけ。全ファイルは `ls` で見る。テストは対象ファイルの隣に `*.test.ts` で置く。

```
src/
  sim/        回路シミュレータ(DOM 禁止・純粋関数)。types.ts(Netlist / SimResult)・transient.ts(simulate)・stepper.ts(createStepper。1 刻みずつ進める。T281)・stamps.ts・devices.ts(区分線形素子)・probe.ts
  judge/      判定と星(DOM 禁止)。judge.ts
  board/      盤面モデル(DOM 禁止)。catalog.ts(部品の種類・端子・値)・model.ts(BoardState と編集・検証)・netlist.ts(boardToNetlist)・history.ts・wireFlow.ts
  stages/     ステージ定義(DOM 禁止)。types.ts(StageDef)・data/stageNN.json・index.ts(getStage / allStages)・evaluate.ts(evaluateBoard)・worlds.ts・lab.ts(実験室)
  game/       進行と経済(DOM 禁止。localStorage は save.ts だけ)。progress.ts(SaveData)・economy.ts・save.ts
  learn/      「学ぶ」(DOM 禁止・純粋)。types.ts・chapters.ts(allChapters / getLesson)・stages.ts(単元の面 700〜799・800〜899)・data/(章・単元の JSON。書き換えない)
  e2e/        DOM なしの通しテスト(全面の想定解で進行を再現)
  ui/         画面(DOM を触ってよいのはここだけ)
    app.ts(画面の切り替え)・store.ts・state.ts(AppState と遷移)・tray.ts・graph*.ts・popover.ts
    board/    盤面の描画と操作。interaction.ts(入口)・render.ts・gesture.ts・selection.ts・toolbar.ts
    screens/  画面ごとの組み立て。play.ts・stageSelect.ts・shop.ts・result.ts・learn.ts
    styles/   CSS。index.css が @import の順を決める(入れ替えない)
    fonts/    ホームの丸ゴシック(抜き出した woff2・OFL.txt・入れた文字の一覧。作り直し方は 9 節)
  main.ts     styles/index.css を読み込んでアプリを起動
```

## 3〜8 節の置き場所

3〜8 節は `docs/arch/` に分けた(1 ファイルが 30 KB を超えそうなら小節で分ける)。チケットの「読むもの」にある節だけを開く。関数名・節名は `grep -n 関数名 docs/arch/*.md` で行を探し、その節だけを Read の offset/limit で読む(ファイルを丸ごと読まない)。

| 節 | ファイル |
| --- | --- |
| 3 節 シミュレータ(src/sim) | [`docs/arch/sim.md`](arch/sim.md) |
| 4 節 判定(src/judge) | [`docs/arch/judge.md`](arch/judge.md) |
| 5 節 盤面モデル(src/board): 座標と素子・公開関数・配線の電流・電位の色・値の候補(5.1・5.3〜5.6) | [`docs/arch/board.md`](arch/board.md) |
| 5 節 盤面モデル(src/board): 型(5.2) | [`docs/arch/board-types.md`](arch/board-types.md) |
| 6 節 ステージ定義(src/stages): 型・面の決まり・GND レール・固定部品・実験室 | [`docs/arch/stages.md`](arch/stages.md) |
| 6 節 ステージ定義(src/stages): 公開関数・ブラックボックス・自作の問題・故障の面・盤面の評価・手がかり | [`docs/arch/stages-api.md`](arch/stages-api.md) |
| 7 節 進行と経済(src/game) | [`docs/arch/game.md`](arch/game.md) |
| 8 節 UI: 前書き・骨格・盤面の描画・配線と元に戻す(8・8.1・8.2・8.4) | [`docs/arch/ui-board.md`](arch/ui-board.md) |
| 8 節 UI: 部品の配置と編集・ツールバーと画面の配分(8.3・8.9) | [`docs/arch/ui-edit.md`](arch/ui-edit.md) |
| 8 節 UI: グラフの描画・試し表示・測定・演出と再生(8.5 の前半) | [`docs/arch/ui-graph.md`](arch/ui-graph.md) |
| 8 節 UI: スペクトルの区間・measureController・電位の色と電流の札・電流の流れ(8.5 の後半・8.5b) | [`docs/arch/ui-graph-measure.md`](arch/ui-graph-measure.md) |
| 8 節 UI: 値の変更とクリア・面 6〜10・テスター・オシロ・上限と想定解(8.6・8.8・8.10・8.10b・8.11) | [`docs/arch/ui-tools.md`](arch/ui-tools.md) |
| 8 節 UI: ショップ・部品カード・はじめの案内(8.7・8.12・8.13) | [`docs/arch/ui-shop.md`](arch/ui-shop.md) |
| 8 節 UI: 実験室の入口・play 画面・設定・回路例・問題を作る(8.14 の前半) | [`docs/arch/ui-lab.md`](arch/ui-lab.md) |
| 8 節 UI: 実験室のグラフの測定点・表示・音・鍵盤のパネル(8.14 の後半) | [`docs/arch/ui-lab-sound.md`](arch/ui-lab-sound.md) |
| 8 節 UI: 実験室のタイミングチャート(8.14c) | [`docs/arch/ui-lab-timing.md`](arch/ui-lab-timing.md) |
| 8 節 UI: 学ぶ(8.15) | [`docs/arch/ui-learn.md`](arch/ui-learn.md) |

## 9. 開発コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバ(http://localhost:5173) |
| `npm run build` | 本番ビルド(`dist/`)。型チェックも行う |
| `npm run preview` | `dist/` をローカルで確認する(http://localhost:4173) |
| `npm test` | Vitest を 1 回実行 |
| `npm run check` | 型チェック + テスト。**各チケットの完了条件** |
| `npm run stages` | 面の id と画面の「ステージ N」の対応表。`-- 120`(id)・`-- s117`(画面の番号)・`-- w15`(ワールド)で絞る |
| `npm run font:chars` | 丸ゴシックに入れる文字の一覧 `src/ui/fonts/rounded-chars.txt` を作る(下の手順の 1 つ目) |

**丸ゴシックの作り直し**(`roundedChars.test.ts` が文字の欠けを知らせたとき。一覧と woff2 は必ず両方作り直す。テストが見るのは一覧だけ)

1. `npm run font:chars`
2. [MPLUSRounded1c-Bold.ttf](https://github.com/google/fonts/raw/main/ofl/mplusrounded1c/MPLUSRounded1c-Bold.ttf)(3.5 MB)を、リポジトリの外に取る
3. 同じくリポジトリの外の Python 環境に道具を入れる: `python3 -m venv <場所> && <場所>/bin/pip install fonttools brotli`
4. `<場所>/bin/pyftsubset <ttf の場所> --text-file=src/ui/fonts/rounded-chars.txt --flavor=woff2 --name-IDs='0,1,2,3,4,5,6,13,14' --output-file=src/ui/fonts/rounded-bold.woff2`

使用条件は `src/ui/fonts/OFL.txt`(ビルドで `dist/assets/OFL.txt` に入る。`vite.config.ts`)。

## 10. いま守る決まり

設計書になく、計画で決めて今も効いている決まり。フェーズごとの経緯・細かい実装メモ(関数名・数値の根拠)は `docs/decisions-log.md` に移した。この文書に見当たらない段落や関数名は、そちらを grep で引く。

**画面の呼び名**
- 画面の呼び名は「ボード」「ステージ」。コード・設計書・チケットでは今までどおり「盤」「面」と書く(T272)。画面の文字列(`src/**/*.ts` の文字列・`stage*.json`・`src/learn/data`)を足すときは「ボード」「ステージ」で書く。
- プレイ画面の見出しは、小さな「ステージ N」の札を題の上の行に置く(`playHeader.ts` の `header-no`。題の幅が約 100 px のため)。

**盤面の編集**
- 部品を動かす・回すとき配線は動かさない(T203)。端子にあった配線は元の場所に残る。

**面とセーブ**
- 面の id はセーブのキーで固定。画面の番号(「ステージ N」= `displayNo`)は `worlds.ts` の並びで決まり、id とずれる(ずれ方は一定でない)。
- **面を名指すときは「id 120(ステージ 118)」の形で両方書く**。チケットの題・README の表・コミットのメッセージ・報告も同じ。「面 120」のように id を「面」だけで書かない(ユーザーは「面 N」も画面の番号として読む)。番号は `npm run stages` で引き、暗算しない。面を並びの途中に足すと後ろのステージ番号がずれるので、チケットに足した後の番号を書く。古い文書・`tickets/done/` の「面 NN」は id。
- 面の題名(`title`)に「ボス」「最終ボス」を付けない(2026-12-29、ユーザーの要望)。文書の「ボス」はワールドの締めの面という役割の呼び名で、画面には出さない。
- 実験室は目標の帯を出さない(盤を広くする。`play.ts`)。
- 面 6 のスイッチは t = 0.5 s で閉じる。面 3 の電流は固定の電流計で測る。ショートした回路はクリアにしない。
- 抵抗の値は E24。面の `allowedValues` にない値は `validateBoard` が「使えない値です」で拒む(`evaluateBoard` 経由)。
- `ripple` の判定は測定点が 1 つだけ。論理の判定は測定点を全部出力として読む(入力を測定点にできない)。
- 固定部品は図の `remove` で外せない(`evaluateBoard` が `withStageFixtures` で足し戻す)。固定部品を除いた図は、別の図だけの面にする。
- 実験室の `judge` には電圧の測定点だけを渡す(目標が OUT1〜3 の 3 本ぶんなので、電流計を渡すと例外)。電流計は実験室で 2 個まで(「電流1」「電流2」)。

**学ぶ(`src/learn`)**
- 単元の面の id は 800〜899(基本。第 N 章は 800 + 10(N−1) から。10-5 は空きの 815〜819・838 を使った)。空きは 800・848・849・858・859 だけ。応用編(第 11 章〜)は 700〜799 の空きを使う(エフェクター 780〜789・DC-DC 790〜799 は予約)。範囲は `learn/stages.ts` の定数と `stages/validate.ts` の 2 か所にある。
- 章の JSON で単元・章の番号を書くときは `[[単元の id]]`・`[[章:単元の id]]`、ステージの番号は `[[面:id]]`(→ 「ステージ 92」)・`[[番:id]]`(→ 「92」。「[[面:11]]〜[[番:15]]」のような範囲の後ろ側)と書く(読み込むときに番号になる。面の番号は `stageOrder()` の並びで決まる)。単元の面と挿し絵では使えないので、そこに応用編の番号を書かない。
- 単元の面(`stage.lesson`)はパズルでなく学びの場: 星・コイン・コスト・結果シートを出さない。使える値だけを並べる。候補にない値(6 kΩ など)を使うなら `board/items.ts` の `LESSON_EXTRA_VALUES` に足す(`lessonValues.test.ts` で守る)。パズルの面・実験室・自作の問題の見た目は、学ぶのための変更で変えない。
- カードはすべて見出し(`title`、24 文字まで)を持ち、`text`・`choice`・`number` には図が必ずある(`format.test.ts` で守る)。
- 問いのカードの `figure` は問いの回路にし、答えが分かる図(出力の波形・答えの回路)は `answerFigure` に置く。
- 文が回路の部品や値に触れるカードは、図を回路の図にする(波形だけにしない)。
- 新しい部品が初めて出る単元には、記号のカード(`symbol` の図)と足の名前のカードを最初の方に入れる。言い換えのある言葉は初出に括弧で注釈する。
- 回路の図は最後の時刻の値で描く。別の時刻を見せるときは `atS`。論理の面は最後の時刻がいつも「全部 1」になる。
- カードの回路の図は、スマホ幅で全部の文字が 9 px 以上に見えるようにする(`learnFigFont.ts`)。
- 中身(文・数値)は計画で Opus がデータとして置く。実装のチケットで変えたくなったら止めてユーザーに確認する。

**ショップの品物(コインの使い道)**
- 学びや面の進行を縛らない品物(見た目・道具・飾り・キット)だけにする。キット(シンセサイザー 1500・カーブトレーサー 1000・お絵かき 1000)は実験室の鍵盤・トレーサー・ペンと回路例を足すだけで、それらを含む回路を開く・弾く・I-V や絵を見ることは持っていなくてもできる(授業で配った回路が鳴らないことを避ける)。部品が減る・前借りのような締め付けは、授業で生徒の条件がそろわなくなるので入れない。
- 回路を含むキット(オマケ)は、持っていれば机にアイコンを出し、押すと回路例のそのキットの欄へ飛ぶ(実験室へ直に飛ばない・盤を置き換えない)。新しいキットは `DESK_KITS`(`ui/deskModel.ts`)と回路例の欄の両方に足す。
- 全開放では品物を全部無料で使える。品物は買値で売り戻せる。部品は売らない(在庫に入る=置ける)ので、品物にコインを使っても部品が足りずに詰まらない。
- 部品の値段・報酬・通しのテストの数字は、品物のために変えない。
- 作業机の飾りの遊び(動き・音・テスター・連鎖・テニス。3.62)は遊びだけで、教育的な中身や授業での使い勝手は求めない。音は 🔇 で全部消え、消音中は AudioContext を作らない。動きを減らす設定では色の変化だけにする。

**ホームの見た目(フェーズ 3.73)**
- 作業マットの配色は全部の画面で同じ(変数は `styles/base.css` の `:root`。ゲート 86)。class `home-look` は丸ゴシックを当てる画面の印(面の一覧・回路例・学ぶの一覧・ショップ)で、色は変えない。
- 部品の CSS に色を直に書かない。まとまりは枠線でなく塗りで分ける(残す細い線は、シート・ポップアップなど浮かぶものと入力欄だけ)。ボタンの塗りは `--btn-fill`。`--surface` の塗りの箱にボタンを置くときは、`home.css` の `--btn-fill: var(--surface-2)` のセレクタの列に足す。赤は文字が `--danger`、ピン・線・塗りが `--danger-line`。
- 済んだ面・単元は静かに(緑の枠や丸を付けない)。ダークで絵の輪郭を白くしない(`--icon-edge`)。
- 丸ゴシック(`--font-round`)は太字の役(題・見出し・ボタン・面の名前・数字)だけ。新しい太字の要素は `home.css` のセレクタの列に足す。説明の文・小さな注・利用者が付けた名前は `--font-body`。ボタンや見出しの文字を新しいファイルに書いたら、`ui/fonts/roundedChars.ts` の `UI_SOURCES` に足す。

**規約の例外**
- `stage*.json`・`stages.test.ts`・CSS の 400 行超えは以前からで、規約の対象外として扱う。

**速さを測るテスト**
- 経過時間(`performance.now()`)を閾値と比べるテストで、閾値に対して余裕が 2 倍ないものは `*.speed.test.ts` に分ける。`vite.config.ts` の `speed` プロジェクトが、ほかのテスト(`unit`)が全部終わってから 1 本だけで流す。並列のワーカーが高効率コアに載ると計算が 2 倍ほど遅くなり、全体実行でだけ落ちるため(キットのシンセ: 単独 225 ms → 全体 491〜582 ms、閾値 500 ms)。閾値は緩めない。
