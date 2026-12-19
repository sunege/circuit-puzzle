# T343: 解説の仕組み(データの検証・シート・ボタン)

## 目的
見本として入れてある解説(id 124 = ステージ 21)を正式な仕組みにする。以後のチケットは JSON を足すだけで解説が増える。仕様は `docs/spec/3.71-explain.md` の 1〜3 と、4 の「組みかけの回路」。

## 読むもの
- `docs/spec/3.71-explain.md` の「1. 入口と出る条件」「2. シート」「3. データ」「4. 図の拡張」
- 見本のコード: `src/learn/explain.ts`・`src/learn/explain/stage124.json`・`src/ui/screens/explainSheet.ts`・`src/ui/styles/explain.css`、見本が触った所(`grep -rn "【見本】" src` で出る)
- `src/learn/validate.ts` の `lessonStage`・`circuit`・`wave`・`figure`・`single`、`src/learn/validateSpectrum.ts`、`src/learn/figure.ts` の `figureBoard`・`figureDrawBoard`
- `src/learn/refs.ts`、`src/learn/chapters.ts` の `allChapters`(番号の参照の開き方)
- `src/game/labExamples.ts` の `stageExampleOpen`

## 作るもの
1. **データ**: `src/learn/explain/stage124.json` を `world2.json`(配列)に移す。`explain.ts` は型と `explainOf(stageId)`・`explainStage(stageId)`。検証は `src/learn/validateExplain.ts` の `parseExplains(raw, worldId)`:
   - 図に `stage` を入れてから `figure` の検証に通す(`stage` が書いてあればエラー)。波形・スペクトルの図は `points` を足した面で検証する
   - 仕様 3 の文字数・個数・並び順・「想定解の部品がどこかに出る」・面がそのワールドのものか・重なりがないか
   - `figure`(とその中の `circuit`・`wave`・`spectrum`)に、面を引く関数を引数で渡せるようにする。省くと今の `lessonStage`(学ぶのデータでパズルの面は今までどおりエラー)
2. **図の面を引く**: 描く側の `getLessonStage(fig.stage)` を、1 か所の関数(例: `src/learn/figureStage.ts`)にまとめる。波形・スペクトルは `points` つき、回路は `points` なし。`getLessonStage` に入れた見本の分岐は消す。読み込みの輪(import の循環)を作らない
3. **組みかけの回路**: `removeWires` の配線がどれも固定でなければ、計算(`figureBoard`)からも外し、`flow` などと一緒に使えるようにする。固定の配線を含むなら今までどおりエラー
4. **シート**: 仕様 2 のとおり(「閉じる」を右上へ・最後のカードの主ボタン・← →・読んでいたカードを覚える・図は次のフレーム・コストの比較)
5. **入口**: 仕様 1 のとおり。`play.ts`(いま 412 行)から解説の開閉を `src/ui/screens/explainControl.ts` などへ出し、400 行以下に戻す
6. コードから「【見本】」の印を消す。`docs/arch/ui-learn.md` に「解説」の小節(データ・検証・図の面の引き方)、`docs/arch/ui-tools.md` の 8.11 に入口とシートを書き足す
7. テスト: `validateExplain.test.ts`(正しいデータと、上の決まりを 1 つずつ破ったデータ)、`explain.test.ts`(登録した解説の全部の図の盤が `evaluateBoard` で問題なしに計算できる)、`explain/world2.test.ts`(id 124 の主な数値: OUT の谷 約 −0.7 V・山 約 6.5 V、ダイオードなしで山 約 3.9 V・谷 約 −4.1 V、抵抗 10 kΩ で山 約 3.4 V。1 秒より後の最大・最小で見る)

## 受け入れ基準
- [x] `npm run check` が通る。学ぶの今までのテストの期待値を変えていない
- [x] プレビュー(375 幅): id 124(ステージ 21)を解いて、結果シートの 1 文 →「解説を見る」→ 4 枚めくる →「結果にもどる」。ヘッダーの「解説」で開き直すと、同じカードから始まる
- [x] まだ解説のない面(id 6 = ステージ 10)をクリアすると、ヘッダーの「解説」で今までの想定解のシートが開く。クリア前は「解説」が出ない
- [x] 広い画面(1280 幅)で盤が隠れない。← → でめくれ、Delete などが盤に効かない
- [x] 箱の面(id 47 = ステージ 56)のヘッダーで、全部のボタンが押せる

## 対象外
- ほかの面の解説、`focus`(一部の拡大)と確認の道具(T344)
- 実験室の回路例から解説を開くこと

## 実装メモ
- 解説は `explain/world<N>.json` を置くだけで読み込む(`import.meta.glob`。TS に書き足す所はない)。`summary`・`note` でも `**` と `$` が使える。
- 図の `set` は、その面の部品セットにある値だけ(ない値は `evaluateBoard` が計算を断る)。「値を替える」の見比べはセットの値から選ぶ。
- id 124 の山は実測 6.556 V(1 秒より後。四捨五入なら 6.6 V、盤の電位の帯は 6.56 V と出る)。文とテストは仕様の「約 6.5 V」のまま、テストは 0.1 V まで許した。直すならゲート 75 で。
- 仕様 1・2 の「クリアしたときの盤 `lastBoard`」は、クリアのあとに編集すると上書きされる。この画面でクリアした盤があればそれを使い、入り直したあとは最後に保存した盤と比べる(セーブの形は変えていない)。
- `play.ts` は 397 行(目標のシートの本文を `goalBar.ts` の `goalBody` へ移した)。
