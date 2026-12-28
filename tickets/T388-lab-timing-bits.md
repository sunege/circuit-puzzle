# T388: タイミングチャートの論理値(0・1)と仕上げ

## 目的
実験室のタイミングチャートに 0・1 の数字を重ね、「表示」で出し隠しできるようにする。

## 読むもの
- `docs/spec/3.76-lab-scope-timing.md` の「4. 論理値(0・1)」
- `docs/spec/3.76-proto/proto.patch` の `labTimingModel.ts` と `labTimingModel.test.ts`、`graphLabTiming.ts` の `bitCells` のまわり、`labView.ts` の `showBits`
- `src/judge/judge.ts` の `logicBit`、`src/board/gates.ts` の `isGateType`、`src/board/latches.ts` の `isLatchType`、`src/game/labExamples.ts` の `labExampleGraphMode`

## 作るもの
- 0・1 の区間(純粋、テストつき): 状態の続く区間 → 全部の段でそろう区間 → 数字の置き場所。テストの例(観測 4 s・300 px・16 px 以上):
  - 0.25 Hz と 0.5 Hz の方形波: 「1 1 0 0」と「1 0 1 0」、時刻はどちらの段も同じ
  - 20 Hz と 0.5 Hz: 20 Hz の段は空、0.5 Hz の段は「1 0 1 0」
  - ずっと 0 V: 真ん中に「0」1 つ / 1.5〜3.5 V の間が長い信号: 「?」
- `LabGraphView.bits: boolean | null`(null = 自動。盤に論理ゲートかラッチがあれば出す)。`labViewKey` に入れる
- 「表示」の「論理値(0・1)」のボタン(`aria-pressed`。タイミングのときだけ)
- 数字・1 つおきの塗り(見た目は `.g-tm-cell`・`.g-tm-band` を使う)、電圧の段の軸に 0〜5 V を含める。演出中は数字を出さない
- 論理の判定の面の回路例は、開いたときの種類をタイミングにする(`labExampleGraphMode`)
- 文書: T387 で書いた節に足す。`docs/spec.md` の「実験室の授業向けの機能」に、オシロとタイミングチャートの 1 文

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] 回路例の全加算器(id 71 = ステージ 86)がタイミングで開き、入力 2 つにピンを立てると、数字が縦にそろって真理値表と合う
- [ ] 「2 段増幅回路」(id 54 = ステージ 68)では数字が出ず、「表示」で出せて、もう一度押すと消える
- [ ] 論理の部品を置くと数字が出る。「論理値」を一度押したあとは、部品を足しても消しても押したほうのまま
- [ ] 音響モードの回路例(id 101 = ステージ 124)で数字を出しても、時間の拡大・再生がもたつかない

## 対象外
- しきい値の変更、電流の段の数字、時間軸に読む時刻の三角を出すこと

## 実装メモ
