# T141: 「学ぶ」のデータと判定(純粋)

## 目的
「学ぶ」(パズルの章ごとの短い単元)の土台を作ります。単元の中身(`src/learn/data/chapter1.json`)と、単元の中で使う小さな面(`src/learn/data/lesson801.json`〜`lesson809.json`)は Opus が書いて置いてあります。このチケットでは、それを読んで検証し、答え合わせ・「動かす」カードの数値・修了の記録を純粋な関数として作ります。画面は作りません(T142〜T144)。

## 読むもの
- `docs/architecture.md` の 6 章(`StageDef`・`validateStage`)、7.1(`SaveData`・`parseSave`)、10「第 9 回: 学ぶ」(**型はここに書いてある**)
- `src/learn/data/chapter1.json`、`src/learn/data/lesson801.json`(ほかの 8 つも同じ形)
- `src/stages/types.ts`(`StageDef`・`isInventoryFree`)、`src/stages/validate.ts`・`validateParse.ts`(`lab`・`custom` の旗の読み方をまねる)、`src/stages/index.ts`
- `src/stages/evaluate.ts`(`evaluateBoard`)、`src/sim/probe.ts`(`readProbe`)、`src/board/model.ts`(`withFixedParts`)
- `src/game/progress.ts`(`SaveData`)、`src/game/save.ts`(`parseSave`)

## 作るもの

### 面の旗 `lesson`
- `StageDef` に `lesson?: true` を足す(「単元の中の面。id は 800〜899。手持ちを使わない」)。
- `validateStage`: `lesson` は省略か `true` だけ。`true` なら id が 800〜899 で、`lab`・`custom` と同時には付けない。それ以外の面の id が 800〜899 なら拒否する。
- `isInventoryFree(stage)` は `stage.lesson === true` でも true にする(引数の `Pick` に `'lesson'` を足し、型エラーの出る呼び出し側の `StageLike` にも足す)。
- 単元の面は `allStages()` に入れない(`src/stages/index.ts` は触らない)。

### `src/learn/stages.ts`
- `LESSON_STAGE_ID_MIN = 800`・`LESSON_STAGE_ID_MAX = 899`・`isLessonStageId(id)`。
- `lessonStages(): StageDef[]`: `data/lesson801.json`〜`lesson809.json` を import し、`validateStage` を通して id 昇順で返す(初回にだけ検証してメモ化)。
- `getLessonStage(id): StageDef`(なければ Error)。

### `src/learn/types.ts`・`src/learn/chapters.ts`
- 型は architecture.md 10「第 9 回: 学ぶ」のとおり(`ChapterDef`・`LessonDef`・`LessonCard`・`LessonFigure`・`TweakOption`)。
- `parseChapter(raw: unknown): ChapterDef`。不正なら `単元の定義が不正です: <場所> <理由>` の Error。検証すること:
  - 章: `id` は正の整数、`title`・`lead` は空でない文字列、`worlds` は 1 以上の整数の配列、`lessons` は 1 つ以上。
  - 単元: `id` は空でなく、全章を通して重ならない。`title`・`lead` は空でない。`cards` は 1 つ以上。`summary` は 1〜4 個の空でない文字列。`stages` は `allStages()` にある面の id の配列(空でもよい)。
  - `text`: `body` は 1 つ以上の空でない文字列。
  - `choice`: `question` は空でない。`options` は 2〜4 個、`label`・`why` は空でない、`correct: true` はちょうど 1 つ。
  - `number`: `question`・`unit`・`hint`・`explain` は空でない。`answer` は有限の数。`tolerance` は省略か 0 より大きく 0.5 以下。
  - `tweak`: `stage` は単元の面、`part` はその面の `fixedParts` か `reference.parts` にある部品の id。`options` は 2〜6 個。各選択肢は `label` が空でなく、`value`(数)か `remove: true` のどちらか一方だけ。`value` は、その面の `allowedValues` のその種類に入っていること。
  - `build`: `stage` は単元の面、`prompt` は空でない。
  - `figure`(`text`・`choice`・`number` が持てる): `stage` は単元の面、`show` は `'fixed'` か `'reference'`。
- `allChapters(): ChapterDef[]`: `data/chapter1.json` を `parseChapter` に通した配列(初回だけ検証してメモ化)。
- `getLesson(id): LessonDef`(なければ Error)、`chapterOf(id): ChapterDef`、`lessonNo(id): string`(章の番号-章の中の順。例 `'1-3'`)、`nextLessonId(id): string | null`(全章を通した次。最後は null)。
- `lessonsForStage(stageId): LessonDef[]`(その面を `stages` に持つ単元。並び順)、`chaptersForWorld(worldId): ChapterDef[]`。

### `src/learn/check.ts`
- `parseNumberInput(text: string): number | null`: 全角の数字・全角のピリオド `．` を半角に、全角のマイナス `－` とマイナス記号 `−` を `-` に直し(長音 `ー` は直さない)、カンマ(`,` `，`)と空白(全角も)を消す。空や数でなければ null。
- `isNumberCorrect(card, value): boolean`: `|value − answer| ≤ (tolerance ?? 0.02) × |answer|`。`answer` が 0 なら `|value| ≤ 1e-9`。

