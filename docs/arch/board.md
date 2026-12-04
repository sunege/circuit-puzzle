# アーキテクチャ 5 節 盤面モデル(src/board)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 5. 盤面モデル(src/board)

### 5.1 座標と素子

- 盤面はグリッドの**格子点**で表す。x = 0..cols−1、y = 0..rows−1。y は下向き。
- 素子は基準点 (x, y) と回転 rot(0/90/180/270、時計回り)を持つ。端子位置 = 基準点 + 回転後のオフセット。
- 回転: オフセット (dx, dy) を 90° 回すと (−dy, dx)。部品を回すときは、中心(rot 0 のオフセット (1,0) の点)を動かさずに回す(T20)。
- 各部品は端子のほかに**本体の点**(`PartDef.body`、rot 0 のオフセット)を持つ。2 端子の部品は (1,0)、切替スイッチとトランジスタ(NPN・PNP)・FET は (1,0) と (2,0)、オペアンプと論理ゲートは三角形が覆う (1,−1)・(1,0)・(1,1)・(2,0)(T48・T116)、トランスは (1..2, −1..1) の 6 点(T189)。本体の点は、他の部品の本体・端子・配線と重ねられない(T20)。
- 同じ格子点にある端子どうしは接続される。配線は 2 つの格子点を結ぶ線分(UI が引くのは縦横だけ。前の版の斜めの配線も読める)で、**線分上のすべての格子点**で、その点の端子・マーカー・他の配線の**端点**とつながる(T22)。2 本の配線が、どちらにとっても途中の点で交わるだけならつながらない。部品の本体の点は接続点ではない。

| PartType | 端子(rot 0 のオフセット) | value の意味 |
| --- | --- | --- |
| `battery` | pos (0,0)、neg (2,0) | 電圧 V |
| `resistor` | a (0,0)、b (2,0) | 抵抗 Ω |
| `capacitor` | a (0,0)、b (2,0) | 容量 F |
| `inductor` | a (0,0)、b (2,0) | インダクタンス H(T44) |
| `pot` | a (0,0)、b (2,0)、w (1,−1) | 全体の抵抗 Ω(T45。調整は `setting`) |
| `varcap` | a (0,0)、b (2,0) | 最大の容量 F(T45。調整は `setting`) |
| `switch` | a (0,0)、b (2,0) | なし |
| `spdt` | common (0,0)、a (2,−1)、b (2,1) | なし |
| `diode` | anode (0,0)、cathode (2,0) | なし |
| `led` | anode (0,0)、cathode (2,0) | なし(T46) |
| `zener` | anode (0,0)、cathode (2,0) | 降伏電圧 V(T46) |
| `npn` | base (0,0)、collector (2,−1)、emitter (2,1) | なし(T47) |
| `pnp` | base (0,0)、emitter (2,−1)、collector (2,1)(エミッタが上) | なし(T100) |
| `nmos` | gate (0,0)、drain (2,−1)、source (2,1) | なし(T101) |
| `pmos` | gate (0,0)、source (2,−1)、drain (2,1)(ソースが上) | なし(T101) |
| `opamp` | minus (0,−1)、plus (0,1)、out (3,0) | なし(T48。基準点は端子でない。回転の中心は他と同じ (1,0)) |
| `gateAnd` / `gateOr` / `gateNand` / `gateNor` / `gateXor` | a (0,−1)、b (0,1)、y (3,0) | なし(T116。オペアンプと同じ形。ネットリストは kind `gate`、op は種類から `GATE_OPS`) |
| `gateNot` | a (0,0)、y (3,0)(本体は他のゲートと同じ 4 点) | なし(T121。入力 1 本。ネットリストの inputs は [a]) |
| `transformer` | p1 (0,−1)、p2 (0,1)、s1 (3,−1)、s2 (3,1) | 巻数比 n(一次 : 二次 = n : 1。T189。基準点は端子でない。回転の中心は (1,0)。p1・s1 が巻き始め) |
| `acSource` | pos (0,0)、neg (2,0) | なし(params に `SourceParams`) |
| `ammeter` | a (0,0)、b (2,0) | なし |
| `speaker` | a (0,0)、b (2,0)、本体の点 (1,0)(抵抗と同じ形) | なし(抵抗は `SPEAKER_OHMS` = 8。T194) |

`acSource`・`ammeter`・`speaker` は固定部品専用で、プレイヤーは置けない(MVP)。実験室だけは `LAB_ONLY_TYPES` のトレイに出る(スピーカーは 2 個まで。ショップ・`PRICES`・`PART_DEBUT_STAGE` には入れない)。記号は左の小さな四角(磁石)と右へ開く台形(コーン)で、文字は「スピーカー 8 Ω」(狭ければ `labelCands` が「8 Ω」だけにする)。

### 5.2 型

