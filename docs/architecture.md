# アーキテクチャ

docs/spec.md(設計書)を実装に落とすための共通の決めごとです。各チケットはこの文書の型と規約に従います。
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

```
src/
  sim/              回路シミュレータ(DOM 禁止・純粋関数)
    types.ts        Netlist / ElementSpec / SimOptions / SimResult
    linalg.ts       密行列の LU 分解(部分ピボット)
    stamps.ts       素子ごとの行列への書き込み
    devices.ts      状態を持つ素子(区分線形)の反復の仕組み(T42)
    pnp.ts          PNP のモデル pnpModel(T100。devices.ts の MODELS が使う)
    transient.ts    simulate(): 後退オイラー法の時間発展
    probe.ts        readProbe() / sampleUniform()
  judge/            判定と星(DOM 禁止)
    judge.ts
  board/            盤面モデル(DOM 禁止)
    catalog.ts      素子の種類・端子位置・値の候補・価格
    eseries.ts      E24 / E6 の値リスト
    model.ts        BoardState と編集操作・検証
    netlist.ts      boardToNetlist()
    history.ts      元に戻す/やり直す
  stages/           ステージ定義(DOM 禁止)
    types.ts        StageDef
    data/stage01.json … stage39.json
    index.ts        getStage() / allStages()
    validate.ts     StageDef の実行時検証
    target.ts       想定解から目標波形を作る
    evaluate.ts     evaluateBoard()
    cost.ts         boardCost()(盤面の合計コイン)
  game/             進行と経済(DOM 禁止)
    economy.ts      価格・報酬などの定数
    progress.ts     SaveData とその更新関数
    save.ts         localStorage・書き出し・読み込み
  learn/            「学ぶ」(T141。DOM 禁止・純粋)
    types.ts        ChapterDef / LessonDef / LessonCard など
    chapters.ts     parseChapter・allChapters・getLesson・chapterOf・lessonNo・nextLessonId・lessonsForStage・chaptersForWorld
    stages.ts       lessonStages・getLessonStage・isLessonStageId(単元の面 801〜809。allStages には入れない)
    check.ts        parseNumberInput・isNumberCorrect
    tweak.ts        tweakBoard・tweakReadings(「動かす」カードの盤と読み値・熱。熱は盤のどの部品でも)
    progress.ts     LESSON_REWARD・isLearned・applyLearned・learnedCount
    data/           chapter1.json・lesson801〜809.json(Opus が書いた中身。書き換えない)
  e2e/              DOM なしの通しテスト(全面の想定解で進行を再現)
  ui/               画面(DOM を触ってよいのはここだけ)
    store.ts  app.ts  screens/  board/  graph.ts  tray.ts
    board/interaction.ts  盤面の操作の組み立て(gesture / selection / testerMode / overlay / context に分割)
    popover.ts      盤の上のポップアップ(T39。交換の値の格子・T45 の調整)
    styles/         CSS(index.css が base → layout → board → graph → graph-status → panels → toolbar → sheet → screens → valueGrid → popover → shop → clear → wide の順に @import)
  main.ts           styles/index.css を読み込んでアプリを起動
```

テストは対象ファイルの隣に `*.test.ts` で置きます。

## 3〜8 節の置き場所

3〜8 節は `docs/arch/` に分けた。チケットの「読むもの」にある節だけを開く(関数名は `grep -rn 関数名 docs/arch` で引ける)。

| 節 | ファイル |
| --- | --- |
| 3 節 シミュレータ(src/sim) | [`docs/arch/sim.md`](arch/sim.md) |
| 4 節 判定(src/judge) | [`docs/arch/judge.md`](arch/judge.md) |
| 5 節 盤面モデル(src/board) | [`docs/arch/board.md`](arch/board.md) |
| 6 節 ステージ定義(src/stages) | [`docs/arch/stages.md`](arch/stages.md) |
| 7 節 進行と経済(src/game) | [`docs/arch/game.md`](arch/game.md) |
| 8 節 UI: 骨格・盤面・配置・配線・ツールバー(8 の前書き・8.1〜8.4・8.9) | [`docs/arch/ui-board.md`](arch/ui-board.md) |
| 8 節 UI: グラフ・測定・結果・テスター・上限(8.5・8.5b・8.6・8.8・8.10・8.11) | [`docs/arch/ui-graph.md`](arch/ui-graph.md) |
| 8 節 UI: ショップ・部品カード・はじめの案内(8.7・8.12・8.13) | [`docs/arch/ui-shop.md`](arch/ui-shop.md) |
| 8 節 UI: 実験室・学ぶ(8.14・8.15) | [`docs/arch/ui-lab-learn.md`](arch/ui-lab-learn.md) |

