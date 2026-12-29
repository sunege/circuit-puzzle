# アーキテクチャ 5 節 盤面モデル: 型(5.2)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。 5 節のほかの小節は `board.md`。

### 5.2 型

```ts
export type PartType = 'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'switch' | 'spdt' | 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gateAnd' | 'gateOr' | 'gateNot' | 'gateNand' | 'gateNor' | 'gateXor' | 'srLatch' | 'dLatch' | 'dFlipFlop' | 'transformer' | 'multiplier' | 'delay' | 'keyboard' | 'tracer' | 'pen' | 'acSource' | 'ammeter' | 'speaker';
export type Rot = 0 | 90 | 180 | 270;
export interface GridPoint { x: number; y: number }

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number; y: number; rot: Rot;
  value?: number;                                // battery / resistor / capacitor / inductor / pot / varcap / zener / transformer(巻数比)
  setting?: number;                              // 調整 0〜1(0.001 刻み)。adjustable の部品(pot / varcap)だけが持つ
  params?: SourceParams;                         // acSource・keyboard
  tracer?: TracerParams;                         // tracer だけ。測るもの・直列の抵抗
  pen?: PenParams;                               // pen だけ。絵(格子点の列)・周の数
  timing?: SwitchTiming;                         // switch・spdt だけ。時刻を決められる面での最初の状態と切り替える時刻
  fixed?: boolean;                               // ステージが置いた固定部品
  label?: string;                                // 部品の文字(値の札)の置き換え。単元の面の固定部品が、長い信号源の札を短くする(`partLabelText`)
}
/** start: switch は 0 = 開・1 = 閉、spdt は 0 = a(上)・1 = b(下)。flips: 切り替える時刻 [s](強い昇順・0 より大きい・`TIMING_VALID_STEP_S` = 0.05 の倍数・最大 MAX_FLIPS = 4 個。UI で動かす刻みは `TIMING_STEP_S` = 0.1) */
export interface SwitchTiming { start: 0 | 1; flips: number[] }
export interface Wire { id: string; from: GridPoint; to: GridPoint; fixed?: true } // fixed: ステージが置いた固定の配線(id は fw1, fw2, …)
export interface BoardState { parts: PlacedPart[]; wires: Wire[]; markerMoves?: Record<string, GridPoint>; markerOff?: string[]; repaired?: string[]; repairsUsed?: number }
// markerMoves: 面の定義から動かした OUT の位置(キーはラベル。動かしていなければ省く)。markerOff: 実験室で消した測定点のラベル(ふつうの面は持たない。実験室は空でも持つ)。repaired: 故障の面で新品に交換した固定部品の id(空なら省く)。repairsUsed: 「新品に交換」を押した回数(元に戻しても減らない。0 なら省く。ないときは `repaired` の数)。セーブにも持つ

export interface Marker { label: string; x: number; y: number; rail?: boolean } // 'GND', 'OUT', 'OUT1', 'OUT2' など。rail は GND レールの点
```

- 編集操作は `BoardState` を受け取り新しい `BoardState` を返す純粋関数(不変更新)。固定部品に対する移動・回転(`allowFixed` なし)・削除・値変更は元の盤面(同じ参照)を返す。
- **部品のまとまり**(`catalog.ts`): `PartFamily`(`'transistor' | 'gate'`)、`PART_FAMILIES`(`transistor`: npn・pnp・nmos・pmos。`gate`: 全ゲート)、`PART_FAMILY_LABELS`、`FAMILY_MEMBER_LABELS`(チップの文字)、`familyOf(type)`。同じまとまりの種類は端子の位置と本体の形が同じ(`catalog.test.ts` が守る)。
  - `setPartType(board, id, type)`(`model.ts`)が種類だけを替える(id・位置・向き・配線はそのまま、value・setting・params・timing は消す。違うまとまり・同じ種類・固定部品なら元の盤面)。セーブの部品の種類はそのまま(UI だけまとめる)。
- **ブラックボックスの箱**(`board/blackBox.ts`、純粋): `BoxArea { x; y; w; h; terminals }`(端子は縁の点で番号 1, 2, … の順)。
  - `BoardConstraints.blackBox?` があれば `validateBoard` が `boxAreaIssues(board, box)` で、箱の中(端子の点を除く)の端子・配線の点・本体を `BOX_INSIDE`「箱の中には置けません」(1 件)にする。id が `BOX_ID_PREFIX` = `box-` の部品・配線(箱の中身)は除く(`isBoxId`)。
  - `inBoxRect(box, p)`(点が箱の長方形の中か。`ui/board/blackBoxMark.ts`・`stages/blackBox.ts` も使う)。
  - UI の `placeCheck`・`moveCheck`・`rotateCheck`・`markerCheck`・`tryWirePath`・`planBlocked` は `partBoxProblem`・`wireBoxProblem`・`boxBlocks` などを使う。
