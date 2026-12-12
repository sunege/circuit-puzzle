# アーキテクチャ 5 節 盤面モデル(src/board)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 5. 盤面モデル(src/board)

### 5.1 座標と素子

- 盤面はグリッドの**格子点**で表す。x = 0..cols−1、y = 0..rows−1。y は下向き。
- 素子は基準点 (x, y) と回転 rot(0/90/180/270、時計回り)を持つ。端子位置 = 基準点 + 回転後のオフセット。
- 回転: オフセット (dx, dy) を 90° 回すと (−dy, dx)。部品を回すときは、中心(rot 0 のオフセット (1,0) の点)を動かさずに回す。
- 各部品は端子のほかに**本体の点**(`PartDef.body`、rot 0 のオフセット)を持つ。本体の点は、他の部品の本体・端子・配線と重ねられない。
  - 2 端子の部品: (1,0)。切替スイッチ・トランジスタ(NPN・PNP)・FET: (1,0) と (2,0)。
  - オペアンプ・論理ゲート: 三角形が覆う (1,−1)・(1,0)・(1,1)・(2,0)。トランス: (1..2, −1..1) の 6 点。
- 同じ格子点にある端子どうしは接続される。配線は 2 つの格子点を結ぶ線分(UI が引くのは縦横だけ。斜めの配線も読める)で、**線分上のすべての格子点**で、その点の端子・マーカー・他の配線の**端点**とつながる。2 本の配線が、どちらにとっても途中の点で交わるだけならつながらない。部品の本体の点は接続点ではない。

