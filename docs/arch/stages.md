# アーキテクチャ 6 節 ステージ定義(src/stages)

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。

## 6. ステージ定義(src/stages)

```ts
export interface StageDef {
  id: number;                       // 1..
  title: string;
  goal: string;                     // プレイヤーに見せる目標文(全文。遊ぶ画面の「詳細」のシートに出す)。「面 N」と書くと validateStage が拒否する(題名で言い換える)
  brief?: string;                   // 遊ぶ画面の上に常に出す短い目標。BRIEF_MAX(40)字まで・「面 N」は不可。目標だけを書き、作り方の説明は goal に残す。省くと goal を出す
  durationS: number;
  dtS?: number;                     // 時間刻み [s]。1e-3・5e-4・2e-4・1e-4・4e-5・2e-5・1e-5・1e-6・2e-7 のどれか(ALLOWED_DT_S)。省くと 1e-3。ステップ数 durationS/dtS ≤ 30000(MAX_STAGE_STEPS)。lab・custom は 1e-6 以上かつ ≤ 20000
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[];                // OUT・OUT1・OUT2 など。GND は書かない
  ground: { y: number };            // この行のすべての格子点が GND(GND レール)。全面 y = rows − 1
  fixedParts: PlacedPart[];         // fixed: true
  fixedWires?: Wire[];              // 固定の配線(T74)。fixed: true・id は fw1, fw2, …。reference.wires には入れない
  partNames?: Record<string, string>; // 固定部品の名札(T276)。固定部品の id → 名前。ボードの札が「名前: 値」になる(目標・ヒントが X・Y などで言う信号源用)。validateStage は固定部品にない id・空の名前を拒否する。実験室の電流計の名前(`names`)が先。札の組み立ては `layoutAnnotations(..., names, tags)` の tags → `labelCands` の `tag`(2 行に分けた版は 1 行目の頭に付く)
  slots?: SlotDef[];                // 置き場所の印(T74)。{ type: PartType; x; y; rot }
  probes: StageProbe[];
  limits?: Partial<Record<PartType, number>>;          // 書いていない種類は 0 個。省くと自由な面
  allowedValues?: Partial<Record<'battery' | 'resistor' | 'capacitor', number[]>>;
  kit?: Partial<Record<PartType | PartFamily, KitEntry>>;           // 部品セット(種類 → { count: 置ける数(正の整数), values?: 使える値 })。値のある種類は values が必須(空でない・重複なし)、値のない種類は書けない。まとまり(transistor・gate)は { count: まとまり全体の数, types: 使える仲間の種類(空でない・重複なし・そのまとまりの仲間だけ。PART_FAMILIES の順に直す) } で values は書けず、仲間の種類(npn など)を直接のキーにはできない(T267)。あれば部品セットの面。limits・allowedValues・lab・custom・lesson と同時に書けない
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };  // あれば「時刻が決まっている面」(部品の timing は使わない)。なければ時刻を決められる面(`isTimingLocked(stage)`)
  debut?: Record<ItemKey, number>;                     // 初登場で無料支給する品物と個数(例 { "resistor:1800": 2 })。キーは parseItemKey で検証
  lab?: true;                       // 実験室(id 900 だけ。目標・判定・報酬なし。allStages() に入らない)
  soundScaleV?: number;             // 音の面だけ(sound が必要)。この電圧を最大の音量(0.8)にする。正の有限の数。省くと 2.5 V(AMP_FULL_SCALE_V)
  inputSource?: string;             // 音の面だけ(sound が必要)。固定の acSource の id。あれば「🔊 入力」とグラフの「入力」の線が出る(エフェクターの面 id 105〜111 は "f1")。入力の波は stages/inputWave.ts の inputWave(stage)(sourceEmf を 0〜durationS・dtS 刻みで計算)・inputPeakV
  sound?: true;                     // 音の面(省くか true だけ)。観測時間(fromS があれば fromS〜終わり)は信号源の周期の整数倍にする(音のつなぎ目が切れない)
  lesson?: true;                    // 単元の中の面(T141。id は 800〜899 だけ。手持ちを使わず allStages に入らない。lab・custom とは同時に付けられない。getLessonStage は src/learn/stages.ts)
  custom?: true;                    // 自作の問題(T108。id はファイル・保存では 0、遊ぶときは customStageId(i) = 1000 + i。lab とは同時に付けられない)
  coach?: true;                     // はじめの案内を出す面(面 1 だけ)
  practice?: true;                  // 練習の面。一覧のカードと play のヘッダーに `ui/practiceTag.ts` の「練習」を出す
  hints: string[];                  // 段階ヒント 1〜3 個(方針 → 並べ方 → 値の目安)。空の配列・空文字・4 個以上は拒否
  circuitName: string;              // クリア後に明かす回路の名前
  reference: BoardState;            // 想定解(固定部品は含めない)。故障の面は { parts: [], wires: [], repaired: [故障の id] }
  fault?: FaultDef;                 // 故障の面(T104)。{ partId(固定の 2 端子の部品。電池・信号源以外); mode: 'open' | 'short' | 'value'; value?; maxRepairs(新品に交換できる回数。1 以上の整数で必須。想定解の交換の数以上) }
  blackBox?: BlackBoxDef;           // ブラックボックスの面(T106)。judge は { type: 'answer' }
}

// stages/blackBox.ts
export interface BlackBoxDef extends BoxArea {   // x; y; w; h; terminals
  parts: PlacedPart[];              // 箱の中だけ。id は盤面に足すとき box-<id>
  wires?: Wire[];
  choices: { label: string; correct?: true }[];  // 2〜6 個、correct はちょうど 1 つ
  measureBudget: number;            // コストの星: 答えるまでの「出力」の回数がこれ以下
}

export type StageProbe =   // src/board/model.ts に置き、stages/types.ts から再エクスポート(board が stages に依存しないように)
  | { kind: 'voltage'; marker: string; label: string }      // V(marker) − V(GND)
  | { kind: 'current'; fixedPartId: string; label: string }; // 固定の電流計
```