- **故障**: `NetlistContext.fault?: FaultDef`(`{ partId; mode: 'open' | 'short' | 'value'; value?; maxRepairs }`。`netlist.ts` に定義、`stages/types.ts` から再エクスポート)。`boardToNetlist` はその id の部品を、open → `FAULT_OPEN_OHMS` = 1 GΩ・short → `FAULT_SHORT_OHMS` = 1 mΩ の抵抗、value → 値を変えた同じ部品で作る。`netlistContextOf(stage, board)` が「`stage.fault` があり `board.repaired` にその id がない」ときだけ `ctx.fault` を入れる。
- **調整**: `setting` は adjustable の部品(pot・varcap)だけが持ち、置いたときは `DEFAULT_SETTING` = 0.5。交換しても残る。`validateBoard` とセーブの読み込み(`save.ts`)は、adjustable なのに setting がない・0〜1 の外、adjustable でないのに setting がある盤面を拒否する。
  - `board/adjustable.ts`(純粋): `potResistances(total, s)` → `{ aw, wb }`(各 max(…, 1 mΩ))、`varcapFarads(max, s)` = 最大 × 10^(s−1)、`adjustedText(part)`・`adjustDetail(part)`(部品の文字・スライダの補足)。
  - 可変抵抗の文字はいつも w の反対側(`layoutAnnotations`)。`selectionFrame` は可変抵抗だけ上に w まで広い。
- **スイッチのタイミング**: `timing` は switch・spdt だけが持つ。時刻を決められる面(`switchEvents` を持たない面)で置くと `defaultTiming(durationS)` = `{ start: 0, flips: [観測時間の 1/3 を 0.1 秒に丸めた値(最小 0.1)] }` が付く(`placeCheck`)。
  - `setPartTiming(board, id, timing)`(固定部品・switch/spdt でない部品・同じ値なら元の盤面)。`validateBoard` は `timingProblem(timing, durationS?)` と「switch/spdt 以外に timing がある」を弾く。
- **上限の検査の置き場**: `board/limits.ts` の `limitIssues(board, limits, familyLimits?): string[]`(`validateBoard` が呼ぶ。固定でない部品の種類ごと・まとまりごとの数の超過)。
- **上限の検証**: `validateBoard` は固定部品を除いた種類ごとの数を `BoardConstraints.limits`(書いていない種類は 0)と比べる。`BoardConstraints.familyLimits?`(部品セットの面。T267)があれば、固定でない仲間(トランジスタ・論理ゲート)の合計もまとまりごとの上限と比べる(`トランジスタは 2 個までです(いま 3 個)`)。自由な面は `constraintsOf` が全種類の記録(電池・置けない種類 0、ほかは `Infinity`)を渡す。
- プレイ中の `BoardState` は固定部品・固定の配線(`fixed: true`)も含む。`StageDef.reference` はどちらも含まないので、`withStageFixtures(stage, board)`(`stages/types.ts`)で足してから使う。id が同じものは重ねない。
- 部品を動かす・回すとき、配線はついてこない(T203。配線は元の場所に残り、端子から離れる)。`movePart` `rotatePart` は部品だけを変え、`normalizeWires` を通す。`followTerminals` は `markers.ts`(動かした OUT)だけが使う。
- **動かした OUT**(`src/board/markers.ts`、純粋): `BoardState.markerMoves`。
  - `moveMarker(board, label, to, home)`(測る点だけを動かし、配線は動かさない(T273)。home に戻すとキーを消し、空なら項目ごと消す)、`applyMarkerMoves(markers, moves?)`(レールは変えない)。
  - `MarkerRules { cols; rows; groundY; home; movable; lab? }`、`markerMoveProblem(board, label, to, rules)`(動かせないラベル・盤の外・GND レールの行・部品の本体の点・ほかのマーカーと同じ点なら理由の日本語 `MARKER_*`。端子の点には置ける)、`markerMovesIssues(board, rules?)`(`validateBoard` が使う。rules がなければ動かした OUT はすべて問題)。
  - **消した測定点**(`markerOff`): `removeMarker`(配線は残す)、`addMarker(board, label, to, home)`、`firstOffMarker(board, rules)`、`withoutMarkerOff(markers, off?)`、`markerOffIssues(board, rules?)`(ふつうの面で `markerOff` があれば問題、実験室ではラベルが測定点でない・重複・全部消しが問題)、`MARKER_LAST`・`MARKER_MAX`。
  - `clearBoard`・`withFixedParts`・`movePart`・`rotatePart` は `markerMoves`・`markerOff` を残す。
