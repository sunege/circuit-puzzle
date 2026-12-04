# アーキテクチャ 6 節 ステージ定義(src/stages)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 6. ステージ定義(src/stages)

音の面(`sound: true`)の観測時間は、信号源の周期のちょうど整数倍(0.01 s = 500 Hz の 5 周期・1000 Hz の 10 周期)にする。音のくり返しのつなぎ目が切れない(T196)。

```ts
export interface StageDef {
  id: number;                       // 1..
  title: string;                    // 例: "電池をつなぐ"
  goal: string;                     // プレイヤーに見せる目標文
  durationS: number;
  dtS?: number;                     // 時間刻み [s]。1e-3・5e-4・2e-4・1e-4 のどれか(ALLOWED_DT_S)。省くと 1e-3(T42)。実験室(`lab`)と自作の問題(`custom`)は例外で、1e-6 以上かつ durationS/dtS ≤ 20000(T91・T108)
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[];                // OUT・OUT1・OUT2 など。GND は書かない
  ground: { y: number };            // この行のすべての格子点が GND(GND レール)。全面 y = rows − 1
  fixedParts: PlacedPart[];         // fixed: true
  fixedWires?: Wire[];              // 固定の配線(T74)。fixed: true・id は fw1, fw2, …。reference.wires には入れない
  slots?: SlotDef[];                // 置き場所の印(T74)。{ type: PartType; x; y; rot }
  probes: StageProbe[];
  limits?: Partial<Record<PartType, number>>;          // 書いていない種類は 0 個。省くと自由な面(T50)
  allowedValues?: Partial<Record<'battery' | 'resistor' | 'capacitor', number[]>>;
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };  // あれば「時刻が決まっている面」(部品の timing は使わない)。なければ「時刻を決められる面」(T70。`isTimingLocked(stage)`)
  debut?: Record<ItemKey, number>;                     // 初登場で無料支給する品物と個数(T31。例 { "resistor:1800": 2 })
  lab?: true;                       // 実験室(T72。id 900 だけ。目標・判定・報酬なし。allStages() に入らない)
  sound?: true;                     // 音の面(T194。省くか true だけ。validateStage が false・文字列を拒む)。遊ぶ画面の「🔊 目標」「🔊 出力」は T196 が読む
  lesson?: true;                    // 単元の中の面(T141。id は 800〜899 だけ。手持ちを使わず(isInventoryFree)allStages には入らない。lab・custom とは同時に付けられず、ほかの面の id が 800〜899 なら validateStage が拒否する。getLessonStage は src/learn/stages.ts)
  custom?: true;                    // 自作の問題(T108。実験室の盤面から作る。id はファイル・保存では 0、遊ぶときは customStageId(i) = 1000 + i。lab とは同時に付けられない)
  coach?: true;                     // はじめの案内を出す面(T63。面 1 だけ。validateStage は省略か true だけ受け付ける)
  hints: string[];                  // 段階ヒント(方針 → 並べ方 → 値の目安。1〜3 個。T36)
  circuitName: string;              // クリア後に明かす回路の名前
  reference: BoardState;            // 想定解(固定部品は含めない)。故障の面は { parts: [], wires: [], repaired: [故障の id] }
  fault?: FaultDef;                 // 故障の面(T104)。{ partId(固定の 2 端子の部品。電池・信号源以外); mode: 'open' | 'short' | 'value'; value?(value のときだけ。その部品の候補の値) }
  blackBox?: BlackBoxDef;           // ブラックボックスの面(T106)。judge は { type: 'answer' }
}

// stages/blackBox.ts(T106)
export interface BlackBoxDef extends BoxArea {   // x; y; w; h; terminals
  parts: PlacedPart[];              // 箱の中だけ(端子の点は縁でよい)。id は盤面に足すとき box-<id>
  wires?: Wire[];
  choices: { label: string; correct?: true }[];  // 2〜6 個、correct はちょうど 1 つ
  measureBudget: number;            // コストの星: 答えるまでの「出力」の回数がこれ以下
}

export type StageProbe =
  | { kind: 'voltage'; marker: string; label: string }      // V(marker) − V(GND)
  | { kind: 'current'; fixedPartId: string; label: string }; // 固定の電流計
```