### 面の決まり

- **自由な面**(T50): `limits` を省いた面。電池は 0 個(電源は固定部品で支給)、ほかの置ける種類は無制限。`isFreeStage(stage)`・`typeLimitOf(stage, type)`(`types.ts`)。**上限は `stage.limits[type]` を直接読まず `typeLimitOf` を使う**。
- **部品セットの面**(T258): `kit` がある面(`isKitStage(stage)`。`isFreeStage` は false)。置ける部品は部品セットだけで、在庫と ★ は見ない。`typeLimitOf` = その種類の `count`(なければ 0)。`constraintsOf` の `limits` は種類ごとの `count`、`allowedValues` は種類ごとの `values` で、盤の検査は今の `validateBoard` の上限・使える値の検査のまま。`validateStage` は `reference` の固定でない部品が種類の `count` を超えるか値が `values` になければ拒否する(`想定解が部品セットに収まりません: <種類または品物>`)。まとまり(T267): `kitTypeTotal`・`kitPlaced`・`kitRemaining`・`kitMisfits` は「数える単位」(ふつうの種類は種類、まとまりの仲間はまとまり)で数える。`kitTypeTotal(kit, 仲間)` はまとまりの `count`(`types` にない仲間は 0)、`kitPlaced` は同じまとまりの部品の合計、`kitMisfits` が数を超えたまとまりに返すのはまとまりの名前(`transistor`)。`kitLimits` は使える仲間それぞれにまとまりの `count`、`kitFamilyLimits(kit)` はまとまりごとの数(`constraintsOf` の `familyLimits`)。`kitLines` はまとまりを 1 行(`トランジスタ × 2(NPN・PNP)`。仲間が 1 種類でも同じ形)。UI: 交換(`swapChoice`)は `types` にあれば上限で止めない、トレイのボタンの右肩(`groupCountText`)と `typeLimitReached` はまとまりの数を 1 回だけ使う、貼り付け(`pasteProblem`)・`fitBoardToKit` はまとまりを単位に数える。`stages/kit.ts`(純粋): `KitEntry`・`kitTypeTotal`・`kitTypeValues`・`kitTypeKeys`(値の小さい順)・`kitHasItem(kit, type, value)`・`kitPlaced(board, type)`・`kitRemaining(kit, board, key)`・`kitMisfits`・`kitLines(stage)`(種類ごとに 1 行。`抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)`、値のない種類は `ダイオード × 5`)・`kitSpacingProblem(kit)`(`values` を見る。抵抗・コンデンサ・インダクタの同じ種類の値の比が 2 未満の組の文。なければ null。`allStages.test.ts` が部品セットの面すべてで確かめる)。テスト用の面は `stages/kitFixture.ts` の `kitStage54`、`withoutKit(stage, extra?)`(部品セットを外した自由な面)、`legacyLimitStage(stage)`(面 1〜39・86〜112 のうち部品セットの前に上限があった面を、その前の `limits`・`allowedValues` の面にしたもの。UI・在庫の仕組みのテスト用)。ワールドに並ぶ面は故障の面(id 40〜43)を除きすべて部品セットの面で、`limits`・`allowedValues`・`slots` を持たない(`kitAll.test.ts` が守る)。部品セットの面のうち id 1〜39・44〜47・50〜58 は `slots` を持たない(練習の面 34〜37・id 56 は答えの一部の固定部品を想定解へ移した。故障の面 id 40〜43 は部品セットの面でない)(`kitSwap.test.ts` が「想定解の値のある固定でない部品を `values` の別の値に 1 つ替えると合格しない」を箱の面を除く全部品セットの面で確かめる。例外は id 10 の p6・id 23 の 3 通り・id 54 の p7・id 57 の p3 の 2 通り・id 90 の 6 通り・id 91 の p6・id 111 の 3 通り。ラジオの面は許容 0.25 と広く、響きの面は櫛を重ねるため)。
- **電池の支給**: 電圧を指定する面 2〜7 は、電池を固定部品(id `b1`、(6,8) rot 90)にする。`limits.battery`・`allowedValues.battery` は持たず、`reference` に電池は入れない。面 1 だけ手持ちの電池から選ぶ。
- **配置の目安**: OUT は右端から 2〜3 列目、レールから 4 マス以上上。2 つの OUT は 3 マス以上離す。
- データは `src/stages/data/stageNN.json`。`index.ts` で import し、`validate.ts` で検証してから返す。
- 目標波形は `target.ts` が**実行時に**想定解をシミュレートして作り、ステージごとにメモ化する(手計算の値は使わない)。