| PartType | 端子(rot 0 のオフセット) | value の意味 |
| --- | --- | --- |
| `battery` | pos (0,0)、neg (2,0) | 電圧 V |
| `resistor` | a (0,0)、b (2,0) | 抵抗 Ω |
| `capacitor` | a (0,0)、b (2,0) | 容量 F |
| `inductor` | a (0,0)、b (2,0) | インダクタンス H |
| `pot` | a (0,0)、b (2,0)、w (1,−1) | 全体の抵抗 Ω(調整は `setting`) |
| `varcap` | a (0,0)、b (2,0) | 最大の容量 F(調整は `setting`) |
| `switch` | a (0,0)、b (2,0) | なし |
| `spdt` | common (0,0)、a (2,−1)、b (2,1) | なし |
| `diode` | anode (0,0)、cathode (2,0) | なし |
| `led` | anode (0,0)、cathode (2,0) | なし |
| `zener` | anode (0,0)、cathode (2,0) | 降伏電圧 V |
| `npn` | base (0,0)、collector (2,−1)、emitter (2,1) | なし |
| `pnp` | base (0,0)、emitter (2,−1)、collector (2,1)(エミッタが上) | なし |
| `nmos` | gate (0,0)、drain (2,−1)、source (2,1) | なし |
| `pmos` | gate (0,0)、source (2,−1)、drain (2,1)(ソースが上) | なし |
| `opamp` | minus (0,−1)、plus (0,1)、out (3,0) | なし(基準点は端子でない。回転の中心は (1,0)) |
| `gateAnd` / `gateOr` / `gateNand` / `gateNor` / `gateXor` | a (0,−1)、b (0,1)、y (3,0) | なし(オペアンプと同じ形。ネットリストは kind `gate`、op は `GATE_OPS`) |
| `gateNot` | a (0,0)、y (3,0)(本体は他のゲートと同じ 4 点) | なし(ネットリストの inputs は [a]) |
| `delay` | inp (0,0)、out (3,0) | 遅れの長さ [s](`DELAY_VALUES` = 0.002・0.005・0.01・0.02・0.03・0.04・0.05・0.1・0.2・0.3・0.5、既定 0.3。`ValueKind` は `'seconds'`、表示は ms、品物のキーは `delay:0.3`。まとまりには入れない)(NOT ゲートと同じ本体の点。ネットリストは `{ kind: 'delay', id, inp, out, seconds }`。電流は inp が 0、out が `<id>:out`。出力は GND に対して決まる。記号は四角い箱に時計(針は回し戻す)と、入力・出力の線に信号の向きの矢印(部品と一緒に回す)。`isTriangleShaped` に含む。50 mA 超で焼ける。値段 80・初登場 109) |
| `keyboard` | com (0,0)、out (3,−1)、gate (3,1) | なし。`params`(`SourceParams`: `wave` は `square`・`triangle`・`saw`・`sine`、`amplitude` は 5 固定、`hz` は「測定で押す音」。既定 `DEFAULT_KEYBOARD_PARAMS` = のこぎり波・5 V・440 Hz。`board/keyboard.ts`)。乗算器を左右に反転した形・同じ本体の点(ネットリストは `{ kind: 'keyboard', id, out, gate, com, wave, amplitude, hz, notes }`。`notes` は `[{ t: 0, hz }, { t: 0.6 · durationS, hz: null }]`、`ctx.durationS` がなければ押しっぱなし)。電流は out が `<id>:out`、gate が `<id>:gate`、com が 2 つの和の逆向き。out・gate は com に対して決まる。記号は箱に白鍵 3 本・黒鍵 2 本(部品と一緒に回す)と、端子の印「音」「ゲート」(文字。`ui/board/terminalMarks.ts` が回さずに描く)。`isTriangleShaped` に含む。焼けない。名前札は「鍵盤 のこぎり波」(`formatKeyboard`)。`LAB_ONLY_TYPES`(実験室だけ・1 個まで)。`PRICES`・`PART_DEBUT_STAGE` には入れない |
| `tracer` | com (0,0)、plus (3,−1)、step (3,1) | なし。`tracer?: TracerParams`(`{ mode: 'two' \| 'npn'; ohms: 100 \| 1000 }`。既定 `DEFAULT_TRACER_PARAMS` = 2 端子・1 kΩ。`board/tracer.ts`。`readTracerParams` が読み込みで壊れた欄を既定に直す。セーブ・回路のファイル・共有の URL・貼り付けで残る。`setPartTracer(board, id, tracer)`(`board/tracer.ts`)が変える)。鍵盤と同じ形・同じ本体の点。ネットリストは `{ kind: 'tracer', id, plus, step, mode, ohms, durationS }`(`durationS` は `ctx.durationS`、なければ 2)で、**com の端子の格子点は GND マーカーと同じ節点 0**(`boardToNetlist` が union する。つながなくてよい)。電流は plus が `<id>:i` の逆向き、com が同じ量(step は 0)。記号は箱に小さな画面と曲線(部品と一緒に回す)、端子の印「−」「+」「B」(`terminalMarks.ts`)。`isTriangleShaped` に含む。焼けない。名前札は「トレーサー 2 端子」「トレーサー トランジスタ」(`formatTracer`)。`LAB_ONLY_TYPES`(実験室だけ・1 個まで)。`PRICES`・`PART_DEBUT_STAGE` には入れない |
| `pen` | com (0,0)、x (3,−1)、y (3,1) | なし。`pen?: PenParams`(`{ points: [number, number][]; loops: 1 \| 2 \| 4 \| 8 }`。`points` は −5〜5 の整数の格子点の列で 40 点まで(1 マス = 1 V。最後から最初へ閉じる)。既定 `DEFAULT_PEN_PARAMS` = 見本の「星」・4 周。見本 8 つは `PEN_PRESETS: { name; points }[]`(星・家・ハート・円・四角・旗・魚・矢印。T298 のシートと T300 の回路例が使う)。`board/pen.ts`。`readPenParams` が読み込みで壊れた欄を直す(点が整数の組でない・範囲外を含む → 既定の絵、41 点目以降は捨てる、`loops` が 1・2・4・8 でない → 4)。セーブ・回路のファイル・共有の URL・貼り付けで残る。`setPartPen(board, id, pen)` が変える)。トレーサーと同じ形・同じ本体の点。ネットリストは `{ kind: 'pen', id, x, y, points, loops, durationS }`(`durationS` は `ctx.durationS`、なければ 2)で、**com の端子の格子点は GND マーカーと同じ節点 0**(トレーサーと同じ union。つながなくてよい)。電流は x が `<id>:x`・y が `<id>:y` の逆向き、com が 2 つの和。記号は箱に小さな星の線(部品と一緒に回す)、端子の印「−」「X」「Y」(`terminalMarks.ts`)。`isTriangleShaped` に含む。焼けない。名前札は「ペン 4 周」(`formatPen`)。`LAB_ONLY_TYPES`(実験室だけ・1 個まで)。`PRICES`・`PART_DEBUT_STAGE` には入れない。トレイは T300 でキットとつなぐまでいつも出る |
| `multiplier` | x (0,−1)、y (0,1)、out (3,0) | なし(論理ゲートと同じ形・同じ本体の点。ネットリストは `{ kind: 'multiplier', id, x, y, out }`。OUT = X × Y ÷ 10。電流は x・y が 0、out が `<id>:out`。出力は GND に対して決まる。記号は四角い箱に丸と ×、X・Y の印は回し戻す。`isTriangleShaped` に含む。値段 80・初登場 99) |
| `transformer` | p1 (0,−1)、p2 (0,1)、s1 (3,−1)、s2 (3,1) | 巻数比 n(一次 : 二次 = n : 1。基準点は端子でない。回転の中心は (1,0)。p1・s1 が巻き始め) |
| `acSource` | pos (0,0)、neg (2,0) | なし(params に `SourceParams`) |
| `ammeter` | a (0,0)、b (2,0) | なし |
| `speaker` | a (0,0)、b (2,0)、本体の点 (1,0)(抵抗と同じ形) | なし(抵抗は `SPEAKER_OHMS` = 8) |