## 9. 開発コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバ(http://localhost:5173) |
| `npm run build` | 本番ビルド(`dist/`)。型チェックも行う |
| `npm run preview` | `dist/` をローカルで確認する(http://localhost:4173) |
| `npm test` | Vitest を 1 回実行 |
| `npm run check` | 型チェック + テスト。**各チケットの完了条件** |

## 10. いま守る決まり

設計書になく、計画で決めて今も効いている決まり。フェーズごとの経緯・細かい実装メモ(関数名・数値の根拠)は `docs/decisions-log.md` に移した。この文書に見当たらない段落や関数名は、そちらを grep で引く。

- 部品を動かす・回すとき配線は動かさない(T203)。端子にあった配線は元の場所に残る。

**面とセーブ**
- 面の id はセーブのキーで固定。並び(表示の番号「面 N」)は `worlds.ts` で決まり、id とずれる。チケットでは「面 N(表示)」と id を両方書く。
- 面 6 のスイッチは t = 0.5 s で閉じる。面 3 の電流は固定の電流計で測る。ショートした回路はクリアにしない。
- 抵抗の値は E24。面の `allowedValues` にない値は `evaluateBoard` が「使えない値」で拒む。
- `ripple` の判定は測定点が 1 つだけ。論理の判定は測定点を全部出力として読む(入力を測定点にできない)。
- 固定部品は図の `remove` で外せない(`evaluateBoard` が `withStageFixtures` で足し戻す)。固定部品を除いた図は、別の図だけの面にする。
- 実験室の `judge` には電圧の測定点だけを渡す(目標が OUT1〜3 の 3 本ぶんなので、電流計を渡すと例外)。電流計は実験室で 2 個まで(「電流1」「電流2」)。

**学ぶ(`src/learn`)**
- 単元の面の id は 800〜899(第 N 章は 800 + 10(N−1) から。10-5 は空きの 815〜819・838 を使った)。いまは全部埋まっている。
- 単元の面(`stage.lesson`)はパズルでなく学びの場: 星・コイン・コスト・結果シートを出さない。使える値だけを並べる。パズルの面・実験室・自作の問題の見た目は、学ぶのための変更で変えない。
- カードはすべて見出し(`title`、24 文字まで)を持ち、`text`・`choice`・`number` には図が必ずある(`format.test.ts` で守る)。
- 問いのカードの `figure` は問いの回路にし、答えが分かる図(出力の波形・答えの回路)は `answerFigure` に置く。
- 文が回路の部品や値に触れるカードは、図を回路の図にする(波形だけにしない)。
- 新しい部品が初めて出る単元には、記号のカード(`symbol` の図)と足の名前のカードを最初の方に入れる。言い換えのある言葉は初出に括弧で注釈する。
- 回路の図は最後の時刻の値で描く。別の時刻を見せるときは `atS`。論理の面は最後の時刻がいつも「全部 1」になる。
- カードの回路の図は、スマホ幅で全部の文字が 9 px 以上に見えるようにする(`learnFigFont.ts`)。
- 中身(文・数値)は計画で Opus がデータとして置く。実装のチケットで変えたくなったら止めてユーザーに確認する。

**ショップの品物(コインの使い道)**
- 学びや面の進行を縛らない品物(見た目・道具・飾り)だけにする。部品が減る・前借りのような締め付けは、授業で生徒の条件がそろわなくなるので入れない。
- 授業モード・全開放では品物を全部無料で使える。品物は買値で売り戻せる(品物にコインを使っても部品が買えずに詰まない)。
- 部品の値段・報酬・通しのテストの数字は、品物のために変えない。

**規約の例外**
- `stage*.json`・`stages.test.ts`・CSS の 400 行超えは以前からで、規約の対象外として扱う。