### GND レールと測定点

- `stageMarkers(stage, board?): Marker[]`(`types.ts`)が `stage.markers` にレールの各格子点 `{ label: 'GND', x, y: ground.y, rail: true }` を足して返す。board を渡すと `markerMoves` の位置で返し、`markerOff` の測定点を除く(「stage と `markerMoves`・`markerOff` の参照」の組でメモ化)。
- **markers を受け取る関数(`connectionPoints`・`pointInfo`・`renderBoard`・`layoutAnnotations` など)には `stage.markers` ではなくこれを渡す。盤面があるなら board も渡す**(`evaluate.ts`・`diagnose.ts`・`ui/` の操作系)。想定解の `target.ts`・`reference.ts`・置き場所のヒントは渡さず面の定義の位置。
- `netlistContextOf(stage, board?): NetlistContext`(`types.ts`。board の扱いは同じ)。`activeProbes(stage, board?)` は `markerOff` を除いたプローブ(電圧だけ)。`Evaluation.probeLabels` は `probes` と同じ並びの名前(issues があれば空)。
- UI(`ui/placement.ts`): `markerAddCheck(board, stage, to)`(消えている番号の小さいラベルを `to` に出す。残りがなければ `MARKER_MAX`)・`markerRemoveCheck(board, stage, label)`(最後の 1 つは `MARKER_LAST`)。
- `validateStage` は「`ground` が必須で盤の中」「markers に GND がない」「マーカー・固定部品の本体がレールの行にない」を検証する。

### 動かせる電源と OUT(`stages/fixtures.ts`、純粋)

- `movableFixedPartIds(stage)`(電池・信号源の固定部品のうち、どの端子も他の固定部品の端子・固定の配線の線分上の点・`stage.markers` と重ならないもの)、`movableMarkerLabels(stage)`(固定部品の端子・固定の配線の線分上の点と重ならない `stage.markers`)。ステージごとにメモ化。
- `markerRulesOf(stage): MarkerRules`。`restoreFixtures(stage, board)`(セーブから戻した盤面を面の定義に合わせる。面の `fixedParts` にない固定部品は消し、あるものは定義の中身に置き換える(動かせるものだけ位置・向きを保存から残す)。動かせない OUT の `markerMoves` を消す。中身が同じなら同じ参照)。
- `isStaleBoard(stage, board)`: 面の `fixedParts` にない id・種類の違う固定部品が盤にある、または面の固定部品が盤に固定として無ければ true。`gotoStage` は実験室でない面でこれが true なら保存した盤を使わず初めの盤から始める。
- UI(`ui/placement.ts`): `moveCheck(board, stage, id, x, y, movable?)`・`rotateCheck(board, stage, id, movable?)`(movable の固定部品は `allowFixed` で試す)、`markerCheck(board, stage, label, to): EditResult`(`markerMoveProblem` → `moveMarker`)。
- 故障の面では `movableFixedPartIds`・`movableMarkerLabels` は空。