`acSource`・`ammeter`・`speaker` は固定部品専用で、プレイヤーは置けない。実験室だけは `LAB_ONLY_TYPES` のトレイに出る(電流計・スピーカーは 2 個まで、鍵盤(T283)・カーブトレーサー(T292)・お絵かきペン(T297)は 1 個まで。ショップ・`PRICES`・`PART_DEBUT_STAGE` には入れない)。スピーカーの記号は左の小さな四角(磁石)と右へ開く台形(コーン)で、文字は「スピーカー 8 Ω」(狭ければ `labelCands` が「8 Ω」だけにする)。

### 5.2 型

```ts
export type PartType = 'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'switch' | 'spdt' | 'diode' | 'led' | 'zener' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'gateAnd' | 'gateOr' | 'gateNot' | 'gateNand' | 'gateNor' | 'gateXor' | 'transformer' | 'multiplier' | 'delay' | 'keyboard' | 'tracer' | 'pen' | 'acSource' | 'ammeter' | 'speaker';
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
  - `wireGridPoints`、`wireInteriorPoints`(両端を除く途中の格子点)、`wireBlocked(board, from, to)`(線分が部品の本体の点を通る・終わるなら true)、`terminalJunctions(board)`(2 つ以上の端子が集まる点)、`openTerminals(board, markers)`(その点に他の端子・配線・マーカーがない部品の端子。固定部品も含む)、`floatingEnds(board, markers)`(degree 1 の配線の端点)。
  - `pointInfo(board, markers)`: 格子点ごとの `{degree, attached}`。degree = 端点とする配線の数 + 途中を通る配線の数×2 + 端子の数 + マーカーの数、attached = 端点・端子・マーカーの数。
  - `junctionPoints(board, markers)`: ●を描く点 = degree ≥ 3 かつ attached ≥ 1 の点 + `terminalJunctions`。途中どうしの十字の交差は●にしない。`rail` のマーカーの点には描かない。
- 信号源の見た目: `symbolShapes(type, params?, rot?)`(`ui/board/symbols.ts`)は丸の中に波の印を描き、向きによらず横向きに見えるよう -rot だけ回し戻す。部品の文字は `partLabelText(part)`(信号源は `formatSource(params)`)。`LabelPlacement.text` は `\n` で複数行になり、`labelSize(text)` が全角を広く数えた大きさを返す。 mod(AM)があれば(足す波の mod も)波の印は包絡線のある波 `amPath()`、`formatSource` は 1 行目を「AM ±6 V・5 kHz」・次の行に「声 100 Hz」・足す波は「＋ AM ±6 V・8 kHz・声 150 Hz」(T218)。
- `boardToNetlist(board, stage)`(board は固定部品込み): 格子点を Union-Find でまとめ(配線は、線分上の格子点のうち端子・マーカー・配線の端点がある点とすべてつなぐ)、GND マーカーの点を節点 0 にする(GND が複数あればすべて 1 つの節点にまとめる。GND レールはこれで扱う)。端子かマーカーを含む成分だけに節点番号を振る。スイッチ類のイベントは、時刻が決まっている面は `stage.switchEvents` から、決められる面は部品の `timing` から付ける(5.4)。
  - 戻り値は `{ netlist, markerNodes: Record<string, NodeId>, probes: Probe[], pointNodes: Record<string, NodeId> }`(`probes` は `stage.probes` を節点・要素 id に解決したもの)。
  - `pointNodes` はテスター用の「格子点 `"x,y"` → 節点」で、端子・マーカー・配線の線分上の格子点のうち、回路につながる点だけが入る。孤立した配線の点や、2 本の配線が途中で交わるだけの点は入らない。
- 見た目の共通の扱い(`ui/board/geometry.ts`): トランジスタ・FET は切替スイッチと同じ形で `isForkShaped(type)` でまとめて判定する。オペアンプと全ゲートは `isTriangleShaped(type)`、トランスを足したものは `isWideShaped(type)`(トランスは `isTransformer(type)`)。トレイのアイコン・`selectionFrame`・文字の障害物・鍵の位置は、この判定ごとに同じ扱い。
  - オペアンプ・ゲートの − と + の印は、部品を回しても横向きに見えるよう -rot だけ回し戻す(`symbolShapes` の rot。ドラッグ中の影も rot を渡す)。空の盤(13×13・GND レールあり)では、置けるどの位置・向きからでも回せる(`placement.test.ts`)。
- **論理ゲートの部品**(`board/gates.ts`、純粋): `GatePartType`、`GATE_OPS`(種類 → `GateOp`)、`isGateType(type)`、`GATE_RING_WARNING`「ゲートが輪になって決まりません(反転が奇数個の輪は揺れ続けます)」、`gateRingWarning(board, sim)`(sim の warnings に `devices did not converge` があり、盤にゲートがあれば `GATE_RING_WARNING`、それ以外は null。play が評価のたびに `.board-banner` の `setAlert` へ渡す)。
- **トランスの部品**: ネットリストは `{ kind: 'transformer', id, p1, p2, s1, s2, ratio: value }`。記号は左に一次・右に二次のコイルと間の鉄心(端子からコイルの端への横線は `partLeads.ts` も同じ)。タップの当たり(`ui/placement.ts` の `hitPart`)は記号の中央のまわり。面の `allowedValues` で絞れる(`ValuedType`)。トランスを使う面(72〜79)の配置・想定解はチケット T190〜T193 を見る。
- ElementSpec の id は PlacedPart の id をそのまま使う。ただし可変抵抗は抵抗 2 本 `<id>:aw`(a–w)・`<id>:wb`(w–b)になる。可変コンデンサは今の容量(`varcapFarads`)のコンデンサ。

### 5.4 公開関数

- `catalog.ts`: `CATALOG: Record<PartType, PartDef>`(`label`、`terminals`、`valueKind`、`placeable`、`adjustable`、`defaultValue`、`candidates`)、`PART_TYPES`。まとまり関連は 5.2。
- `eseries.ts`: `RESISTOR_VALUES`、`CAPACITOR_VALUES`、`INDUCTOR_VALUES`、`POT_VALUES`、`VARCAP_VALUES`、`ZENER_VALUES`、`TRANSFORMER_RATIOS`、`BATTERY_VALUES`(値は 5.3)。
- `model.ts`:
  - `ValuedType`(値を持つ種類 = `allowedValues` で絞れる種類)は `'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'zener' | 'transformer' | 'delay'`、判定は `isValuedType(type)`。`ValueKind` は `'volts' | 'ohms' | 'farads' | 'henries' | 'ratio' | 'seconds'`。`validateBoard` の値の検証はこのすべての種類が対象。
  - `BoardConstraints { cols; rows; limits; familyLimits?; allowedValues?; durationS?; markers?: MarkerRules; blackBox? }`(StageDef からは `constraintsOf` で作る)、`StageProbe`、`terminalPositions(part)`、`bodyPositions(part)`。
  - `addPart(board, {type,x,y,rot?,value?,setting?,params?,fixed?})`(末尾に追加。`value` 省略時は `defaultValue`。adjustable の部品は `setting` 省略時 0.5)、`movePart(board, id, x, y, opts?)`(**絶対座標**)、`rotatePart(board, id, shift?, opts?)`(shift は回したあとの基準点のずらし)。`opts: MoveOptions { allowFixed? }` が true なら固定部品も動かす・回す(固定の配線は動かさない)。
  - `removePart`、`setPartValue`、`setPartType`、`setPartTiming`・`defaultTiming`・`timingProblem`・`TIMING_STEP_S`・`MAX_FLIPS`、`setPartSetting(board, id, s)`(0〜1・0.001 刻みに丸める `roundSetting`)、`addWire(board, from, to)`、`removeWire`、`clearBoard`、`withFixedParts(fixedParts, board)`、`normalizeWires`、`validateBoard(board, constraints): string[]`、`nextPartId` / `nextWireId`。