- **自由な面**(T50): `limits` を省いた面。電池は 0 個(電源は固定部品で支給する)、ほかの `placeable` な種類は無制限。`types.ts` の `isFreeStage(stage)`、`typeLimitOf(stage, type)`(その種類の上限。`limits` がある面は書いていない種類 0、自由な面は電池・置けない種類 0・ほか `Infinity`)。**上限は `stage.limits[type]` を直接読まず `typeLimitOf` を使う**。`validateStage` は `limits` がなければ自由な面として読む。
- **実験室の設定(T91)**: `lab.ts` の `LabSettings`・`LAB_DURATIONS`・`LAB_SIZES`・`DEFAULT_LAB_SETTINGS`・`labDtOf(durationS)`・`labSourceHzMax(board)`・`labDtFor(durationS, board)`・`defaultExtraHz(hz)`・`withExtraAmplitude`・`withExtraHz`(T133。信号源のシートの「足す波」)・`labCoarseNote(durationS, board)`・`LAB_MAX_STEPS`(T124。実験室の計算の刻み = `max(durationS / 100000, min(durationS / 10000, 1 / (40 · hzMax)))`。`labStageFor` の `dtS` は今のまま `labDtOf`(検証・自作の問題用)で、`evaluateBoard` だけが `stage.lab` のとき `labDtFor(durationS, 盤)` で解く。`labCoarseNote` は 1 周期の点が 10 未満なら注意の文、なければ null)・`labStageFor(settings)`(面を作る。`LAB_STAGE` = `labStageFor(DEFAULT_LAB_SETTINGS)`)・`labInitialBoard(settings?)`(電池・信号源は下端からの距離で置く)・`parseLabSettings(raw)`・`fitLabBoard(board, settings)`(盤に入らない部品・線を捨てる)。`dynamic.ts` の `setDynamicStage`・`clearDynamicStage`・`getDynamicStage`(`getStage` が先に見る)。`gotoStage` は実験室に入るとき `save.lab.settings ?? DEFAULT_LAB_SETTINGS` から面を登録する。
- **実験室**(T72): `stages/lab.ts` の `LAB_STAGE`(id `LAB_STAGE_ID` = 900、`lab: true`、盤 15×13・OUT1 (12,3)・OUT2 (12,8)・OUT3 (12,10)(プローブも 3 つ。`LAB_MAX_PROBES` = 3。T90)・観測 2 秒・`dtS` 2e-4・`limits` なしの自由な面・`fixedParts` は空(T89)。判定は使わず `reference` は空)。`getStage(900)` は返すが `allStages()` には入れない(面の数・星・全面クリアに数えない)。`LAB_DEFAULT_SOURCE`(正弦・5 V・1 Hz)、選べる値 `LAB_AMPLITUDES`・`LAB_HZS`、`labInitialBoard()`(保存がないときの初めの盤面 = 電池 9 V((0,8) rot 90)と信号源((3,10) rot 90)の 2 つをふつうの部品 `p1`・`p2` として置いたもの。`markerOff: ['OUT3']` も持つ = 初めの測定点は 2 つ)・`migrateLabBoard(board, source?)`(T72〜T88 の盤面の固定の電池 `b1`・信号源 `v1` から `fixed` を外し、`v1` の params を古い `lab.source` にする。`markerOff` がなければ(T89 より前の保存)`['OUT3']` を入れる。変わらなければ同じ参照)。`typeLimitOf`・`constraintsOf` は `stage.lab` のとき電池・信号源・置ける種類を `Infinity`(電流計など置けない種類は 0)にする(信号源は `CATALOG` では置けない種類のまま、`parseItemKey` は `acSource` を例外で読み、トレイは `trayTypes` が実験室だけ出す)。`setPartParams(board, id, params)`(`model.ts`。信号源・固定でない・違う値のとき新しい盤面)。`validateStage` は `lab` を省略か true だけ受け付ける。**電流計(T183)**: `board/catalog.ts` の `LAB_ONLY_TYPES = ['acSource', 'ammeter', 'speaker']`(T194 でスピーカーを足した。`LAB_LIMITS.speaker` = 2)(実験室のトレイだけに出る種類。`parseItemKey`・`placeCheck`・`trayTypeShown`・`labUnlockedTypes` が使う)。`LAB_LIMITS.ammeter` = 2(`placeableItemCount` は実験室でも種類の上限を見る)。`stages/labCurrent.ts`: `labAmmeterNames(board): { id; label }[]`(部品の並びの順に「電流1」「電流2」。消すと詰める)・`labCurrentProbes(board)`(`{ kind: 'current', fixedPartId: <電流計の id>, label }`。向きは端子 a → b が正)。`types.ts` の `measuredProbes(stage, board)` = `activeProbes`(電圧)+ 実験室は盤の電流計。`netlistContextOf`・`Evaluation.probes`/`probeLabels` はこの並び(**電圧 → 電流**。`LabGraphView.hidden` の電圧の番号は変わらない)。`activeProbes` は電圧だけのまま、`evaluateBoard` の `judge` にも電圧だけを渡す。見出し行・XY(`graphXy.ts`・`measureController` の `setCount`)・スペクトル・音・周波数特性(`sweepNetlist` は電圧だけに切る)は電圧の測定点だけ。CSV・測定は電流も(A)。盤の札は `layoutAnnotations(board, markers, bounds, names?)` の `names`(`render.ts` が実験室のとき `labAmmeterNames` を渡す)。`labels.ts` から候補の作り方を `labelCands.ts` に切り出した。
- `StageProbe` は T06 で `src/board/model.ts` に置き、`src/stages/types.ts` から再エクスポートする(board が stages に依存しないように)。
- **GND レール**(T29): `stageMarkers(stage, board?): Marker[]`(`types.ts`。ステージごとにメモ化。T87: board を渡すと `markerMoves` を当てた位置で返し、T90: `markerOff` の測定点を除く。「stage と `markerMoves`・`markerOff` の参照」の組でメモ化。どちらもなければ今のキャッシュ)が `stage.markers` にレールの各格子点 `{ label: 'GND', x, y: ground.y, rail: true }`(x = 0..cols−1)を足して返す。**markers を受け取る関数(`connectionPoints` `pointInfo` `junctionPoints` `floatingEnds` `testerPoints` `renderBoard` `layoutAnnotations` `placeCallout` `contentBounds` など)には `stage.markers` ではなくこれを渡す**。**盤面があるなら board も渡す**(T87。`evaluate.ts`・`diagnose.ts`・`ui/` の hover・selection・coach・coachController・flowModel・gesture・testerMode・overlay・potentialController・play。想定解の `target.ts`・`reference.ts`(想定解を見る)・置き場所のヒントは渡さず、面の定義の位置。`boardTime.ts` はスイッチの時刻だけ使うので渡さない)。`netlistContextOf(stage, board?): NetlistContext` も `types.ts`(board の扱いは同じ。T90: `markerOff` の測定点のプローブも除く)。`activeProbes(stage, board?): StageProbe[]`(`markerOff` を除いたプローブ)。`Evaluation.probeLabels: string[]`(`probes` と同じ並びの測定点の名前。issues があれば空。T90)。UI(`ui/placement.ts`): `markerAddCheck(board, stage, to)`(消えている番号の小さいラベルを `to` に出す。残りがなければ `MARKER_MAX`、置けない点は `markerMoveProblem` の理由)・`markerRemoveCheck(board, stage, label)`(最後の 1 つは `MARKER_LAST`)。`validateStage` は「`ground` が必須で盤の中」「markers に GND がない」「マーカーがレールの行にない」「固定部品の本体がレールの行にない」を検証する。
- **動かせる電源と OUT**(T87。`stages/fixtures.ts`、純粋): `movableFixedPartIds(stage): ReadonlySet<string>`(電池・信号源の固定部品のうち、面の定義の位置でどの端子も他の固定部品の端子・固定の配線の線分上の点・`stage.markers` と重ならないもの)、`movableMarkerLabels(stage)`(`stage.markers` のうち、点が固定部品の端子・固定の配線の線分上の点と重ならないもの)。どちらもステージごとにメモ化。39 面では、動かせない電源は id 17・18・22・31〜36、動かせない OUT は id 8・9・10・18・19・20・24・31・33〜37(`fixtures.movable.test.ts`)。`markerRulesOf(stage): MarkerRules`、`restoreFixtures(stage, board)`(セーブから戻した盤面を面の定義に合わせる。面の `fixedParts` にない固定部品は消し、定義にある固定部品はいつも定義の中身に置き換える(動かせるものだけ位置・向きを保存から残す)。動かせない OUT の `markerMoves` を消す。中身が同じなら同じ参照)。`isStaleBoard(stage, board): boolean`(面の `fixedParts` にない id、種類の違う固定部品が盤にある、または面の固定部品が盤に固定として無ければ true。`gotoStage` は実験室でない面でこれが true なら保存した盤を使わず初めの盤から始める、T201)。UI(`ui/placement.ts`): `moveCheck(board, stage, id, x, y, movable?)`・`rotateCheck(board, stage, id, movable?)`(movable に入った固定部品は `allowFixed` で試す。重なりの検査は同じ `placementConflict`)、`markerCheck(board, stage, label, to): EditResult`(`markerMoveProblem` → `moveMarker`)。
- 配置の目安(T29): OUT は x = 10 か 11(右端から 2〜3 列目。幅 15 の面 30 は 12 か 13。T54)、レールから 4 マス以上上。2 つの OUT は 3 マス以上離す。電池は x = 6 に縦置きで − をレールへ。
- **電池の支給**(T31): 電圧を指定する面 2〜7 は、電池を固定部品(id `b1`、(6,8) rot 90。面 2〜5 は 9 V、面 6・7 は 5 V)にする。`limits.battery` と `allowedValues.battery` は持たず、`reference` に電池は入れない。面 1 だけは手持ちの電池から選ぶ。
- **段階ヒント**(T36): `hints` は 1〜3 個の空でない文字列。`validateStage` は配列でない・空の配列・空文字・4 個以上を拒否する(旧形式の `hint` も拒否)。面 1 だけ 2 個、ほかは 3 個。
- 支給(`debut`)の品物: 面 3 `resistor:1800` ×2 / 面 33 `diode` ×1(練習の面。面 8 の 1 個と合わせて 2 個) / 面 5 `switch` / 面 6 `capacitor:0.00001`・`capacitor:0.0001`・`capacitor:0.001` 各 1 / 面 7 `spdt` / 面 8 `diode` / 面 11 `pot:10000` / 面 14 `varcap:0.0001` / 面 16 `inductor:10`・`resistor:100` / 面 21 `led` / 面 22 `zener:5.1` / 面 23 `npn` / 面 26 `opamp`。`validateStage` はキーを `parseItemKey` で検証する。
- JSON は `src/stages/data/stageNN.json`。`index.ts` で import し、`validate.ts` で検証してから返す。
- 目標波形は `target.ts` が**実行時に**想定解をシミュレートして作り、ステージごとにメモ化する(手計算の値は使わない)。想定解がバンドルに含まれるのは MVP では許容する。
- 公開関数(T07 で実装済み):
  - `index.ts`: `allStages(): StageDef[]`(検証済み・id 昇順。初回呼び出しで検証)、`getStage(id)`(なければ `Error`)。
  - `validate.ts`: `validateStage(raw: unknown): StageDef`。不正なら `ステージ定義が不正です: <場所> <理由>` の `Error`。判定の `fromS`(waveform は省略可)は 0 以上 durationS 未満(T49)。oscillation の面は `getTarget` で想定解を解き、判定区間に 2 周期以上(hz × (durationS − fromS) ≥ 2)発振していなければ拒否する。
  - `target.ts`: `getTarget(stage): Target`(`WeakMap` でメモ化)。想定解 + 固定部品をシミュレートし、プローブごとに 200 点へ間引く。`getReferenceWave(stage): { times, values } | null` は想定解のプローブ 0 の間引かない生の波形(音の面の「🔊 目標」用。階段で割れるのを避ける)。ripple の面は `fromS` 以降の全ステップの平均を `average` に入れる。oscillation の面は `measureOscillation` の値を `oscillation` に入れる(発振していなければ Error)。
  - `worlds.ts`(T55、T73): `WORLDS: readonly WorldDef[]`(`{ id; title; stages: readonly number[]; opensAfter?: number }`。`opensAfter`(T103)はそのワールドの最初の面を開く面の id。`stages` はそのワールドの面の id を並び順に。1 直流と時間 `[1,31,2,32,3,4,5,38,6,7,39,8,9,33,10]`(15 面)・2 波の形を変える 11〜15・3 コイル `[16,17,34,18,19,20]`・4 半導体 `[21,22,23,35,24,36,25]`・5 オペアンプ `[26,27,28,29,37,30]`・6 調べる `[40,44,41,45,42,46,43,47]`(`opensAfter: 10`)・7 増幅 `[50〜58]`(`opensAfter: 25`)・8 論理 `[60〜71]`(`opensAfter: 23`)・9 電源アダプタ `[72〜79]`(`opensAfter: 25`。T190〜T192。トランス・整流・平滑・ツェナー・シリーズレギュレータ・AC アダプタのボス)。10 オーディオアンプ `[80,81,82,83,84,85]`(`opensAfter: 56`。T195・T197・T198。`data/stage80〜85.json`、テストは `stages/ampStages.test.ts`。盤 15×11・15×13・15×13、判定 waveform・0.01 s・`sound: true`。面 80 は固定の `acSource` 2 個(500 Hz・1000 Hz)と `speaker` `sp1`(12,6)で、使わない信号源の + はどこにもつながない(想定解は配線 2 本)。面 81 は非反転増幅 21 倍、面 82(T198)は面 81 の入口側(`op1`・`rf1`・`rg1`、帰りはオペアンプの出力から)と ±9 V の電池 `b1`・`b2`・`sp1`(12,8)を固定し、面 56 と同じダイオード付きプッシュプル(NPN・PNP・ダイオード 2・抵抗 2.2 kΩ 2)を組む(テストは `stages/ampStages4.test.ts`)。面 83 は同じ固定でダイオードなし・帰りをスピーカーから(負帰還)。面 84 は面 83 の想定解を固定してマイク ±0.1 V の + 入力を空け、可変抵抗 `pot` 1 個の分圧(つまみ 0.3)で ±0.63 V にする。面 85 のボス(T199。「雑音の乗ったマイク」)は 15×13・観測 0.02 s・`limits` なしで、線 A `v1`(声 ±0.05 V・500 Hz + `extra` のハム ±0.5 V・50 Hz)・線 B `v2`(ハムだけ)・電池 2 個・スピーカー `sp1`(12,7)と配線 1 本だけ固定し、差動増幅(オペアンプ・抵抗 4・NPN・PNP、OUT ±1.0 V)を一から組む。テストは面 84 が `stages/ampStages3.test.ts`、面 85 が `stages/ampStages5.test.ts`)。全 82 面・10 ワールド(15・5・6・7・6・8・9・12・8・6)。T73〜T198)。面の id はセーブのキーで不変、**並び順と表示の番号はここから決める**。純粋関数(末尾の引数 `worlds = WORLDS` でテスト用に並びを差し替えられる): `stageOrder()`(全ワールドをつないだ id の列)、`orderIndex(id)`(0 から、なければ −1)、`displayNo(id)`(1 から。表示の「面 N」。なければ 0)、`nextStageId(id)`(最後・なければ null)、`worldOf(id)`、`groupByWorld(stages)`(ワールドの順・ワールド内は並び順に `{ world; stages }`。面のないワールドは出さない)。`StageDef.practice?: true` は練習の面で、一覧のカードと play のヘッダーに `ui/practiceTag.ts` の `.practice-tag`「練習」を出す。goal・hints に「面 N」と書くと `validateStage` が拒否する(題名で言い換える)。
  - `cost.ts`: `boardCost(board)`。固定部品を除く部品の `PRICES` の合計(`PRICES` にない種類は 0)。T104: `board.repaired` の固定部品は値段を足す。`getTarget` の `referenceCost` と「想定解を見る」は `withStageFixtures(stage, stage.reference)` で数える(固定部品は今までどおり 0)。
  - `blackBox.ts`(T106、純粋): `isBlackBoxStage(stage)`・`measuresOnly(stage)`(実験室か answer の面 = 測るだけ。graph・measure の見出し・手がかりが実験室と同じ扱いにする)・`blackBoxParts(box)` / `blackBoxWires(box)`(id を box-<id>、fixed: true にしたもの。メモ化)・`withoutBlackBox(board)`・`isCorrectChoice(box, index)`・`answerStars(tries, measures, budget)`(`{ clear: true, precision: tries === 1, cost: measures ≤ budget }`。tries は正解を含めて答えた回数)・`checkBlackBox(stage, fail)`(`validateStage` が使う: answer と blackBox はどちらも、またはどちらもなし・w,h ≥ 2・盤の中で GND レールの行にかからない・端子 2 つ以上・縁の点で重複なし・部品(端子と本体)と配線が箱の長方形の中・id の重複・choices 2〜6 個で correct ちょうど 1 つ・measureBudget ≥ 1 の整数・固定部品/固定の配線/マーカーが箱の中にない)。`constraintsOf` は `blackBox` を渡すので、想定解(実験の回路)も箱の中に置けない。**`withStageFixtures(stage, board)` は箱の部品・配線も足す**(評価・目標・流れ・電位・想定解を見る)。プレイヤーの盤面(履歴)は `withPlayerFixtures(stage, board)`(固定部品と固定の配線だけ。`state.ts` の `gotoStage`・`loadReference`)。
  - `custom.ts`(T108、純粋): `customStageFromLab(input: CustomStageInput): { stage } | { error }`。input は `{ settings: LabSettings; board(実験室の盤面); removed: string[](プレイヤーが置く部品の id); mode: 'blank' | 'fill'; title; goal; tolerance(`CUSTOM_TOLERANCES` = 0.05・0.1); fromS?; sameTypeUnlimited; hints(0〜3。trim して空は捨て、0 個なら `CUSTOM_DEFAULT_HINT`) }`。面は id 0・`custom: true`・`durationS`/`dtS`/`board`/`ground`/`allowedValues`(コンデンサは 1 nF〜)は `labStageFor(settings)` と同じ・測定点は `markerOff` を除き `markerMoves` の位置・`fixedParts` = 残す部品(`f1`〜、fixed)・`limits` = 外した種類ごとの数(`sameTypeUnlimited` なら `CUSTOM_SAME_TYPE_LIMIT` = 99)・judge `{ type: 'waveform', tolerance, fromS? }`・`circuitName` = 題(goal が空なら既定の文)。`fill` は配線すべてを `fixedWires`(`fw1`〜)、外した部品の位置と向きを `slots`、`reference` は外した部品(`p1`〜)だけ。`blank` は `reference` = 外した部品 + 配線すべて(`w1`〜)。error: 題が空・外す部品が 0 個・外す部品が電池・信号源だけ(他の部品と一緒なら可)・誤差が候補にない・ヒント 4 個以上・`validateStage` の失敗・`checkCustomStage` の理由。`checkCustomStage(stage): string | null`(ファイル・URL から読むときも使う): 想定解の issues・ショート・`sim.warnings`・焼け・自分の判定に不合格、何も置かない盤(固定だけ)で合格(「部品を置かなくても目標と同じになります」)を拒否。`customStageId(index)` = `CUSTOM_STAGE_ID_BASE`(1000)+ index。信号源の置き場所の印(`slots` の acSource)は custom の面だけ許す(`validateFixtures.ts`)。
  - `fault.ts`(T104、純粋): `isFaultStage(stage)`・`isRepairable(part)`(固定・2 端子・電池と信号源以外)・`repairableIds(stage)`(故障の面の交換できる固定部品の id。メモ化)・`isRepaired(board, id)`・`repairPart(board, id)`(`repaired` に足す。交換できない・交換済みなら同じ盤面)・`checkFault(stage, fail)`(`validateStage` が使う: 部品がない・2 端子でない・電池/信号源・value の抜け・候補にない値・元と同じ値・value 以外の value・故障のない面の `reference.repaired`・交換できない部品の `reference.repaired` を拒否)。故障の面では `movableFixedPartIds`・`movableMarkerLabels` は空(電源も OUT も動かせない)。`getTarget` は `netlistContextOf(stage, { repaired: 想定解の repaired })` で直した回路を解く。
  - `types.ts`: `StageDef`、`constraintsOf(stage): BoardConstraints`(`validateBoard` に渡す形へ組み替える。`StageDef` は `board.cols/rows` を持つので直接は渡せない。自由な面は全種類の上限の記録を入れる)、`isFreeStage(stage)`・`typeLimitOf(stage, type)`(T50)、`isTimingLocked(stage)`(T70。`switchEvents` があるか。`constraintsOf` は `durationS` も渡す)。`validateStage` は `reference` の timing の形を調べ、時刻が決まっている面の `reference` が timing を持てば拒否する。