### 実験室(`stages/lab.ts`)

- `LAB_STAGE`(`LAB_STAGE_ID` = 900、`lab: true`、`limits` なしの自由な面、`fixedParts` は空、`reference` は空)。`getStage(900)` は返すが `allStages()` には入れない。測定点は最大 `LAB_MAX_PROBES` = 3(OUT1〜3)。
- 設定: `LabSettings`(`durationS`・`cols`・`rows`・省ける `noise`・省ける `dtS`・省ける `mode: 'audio'`(音響モード)・省ける `soundScaleV`(音量の基準 V。音響だけ。省くと自動))・`LAB_DURATIONS`・`LAB_SIZES`・`DEFAULT_LAB_SETTINGS`(2 s・15×13)・`parseLabSettings(raw)`(観測時間は正の有限の数なら一覧にない値も可。`dtS` は `LAB_MIN_DT` = 2e-7 以上でステップ数が `LAB_MAX_STEPS` 以下)・`labStageFor(settings)`(`dtS` があれば面の `dtS` にそれを入れ `labDtFixed: true`、`mode: 'audio'` なら `labAudio: true`)(`LAB_STAGE` = `labStageFor(DEFAULT_LAB_SETTINGS)`)・`labInitialBoard(settings?)`(電池 9 V と信号源を `p1`・`p2` として置く。`markerOff: ['OUT3']`)・`fitLabBoard(board, settings)`・`migrateLabBoard(board, source?)`(古い保存の固定の電池・信号源から `fixed` を外す)。
- 回路例(`stages/labExample.ts`): `stageExampleFile(stage): LabFile` は面の想定解(+ 固定部品・固定の配線・箱の中身 = id `bx…`)を `fixed` なしの部品・配線に写す。名前は `面 ${displayNo} ${circuitName}`、盤は `labSizeFor(stage)`(面が入る一番小さな `LAB_SIZES`)で全体を縦に (実験室の rows − 面の rows) ずらす、設定は `durationS`・`dtS ?? 1e-3`(音の面は `mode: 'audio'`・`soundScaleV ?? LAB_DEFAULT_SOUND_SCALE_V`)、`switchEvents` は `switchTimings` で各スイッチの `timing` に、測定点は `exampleMarkerLabels(stage)`(面の probes の電圧の測定点を順に OUT1〜3)の位置へ `markerMoves`、使わない測定点は `markerOff`(電流だけの面は OUT1 を残す)。`LAB_INDUCTOR_VALUES` = 候補 + 88 µH(AM ラジオの固定のコイル)を実験室の `allowedValues.inductor` に持つ。`withCurrentValue(values, v)` は一覧に今の値がなければ足した一覧。
- 刻み: `labDtOf(durationS)`(検証・自作の問題用の `dtS`)。`evaluateBoard` だけが `stage.lab` のとき `labStageDt(stage, board)` で解く(`labDtFixed` の面は `stage.dtS`、`labAudio` の面は `labAudioDt(durationS, board)` = `max(durationS / LAB_MAX_STEPS, min(LAB_AUDIO_DT_S, labDtFor))`、ほかは `labDtFor(durationS, board)` = `labSourceHzMax(board)` から決める)。`labCoarseNote(durationS, board, fixedDtS?)`(呼び出しは `labStageDt` の刻みを渡す)は 1 周期の点が 10 未満なら注意の文、なければ null。`LAB_MAX_STEPS`。音響モードの定数: `LAB_AUDIO_DT_S` = 4e-5・`LAB_AUDIO_MAX_S` = 4(`parseLabSettings` は音響で超える観測時間を受けない)・`LAB_AUDIO_DURATIONS`・`LAB_SOUND_SCALES`・`LAB_DEFAULT_SOUND_SCALE_V` = 2.5。`StageDef.labAudio?: true`(実験室の面だけ)。
- 信号源: `LAB_DEFAULT_SOURCE`(正弦・5 V・1 Hz)・`LAB_AMPLITUDES`・`LAB_HZS`・`defaultExtraHz(hz)`・`withExtraAmplitude`・`withExtraHz`(「足す波」)。`setPartParams(board, id, params)`(`model.ts`。信号源・鍵盤・固定でない・違う値のとき新しい盤面)。`labSourceHzMax` は鍵盤の `hz` も見る(T283)。実験室の上限は鍵盤 1 個。
- `dynamic.ts` の `setDynamicStage`・`clearDynamicStage`・`getDynamicStage`(`getStage` が先に見る)。`gotoStage` は実験室に入るとき `save.lab.settings ?? DEFAULT_LAB_SETTINGS` から面を登録する。
- `typeLimitOf`・`constraintsOf` は `stage.lab` のとき電池・信号源・置ける種類を `Infinity`(置けない種類は 0)にする。信号源は `CATALOG` では置けない種類で、`parseItemKey` が `acSource` を例外で読み、トレイは実験室だけ出す。
- **実験室だけの部品**: `board/catalog.ts` の `LAB_ONLY_TYPES = ['acSource', 'ammeter', 'speaker', 'keyboard', 'tracer', 'pen']`(`parseItemKey`・`placeCheck`・`trayTypeShown`・`labUnlockedTypes` が使う)。`LAB_LIMITS.ammeter` = 2・`LAB_LIMITS.speaker` = 2・`LAB_LIMITS.keyboard` = `LAB_LIMITS.tracer` = `LAB_LIMITS.pen` = 1。`labUnlockedTypes` はペン(T297)をいつも出す(T300 でキットの持ち物とつなぐ)。`labUnlockedTypes` はトレーサーをいつも出す(T295 でキットの持ち物とつなぐ)。
- **電流計**(`stages/labCurrent.ts`): `labAmmeterNames(board): { id; label }[]`(部品の並びの順に「電流1」「電流2」。消すと詰める)・`labCurrentProbes(board)`(`{ kind: 'current', fixedPartId: <電流計の id>, label }`。向きは端子 a → b が正)。
  - `types.ts` の `measuredProbes(stage, board)` = `activeProbes`(電圧)+ 実験室は盤の電流計。`netlistContextOf`・`Evaluation.probes`/`probeLabels` はこの並び(**電圧 → 電流**)。`evaluateBoard` の `judge` には電圧だけを渡す。
  - 見出し行・スペクトル・音・周波数特性(`sweepNetlist`)は電圧の測定点だけ。XY は電圧 2 つ以上、または電圧 1 つ + 1 つ目の電流計(mA。T294)。CSV・測定は電流も(A)。盤の札は `layoutAnnotations(…, names?)` の `names`(実験室のとき `labAmmeterNames`)。