- `netlist.ts`: `boardToNetlist(board, ctx: NetlistContext)`。`NetlistContext { markers; probes: StageProbe[]; switchEvents?; durationS?; fault? }`(`durationS` は観測時間。鍵盤の「測定で押す音」を 60 % まで押すのに使い、カーブトレーサー(T292)の掃く時間・お絵かきペン(T297)の周の長さにもなる(なければ 2 s)。`netlistContextOf` が `stage.durationS` を入れる)(`switchEvents` がある = 時刻が決まっている面。別のフラグは持たない)。`StageDef` をそのまま渡さず、`netlistContextOf(stage)`(レールを展開したマーカー込み)を渡す。GND マーカーがなければ例外。
  - `switchEvents` があるときは盤面内のすべての switch / spdt に同じものを付ける。ないときは部品の `timing` から作る。
  - `partSwitchEvents(part, ctx)`(純粋): switch は start 1 なら `{ t: 0, closed: true }` から始め flips ごとに反転、spdt は start 1 なら `{ t: 0, to: 'b' }` から。timing がなければイベントなし(開・a のまま)。
- `items.ts`: 手持ちの品物のキー `ItemKey = string`。値を持つ種類は `` `${type}:${String(value)}` ``(例 `resistor:10000`、`battery:1.5`)、持たない種類は `type` だけ(`switch`)。
  - `itemKey(type, value?)`、`partItemKey(part)`、`defaultItemKey(type)`、`parseItemKey(key): { type; value? } | null`(プレイヤーが置ける種類で、値は候補リストの要素そのもの・書き方が `String` と同じ、値の要らない種類に値がない、のときだけ返す)、`itemLabel(key)`(「抵抗 10 kΩ」「スイッチ」)、`formatValue(type, value)`(値の書式。ツェナーは電池と同じ「5.1 V」、トランスは「10:1」。`ui/format.ts` が再エクスポートする)。
