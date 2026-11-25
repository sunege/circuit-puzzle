# T41: テスターのミニ波形

## 目的
時間で変わる回路では、テスターの吹き出しが「最後 3.00 V(0.00〜4.32 V)」の文字だけで、波の形が分からない。これからの面は波の形を作る面が中心になるので、**ピンを立てた点の波形を吹き出しに小さく描く**。

## 読むもの
- `docs/architecture.md` の 8.10・10(「第 3 回の拡張」の節)
- `src/ui/tester.ts`、`src/ui/board/testerMode.ts`、`src/ui/board/labels.ts`(`placeCallout`)、`src/ui/thumb.ts`(折れ線の作り方の参考)、`src/stages/evaluate.ts`

## 作るもの
- `tester.ts`(純粋)に `testerSeries(evaluation, point, n = 60): Float64Array | null`(その点の電圧を観測時間で n 点に間引いたもの。`testerReading` と同じ条件で null)。
- 吹き出し: `isSteady` でない点は、文字の下に幅 96 px・高さ 28 px 前後の折れ線 `.tester-spark`(縦は その点の min〜max、0 V が範囲に入れば薄い基準線)。変化しない点は今のまま文字だけ。
- 2 本目のピンの吹き出しも同じ。吹き出しの大きさが変わるので、`placeCallout` に渡す幅・高さを合わせる。
- 盤の拡大率によらず、折れ線は画面上で同じ大きさに見えるようにする(吹き出しの文字と同じ扱い)。
- architecture.md の 8.10 を書き換える。

## 受け入れ基準
- [ ] 面 7 の想定解(`__cp.loadReference(7)`)で OUT にピンを立てると、吹き出しに山形の折れ線が出る
- [ ] 面 2 の想定解の OUT は文字だけ
- [ ] 375×812 で吹き出しが盤からはみ出さず、ほかの部品の文字と重なりにくい(今の置き方の規則に従う)
- [ ] `npm run check` と `npm run build` が成功する

## 対象外
- メインのグラフにテスターの波形を重ねること(「出力」の測定の役目を残すため、やらない)

## 実装メモ