### 公開関数

- `index.ts`: `allStages(): StageDef[]`(検証済み・id 昇順)、`getStage(id)`(なければ `Error`)。
- `validate.ts`: `validateStage(raw: unknown): StageDef`。不正なら `ステージ定義が不正です: <場所> <理由>` の `Error`。
  - 判定の `fromS` は 0 以上 durationS 未満。oscillation の面は `getTarget` で想定解を解き、判定区間に 2 周期以上発振していなければ拒否する。
  - `dtS` が `ALLOWED_DT_S` にない値、パズルの面で `round(durationS / dtS)` が `MAX_STAGE_STEPS`(30000)を超えればエラー(lab・custom は 1e-6 以上かつ ≤ 20000)。
  - judge の type は waveform・envelope・ripple・oscillation・answer・logic。envelope は tolerance(数)と fromS(省略可)。
  - `reference` の timing の形を調べ、時刻が決まっている面の `reference` が timing を持てば拒否する。
- `target.ts`: `getTarget(stage): Target`(`WeakMap` でメモ化)。想定解 + 固定部品をシミュレートし、プローブごとに 200 点へ間引く。
  - ripple の面は `fromS` 以降の全ステップの平均を `average` に、oscillation の面は `measureOscillation` の値を `oscillation` に入れる(発振していなければ Error)。envelope の面は `envelopeBins(…, ENVELOPE_BINS)` を `envelope` に入れる(`samples` も今までどおり作る)。
  - `getReferenceWave(stage): { times, values } | null` は想定解のプローブ 0 の間引かない生の波形(音の面の「🔊 目標」用)。
  - 故障の面は `netlistContextOf(stage, { repaired: 想定解の repaired })` で直した回路を解く。