- `history.ts`: `History<T> { past; present; future }` とその関数。`push` は同じ参照なら何もしない。`past` は最大 `HISTORY_LIMIT` = 100 件。

### 5.5 配線ごとの電流

`src/board/wireFlow.ts`(純粋)。破線の向き・大きさの描画(8.x の電流の表示)が使う。

```ts
export interface SegmentFlow { wireId: string; from: GridPoint; to: GridPoint; amps: number } // amps > 0 は from → to。GND レールの区間は wireId = 'rail'
export function sampleIndex(sim: Pick<SimResult, 'times'>, t: number): number;   // 時刻 t に最も近いステップ
export function partTerminalCurrents(part: PlacedPart, sim: SimResult, n: number): number[]; // 端子ごとの、配線から部品へ入る電流。並びは terminalPositions(part)
export function wireFlows(board, markers, sim, pointNodes, n): SegmentFlow[];
export function opampGroundReturns(board, markers, sim, n): { x: number; y: number; amps: number }[]; // 論理ゲートの y も含む
```

- 配線を、5.1 の規則でつながりが起きる点で区間に分け、GND レールの隣り合う格子点も区間にする(`rail`)。区間を 1 Ω とみなした網に、端子から配線へ入る電流を流し込み、つながった成分ごとにラプラシアン L·φ = s を解く。区間の電流 = φ_from − φ_to。`pointNodes` に点が 1 つもない成分は 0。
- オペアンプの out と論理ゲートの y は GND に対して出る(3.3)ので、`<id>:out` と同じ量が GND から引き込まれる。`opampGroundReturns` は、その分を out にいちばん近い GND マーカーの点から配線へ入る電流として返す(`wireFlows` が足す)。
- **ひと続きの道**(`src/board/currentPaths.ts`、純粋): `currentPaths(flows: SegmentFlow[], board, markers): CurrentPath[]`、`CurrentPath { segments: SegmentFlow[]; amps: number }`。ちょうど 2 つの区間だけが集まり、端子・マーカーがない点でつながる区間を 1 本の道にまとめる(そこでは電流が分かれない)。`segments` は道をたどる向き(最初の区間の from → to)にそろえ、各区間の `amps` は道の `amps` と同じ。GND レール(`wireId = 'rail'`)と長さ 0 の区間は道にしない。
- `partTerminalCurrents` の約束: 電池・信号源は + から出る向きが記録の正。ダイオード類は anode → cathode。トランジスタ(NPN・PNP)は c・b が入る向きで e = −(c + b)。FET は gate 0、drain は `<id>:d`、source は −`<id>:d`。オペアンプの − と + は 0、out は −`<id>:out`。論理ゲートは a・b が 0、y が −`<id>:out`。トランスは p1 = `<id>:p`・p2 = −`<id>:p`・s1 = `<id>:s`・s2 = −`<id>:s`。可変抵抗の w は `<id>:wb` − `<id>:aw`。