```ts
export type PartType = 'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'switch' | 'spdt' | 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gateAnd' | 'gateOr' | 'gateNot' | 'gateNand' | 'gateNor' | 'gateXor' | 'transformer' | 'acSource' | 'ammeter' | 'speaker';
export type Rot = 0 | 90 | 180 | 270;
export interface GridPoint { x: number; y: number }

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number; y: number; rot: Rot;
  value?: number;                                // battery / resistor / capacitor / inductor / pot / varcap / zener / transformer(巻数比)
  setting?: number;                              // 調整 0〜1(0.001 刻み)。adjustable の部品(pot / varcap)だけが持つ(T45)
  params?: SourceParams;                         // acSource(3.4。T43 で wave・offset・extra を追加)
  timing?: SwitchTiming;                         // switch・spdt だけ。時刻を決められる面での最初の状態と切り替える時刻(T70)
  fixed?: boolean;                               // ステージが置いた固定部品
}
/** start: switch は 0 = 開・1 = 閉、spdt は 0 = a(上)・1 = b(下)。flips: 切り替える時刻 [s](強い昇順・0 より大きい・TIMING_STEP_S = 0.1 の倍数・最大 MAX_FLIPS = 4 個) */
export interface SwitchTiming { start: 0 | 1; flips: number[] }
export interface Wire { id: string; from: GridPoint; to: GridPoint; fixed?: true } // fixed: ステージが置いた固定の配線(T74。id は fw1, fw2, …)
export interface BoardState { parts: PlacedPart[]; wires: Wire[]; markerMoves?: Record<string, GridPoint>; markerOff?: string[] } // markerMoves: 面の定義から動かした OUT の位置(キーはラベル。T87)。動かしていなければ省く。markerOff: 実験室で消した測定点のラベル(T90。ふつうの面は持たない。実験室は空でも持つ = T90 以降の形)。repaired?: string[] は故障の面で新品に交換した固定部品の id(T104。空なら省く)

export interface Marker { label: string; x: number; y: number; rail?: boolean } // 'GND', 'OUT', 'OUT1', 'OUT2' など。rail は GND レールの点
```