- `worlds.ts`: `WORLDS: readonly WorldDef[]`(`{ id; title; stages: readonly number[]; opensAfter?: number }`)。`stages` はそのワールドの面の id を並び順に。`opensAfter` はそのワールドの最初の面を開く面の id。いまは全 101 面・13 ワールド(直流と時間・波の形を変える・コイル・半導体・オペアンプ・調べる・増幅・論理・電源アダプタ・オーディオアンプ・AM ラジオ・シンセサイザー 1・シンセサイザー 2)。**面の id はセーブのキーで不変。並び順と表示の番号はここから決める。**
  - 純粋関数(末尾の引数 `worlds = WORLDS` でテスト用に並びを差し替えられる): `stageOrder()`・`orderIndex(id)`(0 から、なければ −1)・`displayNo(id)`(1 から。表示の「面 N」。なければ 0)・`nextStageId(id)`・`worldOf(id)`・`groupByWorld(stages)`(面のないワールドは出さない)。
  - 応用のワールドの面の盤・固定部品・想定解の細部は各 JSON とテストにある。ここには共通の形と、作るときに効く注意だけを書く。
  - AM ラジオ(面 86〜91。ワールド 11。面 56 のクリアで開く): 刻み 2e-7・観測 0.006 s・`fromS: 0.002`(86・87 は envelope、88 は waveform + `sound`)。アンテナ(信号源)の端子は GND の列に直接置く。コイル 88 µH は品物の候補(1 mH〜)にないので固定。アンテナの札は長く、左に 3 マス以上ないと盤の外に出る。テストは `stages/radioStages.test.ts`・`radioStages2.test.ts`(89・90)・`radioBoss.test.ts`(91)。一覧の小さな図は envelope の面だけ上下の包絡線の帯(`thumbBand`)。
  - シンセサイザー 1(面 92〜97。ワールド 12。面 30 のクリアで開く): 刻み 1e-5・`sound`。92・93 は oscillation(関数発生器を固定、OUT は固定の配線の上で動かせない)、94〜97 は waveform(`fromS: 0.012`・`precision: 0.08`)。テストは `stages/synthStages.test.ts`(92〜94)・`synthFilterStages.test.ts`(95〜97)。
  - シンセサイザー 2(面 98〜104。ワールド 13。面 30 のクリアで開く): 98 は刻み 1e-5・0.3 s・envelope・`sound` なし(PWM で乗算器を自作)。99〜104 は刻み 2e-5・envelope・`sound`(鍵盤 = 固定の電池 + スイッチ、`switchEvents`)。乗算器の初登場は 100、104 は乗算器 2 個(2 個目はショップ)。テストは `stages/synthMotionStages.test.ts`(98)・`synthEnvelopeStages.test.ts`(99〜101)・`synthPlayStages.test.ts`(102〜104)。
  - エフェクター 1(面 105〜108。ワールド 14。面 30 のクリアで開く): 刻み 4e-5・1.2 s・envelope(fromS なし)・`sound`。固定の信号源は `{ amplitude: 1, hz: 440, wave: 'pluck' }`。105 ブースター(許容 0.015・精度 0.004)は固定の信号源だけ、106 ファズ(0.03)・107 オーバードライブ(0.03)・108 トーン(0.015・精度 0.004)は固定の ×11 の非反転増幅つき(106 は 1 kΩ + ダイオード、108 はさらにファズを固定)。テストは `stages/effectorStages.test.ts`。
  - エフェクター 2(面 109〜111): 同じ刻み・1.2 s・固定の信号源 はじいた音。109 エコー(許容 0.03。遅延 300 ms を `debut` で 1 個)・110 くり返すエコー(0.012・精度 0.004。出力を遅延の入口へ戻す)は 15×13・17×13 で、固定は信号源だけ(遅延 1・抵抗 2 の上限)。111 ボス「響き」(0.02・`soundScaleV` 0.5・制限なし)は 27×19 で、固定の信号源・バッファ(U1)・全域通過 2 段(遅延 5 ms・2 ms、各 6 本の抵抗とオペアンプ)・混ぜる抵抗 33 kΩ・10 kΩ と、櫛をつなぐ縦線(点 IN = x = 10)。測定点は OUT1(混ぜた音。🔊)と OUT2(響きだけ)。想定解は櫛 4 本(20・30・40・50 ms)。テストは `stages/delayStages.test.ts`。
  - **面を作るときの注意**(ワールド 13 で分かったこと): ① 固定の信号源・電池は名前札(「±5 V・440 Hz」など)が重ならないよう 3 マス以上あける(盤は 17 列が目安)。② ショート判定(電池・信号源の電流が 1 刻みでも 1 A 超、`SHORT_AMPS`)は誤差と別に不合格にする。コンデンサが直列に電池へつながる形は突入電流で引っかかるので、想定解と「合格するもの」で `judge.short` を確かめる(面 101 は鍵盤の先に固定の 100 Ω)。③ 名前の印(マーカー)は OUT の位置の規則(stages.test)に合わないことがあり、X・Y などは目標の文で示す。④ 固定の電池・信号源は動かせる部品で、位置がブラウザの保存(`lastBoard`)に残るので、プレビューで JSON の変更を見るときは保存を消すか作り直す。
  - オーディオアンプ(面 80〜85)は `sound: true`・判定 waveform・観測 0.01 s 以上。テストは `stages/ampStages*.test.ts`。
  - キャリアのある面(T219〜。AM ラジオ)は dtS 1e-6 以下(AM ラジオは 2e-7・0.006 s)・判定 envelope(AM ラジオは fromS 0.002)。`stages/carrierTestStage.ts` の `carrierTestRaw()` はテスト用の仮の面(一覧に入れない。テストは `stages/carrierStage.test.ts`)。