- 盤面の評価は 1 つの関数にまとめ、UI もテストもこれを使う:

```ts
// src/stages/evaluate.ts
export interface Evaluation {
  issues: string[];          // 検証エラー(範囲外・上限超え・許されない値など)。空でなければ sim/judge は null
  sim: SimResult | null;
  judge: JudgeResult | null;
  probes: Probe[];
  pointNodes: Record<string, NodeId> | null; // 格子点 "x,y" → 節点(5.4。テスター用)。issues があれば null
  playerCost: number;
}
export function evaluateBoard(stage: StageDef, board: BoardState): Evaluation; // board は固定部品込み
```

`evaluateBoard` と `getTarget` は `simulate(netlist, { duration: stage.durationS, dt: stage.dtS })` で解く。`validateStage` は `dtS` が `ALLOWED_DT_S`(`types.ts`)にない値ならエラーにする(`lab`・`custom` の面は 1e-6 以上かつ `round(durationS / dtS)` ≤ 20000 を確かめる。T91・T108)。`evaluateBoard` は内部で `withFixedParts` を通すので、固定部品が欠けた盤面でも評価できる(すでにあれば何もしない)。`playerCost` は `issues` があっても計算して返す。

- 外れたときの手がかり(T24。`src/stages/diagnose.ts`、純粋):