- 編集操作は `BoardState` を受け取り新しい `BoardState` を返す純粋関数(不変更新)。
- **部品のまとまり(T120)**: `catalog.ts` の `PartFamily = 'transistor'`(T121 で `'gate'`)、`PART_FAMILIES`(`transistor`: npn・pnp・nmos・pmos)、`PART_FAMILY_LABELS`(「トランジスタ」)、`FAMILY_MEMBER_LABELS`(種類のチップの文字 NPN・PNP・FET(N)・FET(P)。カード・ショップは `CATALOG[type].label` のまま)、`familyOf(type)`。同じまとまりの種類は端子の位置と本体の形が同じ(`catalog.test.ts` が守る)。`model.ts` の `setPartType(board, id, type)` が種類だけを替える(id・位置・向き・配線はそのまま、value・setting・params・timing は消す。違うまとまり・同じ種類・固定部品なら元の盤面)。セーブ・回路ファイルの部品の種類はそのまま(UI だけまとめる)。
- **ブラックボックスの箱(T106。`board/blackBox.ts`、純粋)**: `BoxArea { x; y; w; h; terminals }`(格子点 x..x+w−1 × y..y+h−1、端子は縁の点で番号 1, 2, … の順)。`BoardConstraints.blackBox?: BoxArea` があれば `validateBoard` が `boxAreaIssues(board, box)` で、箱の長方形の中(端子の点を除く)に部品の端子・配線の点がある、または本体が長方形(端子の点も)にある物を `BOX_INSIDE`「箱の中には置けません」(1 件)にする。id が `BOX_ID_PREFIX` = `box-` の部品・配線(箱の中身)は除く(`isBoxId`)。`inBoxRect`・`boxTerminalNo`・`boxBlocks(box, p)`(使えない点)・`segmentPoints`・`partBoxProblem(box?, part)`・`wireBoxProblem(box?, from, to)`(UI の `placeCheck`・`moveCheck`・`rotateCheck`・`markerCheck`・`tryWirePath`・`planBlocked(board, plan, box?)` も使う)。
- **故障(T104)**: `NetlistContext.fault?: FaultDef`(`{ partId; mode: 'open' | 'short' | 'value'; value? }`。`netlist.ts` に定義、`stages/types.ts` から再エクスポート)。`boardToNetlist` はその id の部品を、open → `FAULT_OPEN_OHMS` = 1 GΩ・short → `FAULT_SHORT_OHMS` = 1 mΩ の抵抗(1 つ目の端子 → 2 つ目の端子。抵抗・ダイオードなどの記録の向きと同じ)、value → 値を変えた同じ部品で作る(id は部品の id のまま)。`src/board` は面を知らないので、`netlistContextOf(stage, board)` が「`stage.fault` があり `board.repaired` にその id がない」ときだけ `ctx.fault` を入れる。`repaired` はセーブの `parseBoard` が残す(文字列の配列でなければ・空なら省く)。`withFixedParts`・`clearBoard`・`restoreFixtures` は spread で残す。
- **調整(T45)**: `setting` は adjustable の部品だけが持ち、置いたときは `DEFAULT_SETTING` = 0.5。交換(`setPartValue`)しても残る。`validateBoard` は「adjustable なのに setting がない・0〜1 の外」「adjustable でないのに setting がある」を弾き、セーブの読み込み(`save.ts`)も同じ条件で盤面を拒否する。`board/adjustable.ts`(純粋): `potResistances(total, s)` → `{ aw: max(R·s, 1 mΩ), wb: max(R·(1−s), 1 mΩ) }`、`varcapFarads(max, s)` = 最大 × 10^(s−1)、`adjustedText(part)`(部品の文字。可変抵抗「10 kΩ 41.1%」、可変コンデンサは今の容量を有効数字 3 桁で「40.0 µF」)、`adjustDetail(part)`(スライダの補足「a–w 4.11 kΩ・w–b 5.89 kΩ」「10.0 µF〜100 µF」)。
- **スイッチのタイミング(T70)**: `timing` は switch・spdt だけが持つ。時刻を決められる面(`switchEvents` を持たない面。6)でスイッチを置くと既定の `defaultTiming(durationS)` = `{ start: 0, flips: [観測時間の 1/3 を 0.1 秒に丸めた値(最小 0.1)] }` が付く(`placeCheck`)。時刻が決まっている面では付けない。交換・移動・回転では残る。`setPartTiming(board, id, timing)`(固定部品・switch/spdt でない部品・同じ値なら元の盤面)。`validateBoard` は `timingProblem(timing, durationS?)` の形の検査(start は 0/1、flips は 0 より大きく強い昇順・0.1 の倍数・最大 4 個、`BoardConstraints.durationS` があれば flips < durationS)と「switch/spdt 以外に timing がある」を弾く。
- 可変抵抗・可変コンデンサの見た目(T45): 可変抵抗は抵抗の記号に w から本体への矢印、可変コンデンサはコンデンサの記号に斜めの矢印。可変抵抗の文字はいつも w の反対側に置く(`layoutAnnotations`)。選択の枠(`selectionFrame`)は可変抵抗だけ上に w まで広い。
- **上限の検証(T50)**: `validateBoard` は固定部品を除いた種類ごとの数を `BoardConstraints.limits`(書いていない種類は 0)と比べる。自由な面は `constraintsOf` が全種類の記録(電池・置けない種類 0、ほかは `Infinity`)を渡すので、電池だけが弾かれる。
- プレイ中の `BoardState` は固定部品・固定の配線(`fixed: true`)も含む。`StageDef.reference` はどちらも含まないので、`withStageFixtures(stage, board)`(`stages/types.ts`。中身は `withFixedParts(stage.fixedParts, board, stage.fixedWires)`)で足してから使う。id が同じものは重ねない。
- 部品を動かす・回すとき、配線はついてこない(T203。配線は元の場所に残り、端子から離れる。元に戻すで戻せる)。`movePart` `rotatePart` は部品だけを変え、`normalizeWires` を通す。`followTerminals` は `markers.ts`(動かした OUT)だけが使う。
- **動かした OUT**(T87。`src/board/markers.ts`、純粋): `BoardState.markerMoves`。`moveMarker(board, label, to, home)`(home は面の定義の位置。今の点に端点があったプレイヤーの配線も `followTerminals` で動かし `normalizeWires` を通す。home に戻すとキーを消し、空なら項目ごと消す。同じ点なら同じ盤面)、`applyMarkerMoves(markers, moves?)`(レールは変えない)、`MarkerRules { cols; rows; groundY; home; movable }`、`markerMoveProblem(board, label, to, rules)`(動かせないラベル・盤の外・GND レールの行・部品の本体の点・ほかのマーカーと同じ点なら理由の日本語 `MARKER_*`。端子の点には置ける)、`markerMovesIssues(board, rules?)`(`validateBoard` が使う。rules がなければ動かした OUT はすべて問題)。**消した測定点**(T90、同じ `markers.ts`): `removeMarker(board, label)`(`markerOff` に足し、その `markerMoves` を捨てる。配線は残す)、`addMarker(board, label, to, home)`(`markerOff` から外して `to` に出す。配線は動かさない)、`firstOffMarker(board, rules)`(消えている測定点のうち番号の小さいラベル)、`withoutMarkerOff(markers, off?)`、`markerOffIssues(board, rules?)`(`validateBoard` が使う。ふつうの面で `markerOff` があれば問題、実験室ではラベルが測定点でない・重複・全部消しが問題)、`MARKER_LAST`・`MARKER_MAX`。`MarkerRules.lab?`(実験室)。`markerMoveProblem` は消した測定点を「ほかのマーカー」に数えない。`clearBoard`・`withFixedParts`・`movePart`・`rotatePart` は `markerMoves`・`markerOff` を残す(全消去でも動かした固定部品と OUT はそのまま)。
- 端子・本体の位置(`terminalPositions`・`bodyPositions`・`rotateOffset`)は T87 で `src/board/shape.ts` に移した(`model.ts` から再エクスポート。`markers.ts` が `model.ts` を値で読まないように)。
- **固定の配線(T74)**: `Wire.fixed`。`clearBoard` は固定部品と固定の配線を残す。`removeWire`・`normalizeWires` は固定の配線を消さない。UI は固定の配線を選べず(`hitWire` が除く。`pickTarget` は、固定の配線の途中の点からは接続点と同じ `point` を返し、配線を引き始められる)、範囲選択・消しゴム・つながった配線の選択からも外す(`multiSelect.ts`・`connectedWires`)。色は `.wire.fixed`(`--part-fixed`)。`withFixedParts` `clearBoard` `normalizeWires` `followTerminals` は 400 行対策で `src/board/fixed.ts` に移した(`model.ts` から再エクスポート)。`withoutFixedWires(board)` は固定の配線を外す。
- **置き場所の印(T74)**: `StageDef.slots?: SlotDef[]`(`{ type, x, y, rot }`)。`board/slots.ts` の `openSlots(slots, board)` が「まだ埋まっていない印」(同じ種類の部品が同じ x・y・rot か、本体の点が重なる位置にあれば埋まり)を返し、`ui/board/slotMarks.ts` の `renderSlots` が薄い破線の記号(`.slot`。値の文字なし)を、配線・部品より下の層に描く。`renderBoard` の最後の引数 `stage` の `slots`(T88 で `slots` から `stage` に変えた)。
- **配線の掃除(T56)**: 動かした・回した結果、配線の長さが 0 になる、または同じ 2 点(逆向きも)を結ぶ配線が 2 本になることがある。`normalizeWires(board)`(純粋)が長さ 0 の配線と 2 本目以降の重複を消す(何も消さなければ同じ参照)。`movePart` / `rotatePart` は配線を動かさない(T203)ので、いまは安全網として通すだけ。`validateBoard` の「長さ 0」「重なり」の検査は安全網として残す。
- `layout.ts`(T20): `placementConflict(board, part, ignoreId?, groundY?)`(重なりの理由の日本語、なければ null。本体×本体・本体×端子・端子×本体・本体×配線(線分上の全格子点)。端子×端子は許す。固定部品も相手。T29: `groundY` を渡すと、本体の点がその行にあれば `CONFLICT_RAIL`「GND レールの上には部品の本体を置けません」。端子をレールに置くのは許す。UI の `placeCheck` / `moveCheck` / `rotateCheck` は `stage.ground.y` を渡す)、`wireGridPoints(wire)`、`terminalJunctions(board)`(2 つ以上の端子が集まる点)。T22 で `wireInteriorPoints(wire)`(両端を除く途中の格子点)、`wireBlocked(board, from, to)`(線分が部品の本体の点を通る・終わるなら true)、`pointInfo(board, markers)`(格子点ごとの `{degree, attached}`。degree = その点を端点とする配線の数 + 途中を通る配線の数×2 + 端子の数 + マーカーの数、attached = 端点・端子・マーカーの数)、`junctionPoints(board, markers)`(●を描く点 = degree ≥ 3 かつ attached ≥ 1 の点 + `terminalJunctions`。途中どうしの十字の交差は degree 4 だが attached 0 なので●にしない。T29: `rail` のマーカーの点には描かない)、`floatingEnds(board, markers)`(degree 1 の配線の端点)を足した。 T69: `openTerminals(board, markers): { partId; point }[]`(degree 1 の部品の端子 = その点に他の端子・配線・マーカーがない。固定部品も含む)。
- 信号源の見た目(T43。`ui/board/symbols.ts`・`ui/board/labels.ts`・`ui/format.ts`): `symbolShapes(type, params?, rot?)` は丸の中に波の印(~・⊓⊔・∧∨。extra があれば元の波の下に小さな ~ を重ねる)を描き、部品の向きによらず横向きに見えるよう -rot だけ回し戻す。部品の文字は `partLabelText(part)`(信号源は `formatSource(params)`: 「交流 ±5 V・10 Hz」「方形波 0〜5 V・1 Hz」、extra があれば 2 行目に「＋ ±1 V・200 Hz」で、元が正弦波なら 1 行目の種類を「混ざった波」)。`LabelPlacement.text` は `\n` で複数行になり、`labelSize(text)` が全角を広く数えた大きさを返す。
- `boardToNetlist(board, stage)`(board は固定部品込み): 格子点を Union-Find でまとめ(配線は、線分上の格子点のうち端子・マーカー・配線の端点がある点とすべてつなぐ。T22)、GND マーカーの点を節点 0 にする(GND が複数あればすべて 1 つの節点にまとめる。GND レールはこれで扱う)。端子かマーカーを含む成分だけに節点番号を振る。スイッチ類のイベントは、時刻が決まっている面は `stage.switchEvents` から、決められる面は部品の `timing` から付ける(5.4)。戻り値は `{ netlist, markerNodes: Record<string, NodeId>, probes: Probe[], pointNodes: Record<string, NodeId> }`(`probes` は `stage.probes` を節点・要素 id に解決したもの)。`pointNodes`(T25)はテスター用の「格子点 `"x,y"` → 節点」で、端子・マーカー・配線の線分上のすべての格子点のうち、回路(端子かマーカーのある成分)につながる点だけが入る。端子もマーカーもない孤立した配線の点は入らず(節点も増やさない)、2 本の配線が途中で交わるだけの点も入らない。
- トランジスタの見た目(T47): 丸の中にベースの縦線、コレクタ・エミッタへの斜線、エミッタに外向きの矢印。切替スイッチと同じ形なので、トレイの縦長のアイコン・選択の枠(`selectionFrame`)・文字の障害物(基準点から残りの 2 端子への線)・鍵の位置は切替スイッチと同じ扱い。PNP(T100)は同じ形で、エミッタ(上)の矢印がベースへ向く(内向き)。FET(T101)も同じ形の枠で、丸の中に離れたゲートの線と 3 つに切れたチャネルの線、ドレイン・ソースへの折れ線、ソースにつながる真ん中の線に矢印(N は内向き・P は外向き)。この 5 種類は `ui/board/geometry.ts` の `isForkShaped(type)` でまとめて判定する(トレイのアイコン・`selectionFrame`・labels.ts の障害物と鍵)。
- オペアンプの見た目(T48): 右向きの三角形(局所 (20,±56)・(106,0))に、− (0,−40)・+ (0,40)・out (120,0) への線。− と + の印は部品を回しても横向きに見えるよう -rot だけ回し戻す(`symbolShapes` の rot。ドラッグ中の影も rot を渡す)。選択の枠は `{ x: -12, y: -52, w: 144, h: 104 }`、トレイのアイコンの viewBox は `-8 -60 136 120`、文字の障害物は 3 端子を結ぶ三角形の 3 辺、鍵は局所 (84, ±28)。空の盤(13×13・GND レールあり)では、置けるどの位置・向きからでも回せる(`placement.test.ts`)。
- **論理ゲートの部品(T116。`board/gates.ts`、純粋)**: `GatePartType`(`gateAnd`・`gateOr`・`gateNot`・`gateNand`・`gateNor`・`gateXor`)、`GATE_OPS`(種類 → `GateOp`)、`isGateType(type)`、`GATE_RING_WARNING`「ゲートが輪になって決まりません(反転が奇数個の輪は揺れ続けます)」、`gateRingWarning(board, sim)`(sim の warnings に `devices did not converge` があり、盤にゲートがあれば `GATE_RING_WARNING`、それ以外は null。play が評価のたびに `.board-banner` の `setAlert` へ渡す)。見た目(`ui/board/symbols.ts`): AND は D 字形、OR は盾形、NOT は三角と出力の丸(入力の線は (0,0) から)、NOR は OR + 出力の丸、NAND は D 字形と出力の丸、XOR は後ろがへこんだ盾形と後ろの弧(T121)。電源の線は描かない。選択の枠・トレイのアイコン・文字の障害物・鍵の位置はオペアンプと同じ扱いで、`ui/board/geometry.ts` の `isTriangleShaped(type)`(opamp と全ゲート)で判定する。
- **トランスの部品(T189)**: ネットリストは `{ kind: 'transformer', id, p1, p2, s1, s2, ratio: value }`。記号(`ui/board/symbols.ts`)は左に一次のコイル(x = 40、山は右向き)、右に二次のコイル(x = 80、山は左向き)、間に鉄心の縦線 2 本(x = 56・64)、巻き始めの点 (31, −27)・(89, −27)、端子からコイルの端まで横の線(`partLeads.ts` も同じ)。選択の枠・トレイのアイコンはオペアンプと同じ(`ui/board/geometry.ts` の `isWideShaped(type)` = `isTriangleShaped` かトランス、`isTransformer(type)`)。文字は記号の中央 (60, 0) から上下 54 px(縦向きなら左右 48 px)、文字の障害物は 4 端子を結ぶ長方形の 4 辺、鍵は局所 (104, 0)・(16, 0)。タップの当たり(`ui/placement.ts` の `hitPart`)は局所 (60, 0) を中心に横 ±30・縦 ±36。面の `allowedValues` で絞れる(`ValuedType`)。面 72〜74(T190。`data/stage72〜74.json`、テストは `stages/transformerStages.test.ts`)は固定の `acSource` と OUT の固定の負荷 1 kΩ を持ち、`limits` と `allowedValues.transformer` を支給する巻数比だけにしている(72 は 10:1、73 は 1:1、74 は 10:1 と 20:1)。面 74 の 10:1 は面 72 の支給の手持ち。面 75〜77(T191。`data/stage75〜77.json`、テストは `stages/adapterStages.test.ts`)は 19×15(T193 で配置を詰めた)・OUT (16,3)・固定の `acSource` と負荷 1 kΩ。**前の面の想定解を同じ座標の固定部品・固定の配線で置く**: `acSource` `v1`(2,12 rot 90)・トランス `xf1`(4,4)・ダイオード `d1`(7,3)・`d2`(7,5)・`d3`(0,12 rot 270、盤の左端を回り込む)・`d4`(7,10 rot 270)(ブリッジの + は (9,3)、固定部品は x ≤ 10 に収まる)、面 77 はさらにコンデンサ `c1`(10,3 rot 90、1000 µF)。面 77 だけは OUT への線を切ってあり、x = 11〜15 がプレイヤーの場所(470 Ω とツェナーでつなぐ)。面 78・79(T192。`data/stage78・79.json`、テストは `stages/adapterRegulatorStages.test.ts`)は盤 19×15(右端の 18 列目に固定のスイッチ `sw1`(18,3 rot 90)+ 100 Ω `r2`(18,5 rot 90)を OUT と GND の間に直列で置き、OUT から (16,3)〜(18,3) の固定の配線で結ぶ)。`switchEvents: { switch: [{ t: 0.15, closed: true }] }`。面 78 は面 77 と同じ固定部品(xf1・d1〜d4・c1)と固定の配線で、`limits` は resistor・zener・npn 各 1(エミッタフォロワ: `npn` (15,5) rot 270 のコレクタ (14,3) = C+、エミッタ (16,3) = OUT)。面 79 は固定が acSource・負荷・sw1・r2 だけで、想定解は面 75〜78 を同じ座標で重ねたもの(`debut: { diode: 1 }`、`allowedValues.transformer: [10, 20]`)。ripple 判定 `fromS` 0.05、観測 0.3 s。
- ElementSpec の id は PlacedPart の id をそのまま使う。ただし可変抵抗は抵抗 2 本 `<id>:aw`(a–w)・`<id>:wb`(w–b)になる(T45)。可変コンデンサは今の容量(`varcapFarads`)のコンデンサ。