- `cost.ts`: `boardCost(board)`。固定部品を除く部品の `PRICES` の合計(ない種類は 0)。`board.repaired` の固定部品は値段を足す。`getTarget` の `referenceCost` と「想定解を見る」は `withStageFixtures(stage, stage.reference)` で数える。
- `types.ts`: `StageDef`、`constraintsOf(stage): BoardConstraints`(`validateBoard` に渡す形。自由な面は全種類の上限を入れる。`blackBox` と `durationS` も渡す)、`isFreeStage`・`isKitStage`・`typeLimitOf`・`isTimingLocked`。

### ブラックボックス(`stages/blackBox.ts`、純粋)

- `isBlackBoxStage(stage)`・`measuresOnly(stage)`(実験室か answer の面 = 測るだけ。graph・measure の見出し・手がかりが実験室と同じ扱い)・`blackBoxParts(box)`/`blackBoxWires(box)`(id を box-<id>、fixed: true にしたもの。メモ化)・`withoutBlackBox(board)`・`isCorrectChoice(box, index)`・`answerStars(tries, measures, budget)`(`{ clear: true, precision: tries === 1, cost: measures ≤ budget }`)。
- `checkBlackBox(stage, fail)`(`validateStage` が使う): answer と blackBox は両方あるか両方ない・箱が盤の中で GND レールにかからない・部品と配線が箱の中・choices 2〜6 個で correct ちょうど 1 つ・measureBudget ≥ 1 の整数・固定部品/固定の配線/マーカーが箱の中にない、など。
- **`withStageFixtures(stage, board)` は箱の部品・配線も足す**(評価・目標・流れ・電位・想定解を見る)。プレイヤーの盤面(履歴)は `withPlayerFixtures(stage, board)`(固定部品と固定の配線だけ。`state.ts` の `gotoStage`・`loadReference`)。`constraintsOf` は `blackBox` を渡すので、想定解も箱の中に置けない。

### 自作の問題(`stages/custom.ts`、純粋)

- `customStageFromLab(input: CustomStageInput): { stage } | { error }`。input は `{ settings: LabSettings; board; removed: string[](プレイヤーが置く部品の id); mode: 'blank' | 'fill'; title; goal; tolerance(`CUSTOM_TOLERANCES` = 0.05・0.1); fromS?; sameTypeUnlimited; hints(0〜3。空は捨て、0 個なら `CUSTOM_DEFAULT_HINT`) }`。
  - 面は id 0・`custom: true`・`durationS`/`dtS`/`board`/`ground`/`allowedValues` は `labStageFor(settings)` と同じ。測定点は `markerOff` を除き `markerMoves` の位置。`fixedParts` = 残す部品(`f1`〜)、`limits` = 外した種類ごとの数(`sameTypeUnlimited` なら `CUSTOM_SAME_TYPE_LIMIT` = 99)、judge `{ type: 'waveform', tolerance, fromS? }`。
  - `fill`: 配線すべてを `fixedWires`、外した部品の位置・向きを `slots`、`reference` は外した部品だけ。`blank`: `reference` = 外した部品 + 配線すべて。
  - error: 題が空・外す部品が 0 個・外す部品が電池・信号源だけ・誤差が候補にない・ヒント 4 個以上・`validateStage` の失敗・`checkCustomStage` の理由。
