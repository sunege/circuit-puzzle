# T364: 解説をワールドごとに分けて読み込む

## 目的
解説の JSON(約 326 KB)が最初に読む JS に全部入り、目安の 300 KB を超えて大きくなった(T362)。面に入ったとき、そのワールドの分だけを読むようにする。

## 読むもの
- `src/learn/explain.ts`・`src/learn/figureStage.ts`・`src/learn/explainTry.ts`
- `src/ui/screens/explainControl.ts`・`src/ui/devExplain.ts`、`src/ui/screens/result.ts` の `explainOf` を使う所
- `docs/arch/ui-learn.md` の解説の節(`grep -n explain` で引く)、`docs/arch/ui-tools.md` の「解説の入口」

## 作るもの
1. `learn/explain.ts`: `import.meta.glob` から `eager: true` を外す
   - `loadExplains(stageId): Promise<void>`: その面のワールドの分を読み、検証して覚える。2 回目からは読み直さない。失敗は覚えず、次に呼ばれたら読み直す
   - `loadAllExplains(): Promise<void>`: 全部を読む(テストと `__cp.explainPage`・`__cp.explainTry` 用)
   - `explainOf`・`explainStage`・`allExplains` は同期のまま。読んだ分だけを返す
2. `explainControl.ts`: 解説のある面(`explainVisible` と同じく、実験室・単元・自作・試しを除く)では、画面を作るときに `loadExplains` を呼んでおく。ヘッダーの「解説」は、読み終わってから開く
3. テスト: `explain.test.ts` と `explain/world<N>.test.ts` などは、先頭で `await loadAllExplains()` する。`loadExplains` が頼んだワールドの分だけを読むテストを足す

## 仕様
- 読み終わる前や失敗したときにクリアした場合: 結果シートは 1 文を出さず、「想定解を見る」で想定解を開く(`explainOf` が `undefined` のときの今の動きのまま)
- 読み込みに失敗したとき: ヘッダーの「解説」を押したら読み直す。それでもだめなら想定解のシートを開く。盤の操作は止めない
- 読み込みを待つ間に画面を離れたら、シートを開かない
- 検証(理由つきの Error)は今のまま。データの誤りはテストで見つける

## 参考(2026-12-20 の試作。`eager` を外して build しただけの値)
- 最初に読む JS: 2,314 KB → 1,990 KB(gzip 608 → 537 KB)。解説を足す前は 1,976 KB
- ワールドごとのファイル: 15 個、15〜41 KB(gzip 4〜9 KB)。いちばん大きいのはワールド 8

## 受け入れ基準
- [ ] `npm run check` と `npm run build` が通り、最初に読む JS が 2,000 KB 以下
- [ ] 面に入ると、そのワールドのファイルだけが読まれる(build したものを `preview` で開き、通信を見る)
- [ ] クリアしたあとの結果シートに 1 文と「解説を見る」が出る。ヘッダーの「解説」も開く
- [ ] 読み込みを失敗させても遊べて、「解説」で想定解が開く
- [ ] `__cp.explainPage(1)` と `__cp.explainTry` が今までどおり動く

## 対象外
- 面・学ぶのデータを分けること、解説の文と見た目の変更

## 実装メモ
- `explain.ts` は世界ごとの `loadWorld` を `loadExplains`・`loadAllExplains` が使う。読み込み中の Promise は共有し、失敗は覚えない。`allExplains()` は面の並び順(以前はファイル名順)。
- `explainControl.ts` は面に入るとき `loadExplains`、「解説」は読み終えてから開く。失敗・未読は `showReference`(「閉じる」)。画面を離れていたら開かない。
- `devExplain.ts` の `explainTry`・`explainPage` は `loadAllExplains` を待つ非同期にした(`__cp` はもともと Promise)。テストは先頭で `await loadAllExplains()`、`explainLoad.test.ts` を足した。
- 実測: 最初の JS 1,990.71 KB(gzip 536.83)、ワールドのファイル 15 個(15〜41 KB)。build を preview で開き、ステージ 1 では world1 だけ読まれた。dev で world4.json をわざと壊すと、面は遊べて「解説」で想定解が開いた(戻して確認済み)。
