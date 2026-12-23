# アーキテクチャ 6 節 ステージ定義: 公開関数・箱・自作・故障・評価・手がかり

`docs/architecture.md` から分けた節。節の番号はそのまま(チケットの「8.5」などはこの番号)。いま守る決まりは architecture.md の 10 節。 6 節の前半(型・面の決まり・GND・固定部品・実験室)は `stages.md`。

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
- `worlds.ts`: `WORLDS: readonly WorldDef[]`(`{ id; title; stages: readonly number[]; opensAfter?: number }`)。`stages` はそのワールドの面の id を並び順に。`opensAfter` はそのワールドの最初の面を開く面の id。いまは全 146 面(id 1〜47・50〜58・60〜149)・15 ワールド(直流と時間・波の形を変える・コイル・半導体・オペアンプ・調べる・増幅・論理・電源アダプタ・オーディオアンプ・AM ラジオ・シンセサイザー 1・シンセサイザー 2・エフェクター・DC-DC コンバータ)。id 122〜133 はフェーズ 3.70 で足した 12 面で、ワールド 1・2・4・5・8 の途中に入る(並びは `docs/spec/3.70-more-stages.md`)。id 134〜145 はフェーズ 3.72 で足した 12 面で、ワールド 3・4・5・7・8・9・10・12・14・15 の途中に入る(並びは `docs/spec/3.72-more-stages-2.md`)。id 146〜148 はフェーズ 3.75 で足した基本の 3 面で、ワールド 2・5 の途中に入る(並びは `docs/spec/3.75-basics-and-ics.md`。id 149 は基本ゲート(AND・OR・NOT)の初登場の面で、ワールド 8 の途中に入る。id 149・68・131・70・71 の解説は T381 まで `src/learn/explain.test.ts` の `EXPLAIN_PENDING` に置く)。**面の id はセーブのキーで不変。並び順と表示の番号はここから決める。**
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