### 5.4 公開関数(T06 で実装済み)

- `catalog.ts`: `CATALOG: Record<PartType, PartDef>`(`label` 表示名、`terminals`、`valueKind`、`placeable`、`adjustable`(置いた後に `setting` をスライダで変えられるか。T45 で pot・varcap が true)、`defaultValue`(pot 10 kΩ、varcap 100 µF)、`candidates`)、`PART_TYPES`。T120 で `PART_FAMILIES`・`PART_FAMILY_LABELS`・`FAMILY_MEMBER_LABELS`・`familyOf`(5.2)。
- `eseries.ts`: `RESISTOR_VALUES`(121 個)、`CAPACITOR_VALUES`(25 個)、`INDUCTOR_VALUES`(25 個。T44)、`POT_VALUES`(1 k・10 k・100 kΩ。T45)、`VARCAP_VALUES`(1・10・100・1000 µF。T45)、`ZENER_VALUES`(3.3・4.7・5.1・6.2 V。T46)、`TRANSFORMER_RATIOS`(1・2・5・10・20。T189)、`BATTERY_VALUES`。`model.ts` の `ValuedType`(値を持つ種類 = `allowedValues` で絞れる種類)は `'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'zener' | 'transformer'`、判定は `isValuedType(type)`。`ValueKind` は `'volts' | 'ohms' | 'farads' | 'henries' | 'ratio'`(T189)。`validateBoard` の値の検証はこのすべての種類が対象(T45 から。前は電池・抵抗・コンデンサだけ)。
- `model.ts`: `normalizeWires(board)`(T56。長さ 0・同じ 2 点を結ぶ配線を消す。`movePart` `rotatePart` が内部で通す)。5.2 の型に加え `BoardConstraints { cols; rows; limits; allowedValues?; durationS? }`(StageDef からは `constraintsOf` で作る)、`StageProbe`、`terminalPositions(part)`、`bodyPositions(part)`(本体の点)、`addPart(board, {type,x,y,rot?,value?,setting?,params?,fixed?})`(末尾に追加。`value` 省略時は `defaultValue`。adjustable の部品は `setting` 省略時 0.5)、`movePart(board, id, x, y, opts?)`(**絶対座標**)、`rotatePart(board, id, shift?, opts?)`(中心を軸に回す。shift は回したあとの基準点のずらし。T87: `opts: MoveOptions { allowFixed? }` が true なら固定部品も動かす・回す。固定の配線は動かさない)、`removePart`、`setPartValue`、`setPartType(board, id, type)`(T120。5.2)、`setPartTiming(board, id, timing)`・`defaultTiming(durationS)`・`timingProblem(v, durationS?)`・`TIMING_STEP_S`・`MAX_FLIPS`(T70)、`setPartSetting(board, id, s)`(T45。0〜1・0.001 刻みに丸める `roundSetting`。adjustable でない部品・固定部品・同じ値なら元の盤面)、`addWire(board, from, to)`、`removeWire`、`clearBoard`、`withFixedParts(fixedParts, board)`、`validateBoard(board, constraints): string[]`、`nextPartId` / `nextWireId`。固定部品に対する移動・回転(`allowFixed` なし)・削除・値変更は元の盤面(同じ参照)を返す。`BoardConstraints.markers?: MarkerRules`(T87。`constraintsOf` が入れる)で `validateBoard` は `markerMoves` を検証する。
- `netlist.ts`: `boardToNetlist(board, ctx: NetlistContext)`。`NetlistContext { markers; probes: StageProbe[]; switchEvents? }`(`switchEvents` がある = 時刻が決まっている面。別のフラグは持たない。T70)。T29 から `StageDef` をそのまま渡さず、`netlistContextOf(stage)`(レールを展開したマーカー込み)を渡す。GND マーカーがなければ例外。`switchEvents` がある(時刻が決まっている面)ときは盤面内のすべての switch / spdt に同じものを付ける(その種類がなければ空配列)。ないとき(時刻を決められる面)は部品の `timing` から作る。純粋な `partSwitchEvents(part, ctx): SwitchEvent[] | SpdtEvent[]`(T70。switch は start 1 なら `{ t: 0, closed: true }` から始め flips ごとに反転、spdt は start 1 なら `{ t: 0, to: 'b' }` から。timing がなければイベントなし = 開・a のまま)を export する。
- `items.ts`(T31): 手持ちの品物のキー `ItemKey = string`。値を持つ種類(battery / resistor / capacitor / inductor / pot / varcap / zener)は `` `${type}:${String(value)}` ``(例 `resistor:10000`、`capacitor:0.0001`、`battery:1.5`、`pot:10000`、`varcap:0.0001`)、持たない種類は `type` だけ(`switch`)。`itemKey(type, value?)`、`partItemKey(part)`、`defaultItemKey(type)`(`CATALOG` の既定値の品物)、`parseItemKey(key): { type; value? } | null`(プレイヤーが置ける種類で、値は候補リストの要素そのもの・書き方が `String` と同じ、値の要らない種類に値がない、のときだけ返す)、`itemLabel(key)`(「抵抗 10 kΩ」「スイッチ」)、`formatValue(type, value)`(値の書式。インダクタは「1 mH」「470 mH」「10 H」、ツェナーは電池と同じ「5.1 V」、トランスは「10:1」。`ui/format.ts` はこれを再エクスポートする)。
- `history.ts`: `History<T> { past; present; future }` とその関数。`push` は同じ参照なら何もしない。`past` は最大 100 件(= 100 回戻れる)。