### 5.6 電位の色の計算

`src/board/potential.ts`(純粋)。
- `definedNodes(netlist, t): boolean[]`(長さ nodeCount): 節点 0 から、次をたどって届く節点が true。届かないものは電位不定。
  - 2 端子の素子の両端、閉じたスイッチ(3.2 の約束で時刻 t + 1e-9 以下のイベントを適用)、切替スイッチの common とつながっている側。
  - トランジスタ(NPN・PNP)の 3 端子、FET のドレインとソース(ゲートはつながない)。
  - オペアンプと論理ゲートの出力と節点 0(ゲートの入力はつながない)。
  - トランスの p1–p2 と s1–s2(一次と二次の間はつながないので、二次をどこにもつながなければ不定)。
- `potentialRange(sim, netlist?): { lo; hi; clamped? }`(全節点・全ステップの最小・最大に 0 を含める。netlist にトランスがあれば一次側の節点(GND を通らずトランスの辺も使わず p1・p2 からたどれる節点)を除く。除いた幅が 1e-6 未満なら全節点。除いたとき `clamped: true` で、一次側は端の色に張り付き、凡例の両端は「≤ 」「≥ 」付き)、`potentialFraction(v, range)`(0〜1。幅 1e-6 未満は 0)。

### 5.3 値の候補

- 抵抗: E24(10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91)× 10ⁿ、10 Ω〜1 MΩ(両端含む)。
- コンデンサ: E6(10, 15, 22, 33, 47, 68)× 10ⁿ、0.1 µF〜1000 µF(両端含む)。
- インダクタ: E6 × 10ⁿ、1 mH〜10 H(両端含む。25 個)。既定 100 mH。
- 可変抵抗: 全体の抵抗 1 kΩ・10 kΩ・100 kΩ。既定 10 kΩ。値の書式は抵抗と同じ。
- 可変コンデンサ: 最大の容量 1・10・100・1000 µF。既定 100 µF。値の書式はコンデンサと同じ(品物は最大の容量で表す)。
- ツェナー: 降伏電圧 3.3・4.7・5.1・6.2 V。既定 5.1 V。品物のキーは `zener:5.1`、表示は「ツェナー 5.1 V」。
- トランス: 巻数比 1・2・5・10・20(`TRANSFORMER_RATIOS`)。既定 10。品物のキーは `transformer:10`、値の書式は「10:1」、表示は「トランス 10:1」。
- 電池: 1.5 / 3 / 5 / 9 V。
- 値なしの種類(品物のキーは `type` だけ。表示名): LED「LED」、`npn`「トランジスタ」、`pnp`「トランジスタ(PNP)」、`nmos`・`pmos`「FET(N)」「FET(P)」、`opamp`「オペアンプ」、論理ゲート「AND」「OR」「NOT」「NAND」「NOR」「XOR」(トレイは `PART_FAMILIES.gate` の 1 つのボタン「論理ゲート」)。
- ステージの `allowedValues` があれば、その値だけに絞る。
- 浮動小数の誤差を避けるため、値は候補リストの要素そのもの(同じ number)を使う。
- 手持ちは値ごとの品物(`items.ts` の `ItemKey`)で数える。キーの値も候補リストの要素そのもので、`String` と `Number` の往復で同じ数に戻る。