### `src/learn/tweak.ts`
- `tweakBoard(stage, card, index): BoardState`: `withFixedParts(stage.fixedParts, stage.reference)` の `card.part` の部品に、`options[index]` の `value` を入れる(`remove` なら部品を外す。つながっていた配線は残す)。
- `tweakReadings(stage, card, board): TweakResult`(`{ readings: { label: string; text: string }[]; heat: 'ok' | 'hot' | 'burned' }`):
  - `evaluateBoard(stage, board)` の各プローブについて、`readProbe` の最後の値を出す。ラベルは `probeLabels`。
  - 文字の形: 電流は mA にして `toPrecision(3)` と「 mA」(1000 mA 以上は A で同じ形)、絶対値が 1 µA 未満なら `'0 mA'`。電圧は `toPrecision(3)` と「 V」、絶対値が 1 mV 未満なら `'0 V'`。
  - `heat`: `burned` に `card.part` があれば `'burned'`、`hot` にあれば `'hot'`、なければ `'ok'`。
  - `issues` があれば Error(単元の面のデータの誤り)。

### `src/learn/progress.ts` とセーブ
- `SaveData` に `learned?: string[]`(修了した単元の id。修了した順)を足す。`parseSave` は文字列の配列なら重なりを除いて読み、空なら入れない。形が違えば、その項目だけ捨てる(セーブ全体は読む)。version は 4 のまま。
- `LESSON_REWARD = 5`、`isLearned(save, id)`、`applyLearned(save, id): { save; coinsEarned }`(初めてなら `learned` の末尾に足し、コインを 5 足す。2 回目からは同じ `save` と 0)、`learnedCount(save, chapter): number`。

### 記録
- architecture.md の 2 章(ディレクトリ)に `src/learn`、6 章に `StageDef.lesson`、7.1 に `SaveData.learned` を書き足す。10「第 9 回: 学ぶ」の T141 を「実装済み」にする。

## テスト(数値は Opus の試作の実測)
- `allChapters()` が通る(章 1 つ・単元 8 つ)。`lessonStages()` が 9 つ。`lessonNo('c1-ohm') === '1-3'`、`nextLessonId('c1-tester') === null`、`lessonsForStage(32)` は `c1-current`・`c1-ohm`、`chaptersForWorld(6)` は第 1 章。
- 各 `build` カードの面で、想定解(`withFixedParts(fixedParts, reference)`)が `judge.passed`。
- `tweakReadings` の文字(左から probes の順)と `heat`:

  | 単元・面 | 選択肢 | 文字 | heat |
  | --- | --- | --- | --- |
  | c1-ohm・803 | 1 kΩ / 1.5 kΩ / 2 kΩ / 3 kΩ | `9.00 mA` / `6.00 mA` / `4.50 mA` / `3.00 mA` | ok |
  | c1-series・805 | 1 kΩ | `4.50 mA`・`4.50 V` | ok |
  | 〃 | 2 kΩ | `3.00 mA`・`6.00 V` | ok |
  | 〃 | 3 kΩ | `2.25 mA`・`6.75 V` | ok |
  | 〃 | 8.2 kΩ | `0.978 mA`・`8.02 V` | ok |
  | c1-power・808 | 1 kΩ / 470 Ω / 220 Ω | `9.00 mA` / `19.1 mA` / `40.9 mA` | ok |
  | 〃 | 100 Ω | `89.9 mA` | hot |
  | 〃 | 47 Ω | `191 mA` | burned |
  | c1-tester・809 | ふつう | `3.00 mA`・`6.00 V`・`3.00 V` | ok |
  | 〃 | 切れている | `0 mA`・`9.00 V`・`0 V` | ok |

- 間違いの盤が通らない: 801 で電池 1 個(OUT 1.5 V)、802 で線なし(0 mA)、804 で 3 kΩ(3.00 mA)、806 で 1 kΩ(4.50 V)、807 で抵抗 1 本(9.00 mA)。
- `parseNumberInput`: `'20'`→20、`'２０'`→20、`'0.9'`・`'０．９'`→0.9、`'1,000'`→1000、`' 3 '`→3、`'−2'`→−2、`''`・`'abc'`→null。
- `isNumberCorrect`: 答え 900 に 900・910 は正、930 は誤。`tolerance: 0.1` なら 980 も正。
- `parseChapter` が拒否する: 正解が 2 つ・0 個の choice、ない面の build、`allowedValues` にない値の tweak、ない部品の tweak、`value` と `remove` の両方、単元の id の重なり、`allStages()` にない `stages`。
- `applyLearned` は 1 回目 +5 コイン・2 回目 0。`parseSave` で `learned` が往復し、`learned: 3` のような形違いでもセーブは読める。
- 単元の面の id が 800〜899 の外、または `lab` と同時なら `validateStage` が拒否する。

## 受け入れ基準
- [ ] 上のテストがすべて通る
- [ ] 全 68 面と e2e の数字が変わらない
- [ ] `npm run check` が成功する

## 対象外
- 画面(T142〜T144)、パズルの画面からのつなぎ(T145)
- 第 2 章より後の中身(次回以降)

## 実装メモ
- 仕様どおり。数値(動かす 5 組・間違いの盤 5 つ・想定解の合格)は Opus の実測と一致した。
- `tweakBoard` は `withFixedParts` に `stage.fixedWires` も渡す(固定の配線を含めるため)。`parseChapter(raw, seen?)` は第 2 引数で単元 id の重なり検査の集合を共有できる(`allChapters` が使う)。
- `tweakReadings` の電流は 1 µA 未満を `'0 mA'`、1 A 以上を A 表記。`currentText`・`voltageText` も export。
- `isInventoryFree` の `Pick` を広げたので `swapModel.ts`・`placement.ts` の `StageLike` に `'lesson'` を足した。
