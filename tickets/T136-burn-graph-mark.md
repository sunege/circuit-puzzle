# T136: 焼けた時刻をグラフに印

## 目的
波形のグラフに「ここで焼けた」の縦線を引きます。盤の見た目(T135)と同じく、再生の時刻がそこに届いたら出します。

## 読むもの
- `docs/architecture.md` 10「第 8 回の改善」
- `src/ui/graphMarks.ts`(`switchMarks`)と、`src/ui/graph.ts` のスイッチの縦線を描くところ(106 行目付近の `marks`)
- `src/stages/burn.ts`(`Burn.atS`・`burnText` の部品の名前 `KIND_NAME`)
- `src/ui/screens/measureController.ts`(`draw`・`onTime`・`onClose`。T135 で焼けの同期を切り出していれば、そのファイル)

## 作るもの
- `graphMarks.ts` に `burnMark(burned: readonly Burn[]): { t: number; label: string } | null` を足す。いちばん早い `atS` の 1 本だけを返し、ラベルは「焼けた(LED)」のように部品の種類の名前を入れる。名前は `burn.ts` の `KIND_NAME` を export して使う。空なら null。
- 波形のグラフ(`graph.ts` の描画)で、`measured`(測定の結果)に焼けた部品があり、`trace` が `'solid'` か `'reserve'` のとき、スイッチの縦線と同じ描き方で縦線を引く。
  - クラスは `g-burn-mark`。線と文字の色は `--warn`、線は破線。
  - 試し(live)と ghost の線では出さない。
  - 拡大していて `t` が見えている区間の外なら描かない。
  - スイッチの縦線とラベルが重なるときは、焼けた印のラベルを 1 段下げる(スイッチの印のラベルの置き方に合わせる)。
- `graph.ts` は 364 行あるので、描く処理は `graphMarks.ts` か新しいファイルに置き、`graph.ts` には呼び出しの数行だけを足す。
- 時刻に合わせて出す: 縦線の要素に `data-t` を付ける。再生の時刻 t が `data-t` より前なら `hidden` にし、届いたら出す。
  - 呼ぶ場所: measureController の `onTime`。`onClose` と、再生の行がないときは出す。
  - 1 回目の再生で線が伸びていくのに合わせて出る。シークバーで戻すと消える。
- XY・スペクトル・周波数特性のグラフには出さない。

### 記録
- architecture.md 10「第 8 回の改善」の T136 を「実装済み」にし、`burnMark` を書く。

## テスト
- `burnMark`: 空 → null。`[{ kind: 'led', atS: 1.007, … }, { kind: 'resistor', atS: 0.084, … }]` → `{ t: 0.084, label: '焼けた(抵抗)' }`。

## 受け入れ基準(プレビューで確かめる)
- [ ] T135 の回路(電池 9 V → スイッチ 1 秒 → LED)で出力すると、線が 1 秒を過ぎたところで「焼けた(LED)」の縦線が出る。スイッチの「閉」の縦線とラベルが重ならない
- [ ] シークバーで 0.5 秒に戻すと消え、1.5 秒で出る
- [ ] 盤を変えると(ghost になると)消える
- [ ] 焼けない回路では出ない
- [ ] `npm run check` が成功する

## 対象外
- 熱い部品の印をグラフに出すこと(盤だけ)

## 実装メモ
- `burnMark`・`appendBurnMark`・`showBurnMarksAt` は graphMarks.ts。graph.ts は呼び出し 3 行だけ。measureController は `burnT` を持ち、描き直しのたびに `showBurnMarksAt` を呼ぶ。
- スイッチのラベルとの重なりは 1 文字 10px の見積もりで判定し、重なれば焼けたラベルを 12px 上げる。
- 確かめた: 実験室で電池 9 V → スイッチ(0.5 秒)→ LED。0.3 秒で消え、0.8 秒で出る。盤を変えて ghost になると出ない。
- T135 の確認残り: 面 21(LED を直結)で、手がかり欄に「LED が焼けました(約 693 mA …)」が出ることを確認(1 行で省略され、タップで全文の既存の作り)。直す点なし。