### 5.5 配線ごとの電流(T65 で実装済み)

`src/board/wireFlow.ts`(純粋)。T66 が破線の向き・大きさに使う。

```ts
export interface SegmentFlow { wireId: string; from: GridPoint; to: GridPoint; amps: number } // amps > 0 は from → to。GND レールの区間は wireId = 'rail'
export function sampleIndex(sim: Pick<SimResult, 'times'>, t: number): number;   // 時刻 t に最も近いステップ
export function partTerminalCurrents(part: PlacedPart, sim: SimResult, n: number): number[]; // 端子ごとの、配線から部品へ入る電流。並びは terminalPositions(part)
export function wireFlows(board, markers, sim, pointNodes, n): SegmentFlow[];
export function opampGroundReturns(board, markers, sim, n): { x: number; y: number; amps: number }[]; // T116 から論理ゲートの y も含む
```

- 配線を、線分上のうち 5.1 の規則でつながりが起きる点(両端・端子・マーカー・他の配線の端点)で区間に分け、GND レールの隣り合う格子点も区間にする(`rail`)。区間をすべて 1 Ω とみなした網に、端子から配線へ入る電流を流し込み、つながった成分ごとにラプラシアン L·φ = s を解く。区間の電流 = φ_from − φ_to(網が木なら一意、輪があれば全体で最も小さい流れ方)。`pointNodes` に点が 1 つもない成分は 0。
- オペアンプの out と論理ゲートの y(T116)は GND に対して出る(3.3)ので、`<id>:out` と同じ量が GND から引き込まれる。`opampGroundReturns` は、その分を out にいちばん近い GND マーカーの点から配線へ入る電流として返す(`wireFlows` が足す)。
- **ひと続きの道**(T86。`src/board/currentPaths.ts`、純粋): `currentPaths(flows: SegmentFlow[], board, markers): CurrentPath[]`、`CurrentPath { segments: SegmentFlow[]; amps: number }`。ちょうど 2 つの区間だけが集まり、端子・マーカーがない点でつながる区間を 1 本の道にまとめる(そこでは電流が分かれない)。`segments` は道をたどる向き(最初の区間の from → to)にそろえ(逆向きの区間は from・to を入れ替えて amps を反転)、各区間の `amps` は道の `amps` と同じ。GND レール(`wireId = 'rail'`)と長さ 0 の区間は道にしない。
- `partTerminalCurrents` の約束: 電池・信号源は + から出る向きが記録の正。ダイオード類は anode → cathode。トランジスタ(NPN・PNP)は c・b が入る向きで e = −(c + b)。FET は gate 0、drain は `<id>:d`、source は −`<id>:d`。オペアンプの − と + は 0、out は −`<id>:out`。論理ゲート(T116)は a・b が 0、y が −`<id>:out`。トランス(T189)は p1 = `<id>:p`・p2 = −`<id>:p`・s1 = `<id>:s`・s2 = −`<id>:s`。可変抵抗の w は `<id>:wb` − `<id>:aw`。

