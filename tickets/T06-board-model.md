# T06: 盤面モデルとネットリスト変換

## 目的
UI に依存しない盤面のデータモデル(部品の配置・配線・検証・元に戻す)と、盤面からシミュレータ用ネットリストへの変換を作る。

## 読むもの
- `docs/architecture.md` の 5(盤面モデル)全体
- `src/sim/types.ts`、`src/sim/probe.ts`(`Probe` 型)

## 作るもの
- `src/board/catalog.ts`: 素子の種類ごとの定義(端子名とオフセット、表示名「電池」「抵抗」など、値の種類、プレイヤーが置けるか)
- `src/board/eseries.ts`: `RESISTOR_VALUES`(10 Ω〜1 MΩ の E24)、`CAPACITOR_VALUES`(0.1 µF〜1000 µF の E6、単位 F)、`BATTERY_VALUES`。値は 10ⁿ を掛けた後に有効数字 3 桁へ丸めて誤差を消す(例: 4.7e-5 が 4.7000000000000004e-5 にならないように)
- `src/board/model.ts`
  - 型: architecture.md 5.2
  - `terminalPositions(part): { name: string; x: number; y: number }[]`
  - 編集操作(不変更新): `addPart` `movePart` `rotatePart`(時計回りに 90°)`removePart`(その端子にだけつながっていた配線は残す)`setPartValue` `addWire` `removeWire` `clearBoard`(固定部品は残す)。固定部品は動かせない・消せない(操作しても元の盤面を返す)
  - 動かす・回すと、その部品の端子位置にあった配線の端点も同じだけ動く
  - `validateBoard(board, constraints): string[]`。`constraints` は `{ cols; rows; limits; allowedValues? }`(後で StageDef がこの形を満たす)。日本語の問題文の配列を返す: 盤面の外の端子、上限を超えた個数(固定部品は数えない)、許されない値、長さ 0 の配線、同じ 2 点を結ぶ配線の重複
  - `withFixedParts(fixedParts, board)`: 盤面に固定部品を足したものを返す(すでにあれば重ねない)
  - id は `p1` `p2` … `w1` `w2` … の連番を、盤面内の最大値 + 1 で振る
- `src/board/netlist.ts`: `boardToNetlist(board, ctx)`
  - `ctx` は `{ markers: Marker[]; probes: StageProbe[]; switchEvents?: {...} }`(後で StageDef がこの形を満たす)。`StageProbe` は architecture.md 6 の型で、このチケットで `src/board/model.ts` に置いてよい(T07 で `src/stages/types.ts` から再エクスポートする)
  - 格子点を Union-Find でまとめる(配線の両端、同じ点の端子どうし)。GND マーカーの成分が節点 0
  - 端子かマーカーを含む成分にだけ 1 から番号を振る
  - 戻り値 `{ netlist, markerNodes, probes }`。`probes` は StageProbe を `Probe` に直したもの
- `src/board/history.ts`: `createHistory(initial)`、`push`、`undo`、`redo`、`canUndo`、`canRedo`、`present`。最大 100 件。不変なオブジェクトとして実装する
- テスト: `model.test.ts`、`netlist.test.ts`、`history.test.ts`

## 受け入れ基準(すべてテストにする)
- [ ] rot 0/90/180/270 の端子位置が正しい(spdt の 3 端子を含む)
- [ ] 同じ格子点にある 2 つの部品の端子が同じ節点になる。配線の端点どうしもつながる。配線の途中にある格子点とはつながらない
- [ ] GND マーカーの点が節点 0、OUT マーカーの節点が `markerNodes.OUT` に入る
- [ ] 分圧回路(9 V 電池・20 kΩ・10 kΩ と配線)の盤面を `boardToNetlist` → `simulate` すると OUT が 3.0 V になる
- [ ] 部品を動かすと、端子についていた配線の端点が一緒に動き、他の配線は動かない
- [ ] `validateBoard` が、盤面外・上限超え・許されない値・長さ 0 の配線をそれぞれ検出し、正しい盤面では空配列を返す
- [ ] 固定部品は `movePart` `removePart` `clearBoard` で変わらない
- [ ] history: push → undo → redo で状態が戻る。undo の後に push すると redo の履歴が消える。101 件目で最古が捨てられる
- [ ] eseries: 抵抗の候補が 10 から 1e6 まで 121 個、コンデンサの候補が 1e-7 から 1e-3 まで 25 個
- [ ] `npm run check` が成功する

## 対象外
- 描画とタッチ操作(T10〜T12)
- ステージ定義(T07)

## 実装メモ
- `movePart` は基準点の絶対座標 (x, y) を受け取る(差分ではない)。固定部品は `rotatePart` `setPartValue` も無視する。
- `addPart` は `value` 省略時にカタログの既定値(電池 9 V・抵抗 1 kΩ・コンデンサ 10 µF)を入れる。値の許容判定は相対誤差 1e-9。
- 分圧回路の OUT は電池の内部抵抗 0.1 Ω により 3.0 V より約 10 µV 低い(`toBeCloseTo(3.0, 3)` で比較)。仕様どおりの挙動。
- `validateBoard` は盤面外の配線端点も検出する。GND マーカーなしの `boardToNetlist` は例外。
- 価格は `src/board/catalog.ts` に入れていない(T15 以降の `src/game/economy.ts` で扱う)。