```ts
export interface Diagnosis { messages: string[]; close: boolean }  // messages は最大 2 件
export function diagnose(stage: StageDef, target: Target, evaluation: Evaluation, board?: BoardState): Diagnosis;
```

  `issues` あり・判定なし・合格・ショートは `{ messages: [], close: false }`。waveform はプローブごとに ①変化しない(出力の振り幅 < 目標の 10%)②平均が高い/低い(|差| > `bandHalfWidth`)③変化が速い/遅い(基準の高さを横切る時刻の差 > 観測時間の 5%。届かなければ「目標の高さまで届いていません」)を、①②③の順に集めて先頭 2 件。プローブが 2 本ならラベルを付ける。waveform の fromS があれば判定区間の点だけで考える(速い/遅いのしきい値は判定区間の長さの 5%)。ripple は ①平均が高い/低い ②リップルが上限の n 倍。oscillation(T49)は ①「発振していません」②「周波数が 12% 高い/低い」(相対誤差 > tolerance)③「振れ幅が 0.8 V 大きい/小さい」(相対誤差 > tolerance)。プローブが 2 本なら先頭に「OUT1: 」。close は 誤差 ≤ 2 × tolerance(ripple はリップル ≤ 2 × rippleMaxV も)。書式は `ui/format.ts` の `formatQuantity`。

  T69: `board`(測定した盤面。固定部品は内部で足す)を渡すと、`openTerminals` が 1 つ以上あるとき messages の先頭に「つながっていない端子が N か所あります(黄色の輪)」を入れ、ほかの手がかりは 1 件だけ残す(close は変えない)。`measureHints` は `measurement.board` を渡す。