- 端子・本体の位置(`terminalPositions`・`bodyPositions`・`rotateOffset`)は `src/board/shape.ts`(`model.ts` から再エクスポート)。
- **固定の配線**: `Wire.fixed`。`clearBoard` は固定部品と固定の配線を残す。`removeWire`・`normalizeWires` は固定の配線を消さない。`withoutFixedWires(board)` は固定の配線を外す。`withFixedParts` `clearBoard` `normalizeWires` は `src/board/fixed.ts`(`model.ts` から再エクスポート)。
  - UI は固定の配線を選べず(`hitWire` が除く。`pickTarget` は固定の配線の途中の点からは接続点と同じ `point` を返し、配線を引き始められる)、範囲選択・消しゴム・`connectedWires` からも外す。色は `.wire.fixed`(`--part-fixed`)。
- **置き場所の印**: `StageDef.slots?: SlotDef[]`(`{ type, x, y, rot }`)。`board/slots.ts` の `openSlots(slots, board)` が「まだ埋まっていない印」(同じ種類の部品が同じ x・y・rot か、本体の点が重なる位置にあれば埋まり)を返し、`ui/board/slotMarks.ts` の `renderSlots` が薄い破線の記号(`.slot`)を配線・部品より下の層に描く。
- **配線の掃除**: `normalizeWires(board)` が長さ 0 の配線と 2 本目以降の重複を消す(何も消さなければ同じ参照)。`validateBoard` の「長さ 0」「重なり」の検査も安全網として残す。
- `layout.ts`:
  - `placementConflict(board, part, ignoreId?, groundY?)`: 重なりの理由の日本語、なければ null。本体×(本体・端子・配線の線分上の全格子点)が対象で、端子×端子は許す。固定部品も相手。`groundY` を渡すと本体の点がその行にあれば `CONFLICT_RAIL`(端子をレールに置くのは許す)。UI の `placeCheck` / `moveCheck` / `rotateCheck` は `stage.ground.y` を渡す。
  - **配線の間に入れる**(`board/wireInsert.ts`、純粋。T277): `insertOnWire(board, part, ignoreId?, blocked?)` は、まっすぐな 2 端子の部品(端子 2 つで本体がその間の直線上。カタログから判定)の端子 A〜B の区間が、プレイヤーの配線で隙間なく覆われているとき、その配線を A・B で切って間を取り除いた盤を返す(part は足さない。入れられなければ null)。覆う配線は同じ直線上の何本でもよく、固定の配線が 1 本でも入れば null。A・B の間の点に、ほかの部品の端子・本体、`blocked`(測定点の点)、覆っていない配線の端点・途中の点があれば null。外側の部分は向きを保って残し、長さ 0 は消し、最後に `normalizeWires`。UI の `placeCheck`・`moveCheck` が `CONFLICT_WIRE` のときだけ試す(`rotateCheck` は使わない)。
  - `wireGridPoints`、`wireInteriorPoints`(両端を除く途中の格子点)、`wireBlocked(board, from, to)`(線分が部品の本体の点を通る・終わるなら true)、`terminalJunctions(board)`(2 つ以上の端子が集まる点)、`openTerminals(board, markers)`(その点に他の端子・配線・マーカーがない部品の端子。固定部品も含む。ラッチの出力は Q・Q̄ の片方が使われていれば、もう片方を数えない)、`floatingEnds(board, markers)`(degree 1 の配線の端点)。
  - `pointInfo(board, markers)`: 格子点ごとの `{degree, attached}`。degree = 端点とする配線の数 + 途中を通る配線の数×2 + 端子の数 + マーカーの数、attached = 端点・端子・マーカーの数。
  - `junctionPoints(board, markers)`: ●を描く点 = degree ≥ 3 かつ attached ≥ 1 の点 + `terminalJunctions`。途中どうしの十字の交差は●にしない。`rail` のマーカーの点には描かない。