- `checkCustomStage(stage): string | null`(ファイル・URL から読むときも使う): 想定解の issues・ショート・`sim.warnings`・焼け・自分の判定に不合格、何も置かない盤で合格、を拒否。
- `customStageId(index)` = `CUSTOM_STAGE_ID_BASE`(1000)+ index。信号源の置き場所の印(`slots` の acSource)は custom の面だけ許す(`validateFixtures.ts`)。

### 故障の面(`stages/fault.ts`、純粋)

- `isFaultStage(stage)`・`isRepairable(part)`(固定・2 端子・電池と信号源以外)・`repairableIds(stage)`(メモ化)・`isRepaired(board, id)`・`repairsUsedOf(board)`・`repairsLeft(stage, board)`(0 未満にしない)・`repairPart(stage, board, id)`(`repaired` に足して `repairsUsed` を 1 増やす。交換できない・交換済み・残り 0 なら同じ盤面)・`unrepairPart(board, id)`(`repaired` から外す。`repairsUsed` は変えない)・`resetRepairs(board)`(`repaired` と `repairsUsed` を外す)・`checkFault(stage, fail)`(`validateStage` が使う。部品がない・2 端子でない・電池/信号源・value の抜けや候補外・元と同じ値などを拒否)。

### 盤面の評価

```ts
// src/stages/evaluate.ts
export interface Evaluation {
  issues: string[];          // 検証エラー(範囲外・上限超え・許されない値など)。空でなければ sim/judge は null
  sim: SimResult | null;
  judge: JudgeResult | null;
  probes: Probe[];
  probeLabels: string[];
  pointNodes: Record<string, NodeId> | null; // 格子点 "x,y" → 節点(テスター用)。issues があれば null
  playerCost: number;        // issues があっても計算する
  burned: Burn[]; hot: Hot[];  // 焼けた・限度に近い部品(4 節。issues があれば空)
  ivCurves: IvCurve[] | null;  // カーブトレーサー(T292)の I-V の線。盤にトレーサーがあるときだけ `tracerCurves` の結果(なければ・issues があれば null)
  penPicture: readonly (readonly [number, number])[] | null;  // お絵かきペン(T297)の絵(格子点の列)。盤にペンがあるときだけその `points`(なければ・issues があれば null)
}
export function evaluateBoard(stage: StageDef, board: BoardState): Evaluation; // board は固定部品込み
```

`evaluateBoard` と `getTarget` は `simulate(netlist, { duration: stage.durationS, dt: stage.dtS })` で解く。`evaluateBoard` は内部で `withFixedParts` を通すので、固定部品が欠けた盤面でも評価できる。

### 外れたときの手がかり(`src/stages/diagnose.ts`、純粋)

```ts
export interface Diagnosis { messages: string[]; close: boolean }  // messages は最大 2 件
export function diagnose(stage: StageDef, target: Target, evaluation: Evaluation, board?: BoardState): Diagnosis;
```

- `issues` あり・判定なし・合格・ショートは `{ messages: [], close: false }`。プローブが 2 本なら先頭に「OUT1: 」を付ける。書式は `ui/format.ts` の `formatQuantity`。
- waveform はプローブごとに ①変化しない(出力の振り幅 < 目標の 10%)②平均が高い/低い(|差| > `bandHalfWidth`)③変化が速い/遅い(基準の高さを横切る時刻の差 > 観測時間の 5%。届かなければ「目標の高さまで届いていません」)を順に集めて先頭 2 件。`fromS` があれば判定区間の点だけで考える。
- ripple は ①平均が高い/低い ②リップルが上限の n 倍。oscillation は ①「発振していません」②周波数が高い/低い ③振れ幅が大きい/小さい(相対誤差 > tolerance)。logic・answer は judge の節。
- close は 誤差 ≤ 2 × tolerance(ripple はリップル ≤ 2 × rippleMaxV も)。
- `board` を渡すと、`openTerminals` が 1 つ以上あるとき messages の先頭に「つながっていない端子が N か所あります(黄色の輪)」を入れ、ほかの手がかりは 1 件だけ残す(close は変えない)。`measureHints` は `measurement.board` を渡す。