### 5.6 電位の色の計算(T85 で実装済み)

`src/board/potential.ts`(純粋)。
- `definedNodes(netlist, t): boolean[]`(長さ nodeCount): 節点 0 から、2 端子の素子の両端・閉じたスイッチ(3.2 の約束で時刻 t + 1e-9 以下のイベントを適用)・切替スイッチの common とつながっている側・トランジスタ(NPN・PNP)の 3 端子・FET のドレインとソース(ゲートはつながない)・オペアンプと論理ゲート(T116)の出力と節点 0・トランスの p1–p2 と s1–s2(T188・T189。一次と二次の間はつながないので、二次をどこにもつながなければ不定)をたどって届く節点が true(ゲートの入力はつながない)。届かないものは電位不定。
- `potentialRange(sim): { lo; hi }`(全節点・全ステップの最小・最大に 0 を含める)、`potentialFraction(v, range)`(0〜1。幅 1e-6 未満は 0)。

### 5.3 値の候補

- 抵抗: E24(10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91)× 10ⁿ、10 Ω〜1 MΩ(両端含む)。
- コンデンサ: E6(10, 15, 22, 33, 47, 68)× 10ⁿ、0.1 µF〜1000 µF(両端含む)。
- インダクタ(T44): E6 × 10ⁿ、1 mH〜10 H(両端含む。25 個)。既定の値は 100 mH。
- 可変抵抗(T45): 全体の抵抗 1 kΩ・10 kΩ・100 kΩ。既定 10 kΩ。値の書式は抵抗と同じ。
- 可変コンデンサ(T45): 最大の容量 1・10・100・1000 µF。既定 100 µF。値の書式はコンデンサと同じ(品物は最大の容量で表す)。
- ツェナー(T46): 降伏電圧 3.3・4.7・5.1・6.2 V。既定 5.1 V。品物のキーは `zener:5.1`、表示は「ツェナー 5.1 V」。
- LED(T46): 値なし(品物のキーは `led`、表示名「LED」)。
- トランジスタ(T47): 値なし(品物のキーは `npn`、表示名「トランジスタ」)。
- PNP(T100): 値なし(品物のキーは `pnp`、表示名「トランジスタ(PNP)」)。
- FET(T101): 値なし(品物のキーは `nmos`・`pmos`、表示名「FET(N)」「FET(P)」)。
- オペアンプ(T48): 値なし(品物のキーは `opamp`、表示名「オペアンプ」)。
- トランス(T189): 巻数比 1・2・5・10・20(`TRANSFORMER_RATIOS`)。既定 10。品物のキーは `transformer:10`、値の書式は「10:1」、表示は「トランス 10:1」。
- 論理ゲート(T116・T121): 値なし(品物のキーは `gateAnd`・`gateOr`・`gateNot`・`gateNand`・`gateNor`・`gateXor`、表示名は「AND」「OR」「NOT」「NAND」「NOR」「XOR」。トレイは `PART_FAMILIES.gate` の 1 つのボタン「論理ゲート」)。
- 電池: 1.5 / 3 / 5 / 9 V。
- ステージの `allowedValues` があれば、その値だけに絞る。
- 浮動小数の誤差を避けるため、値は候補リストの要素そのもの(同じ number)を使う。
- 手持ちは値ごとの品物(`items.ts` の `ItemKey`)で数える(T31)。キーの値も候補リストの要素そのもので、`String` と `Number` の往復で同じ数に戻る。