- 信号源の見た目: `symbolShapes(type, params?, rot?)`(`ui/board/symbols.ts`)は丸の中に波の印を描き、向きによらず横向きに見えるよう -rot だけ回し戻す。部品の文字は `partLabelText(part)`(信号源は `formatSource(params)`)。`LabelPlacement.text` は `\n` で複数行になり、`labelSize(text)` が全角を広く数えた大きさを返す。 mod(AM)があれば(合成波の mod も)波の印は包絡線のある波 `amPath()`、`formatSource` は 1 行目を「AM ±6 V・5 kHz」・次の行に「音 100 Hz」・合成波は「＋ AM ±6 V・8 kHz・音 150 Hz」(T218)。正弦波でない合成波は「＋ 方形波 0〜5 V・100 Hz・25%」、印も下にその形を重ねる。実験室の信号源(固定でない)は、狭ければ `shortSourceTexts(params)` の短い版(「±5 V・1 kHz / ＋ 0〜5 V・100 Hz」→「合成波」)を使う。ビット列(T391)は専用の印(階段)と「ビット列 0〜5 V・0110・1 マス 500 ms」(9 マス以上は並びの代わりに「16 マス」。周波数は書かない)。
- `boardToNetlist(board, stage)`(board は固定部品込み): 格子点を Union-Find でまとめ(配線は、線分上の格子点のうち端子・マーカー・配線の端点がある点とすべてつなぐ)、GND マーカーの点を節点 0 にする(GND が複数あればすべて 1 つの節点にまとめる。GND レールはこれで扱う)。端子かマーカーを含む成分だけに節点番号を振る。スイッチ類のイベントは、時刻が決まっている面は `stage.switchEvents` から、決められる面は部品の `timing` から付ける(5.4)。
  - 戻り値は `{ netlist, markerNodes: Record<string, NodeId>, probes: Probe[], pointNodes: Record<string, NodeId> }`(`probes` は `stage.probes` を節点・要素 id に解決したもの)。
  - `pointNodes` はテスター用の「格子点 `"x,y"` → 節点」で、端子・マーカー・配線の線分上の格子点のうち、回路につながる点だけが入る。孤立した配線の点や、2 本の配線が途中で交わるだけの点は入らない。
- 見た目の共通の扱い(`ui/board/geometry.ts`): トランジスタ・FET は切替スイッチと同じ形で `isForkShaped(type)` でまとめて判定する。オペアンプと全ゲートは `isTriangleShaped(type)`、4 端子の箱(トランス・ラッチ)を足したものは `isWideShaped(type)`(4 端子の箱は `isFourCorner(type)`)。トレイのアイコン・`selectionFrame`・文字の障害物・鍵の位置は、この判定ごとに同じ扱い。
  - オペアンプ・ゲートの − と + の印は、部品を回しても横向きに見えるよう -rot だけ回し戻す(`symbolShapes` の rot。ドラッグ中の影も rot を渡す)。空の盤(13×13・GND レールあり)では、置けるどの位置・向きからでも回せる(`placement.test.ts`)。
- **論理ゲートの部品**(`board/gates.ts`、純粋): `GatePartType`、`GATE_OPS`(種類 → `GateOp`)、`isGateType(type)`、`GATE_RING_WARNING`「ゲートが輪になって決まりません(反転が奇数個の輪は揺れ続けます)」、`gateRingWarning(board, sim)`(sim の warnings に `devices did not converge` があり、盤にゲートかラッチがあれば `GATE_RING_WARNING`、それ以外は null。play が評価のたびに `.board-banner` の `setAlert` へ渡す)。
- **ラッチの集積回路**(`board/latches.ts`、純粋。T382): `LatchPartType`(`srLatch`・`dLatch`・`dFlipFlop`)、`isLatchType(type)`、`latchElements(type, id, node, inner)`(NAND と NOT への展開。`node(端子の名前)` は端子の節点、`inner()` は部品の中だけの新しい節点)。シミュレータに新しい素子はない。出力のゲートの id はどの種類も `<id>:q`・`<id>:qb`。
  - `boardToNetlist` は、盤とマーカーの節点を全部振ったあとでラッチを展開する(中だけの節点は盤の節点の後ろの番号。`pointNodes` には入らない)。要素の並びは部品の並びのまま。
  - SR は qb を先に置く(1・1 のまま電源が入ると Q = 0)。D-FF は CK が 1 → 0 の瞬間の D を覚える。
  - 反復の上限はゲートの数に応じて広がる(`DeviceBank.maxIterations`。sim.md)ので、D-FF を何個並べても、決まる回路に `GATE_RING_WARNING` は出ない。
- **まとまり**(`board/families.ts`。`catalog.ts` から再エクスポート): `PartFamily` = `'transistor' | 'gate' | 'latch'`、`PART_FAMILIES`・`PART_FAMILY_LABELS`・`FAMILY_MEMBER_LABELS`・`familyOf(type)`。
- **トランスの部品**: ネットリストは `{ kind: 'transformer', id, p1, p2, s1, s2, ratio: value }`。記号は左に一次・右に二次のコイルと間の鉄心(端子からコイルの端への横線は `partLeads.ts` も同じ)。タップの当たり(`ui/placement.ts` の `hitPart`)は記号の中央のまわり。面の `allowedValues` で絞れる(`ValuedType`)。トランスを使う面(72〜79)の配置・想定解はチケット T190〜T193 を見る。
- ElementSpec の id は PlacedPart の id をそのまま使う。ただし可変抵抗は抵抗 2 本 `<id>:aw`(a–w)・`<id>:wb`(w–b)になる。可変コンデンサは今の容量(`varcapFarads`)のコンデンサ。

