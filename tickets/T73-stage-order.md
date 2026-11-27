# T73: 面の並びと表示の番号(id と分ける)

## 目的
このあと、段差の大きい面の前に練習の面(T75・T76)を、スイッチのタイミングの面(T77)を差し込む。今は面の id がそのまま次の 4 つを兼ねていて、間に面を入れられない。
- 並び順
- 表示の番号(「面 6」)
- 解放の規則(面 n−1・n−2)
- 「次の面へ」の行き先(`stage.id + 1`)

**id はセーブのキーとして変えずに残し、並び順と表示の番号を別のデータにする**。id を振り直すとセーブの移し替えが要るが、こうすれば要らない。

## 読むもの
- `docs/architecture.md` の 6(`worlds.ts`)・7・7.1(`canPlay` `unlockSources`)・8.6(結果シートの `isLast`)・8.11(面の一覧・`lockText`)
- `src/stages/worlds.ts`、`src/stages/index.ts`、`src/stages/types.ts`、`src/stages/validate.ts`、`src/game/progress.ts`、`src/game/economy.ts`(`PART_DEBUT_STAGE`)、`src/ui/screens/stageSelect.ts`、`src/ui/screens/play.ts`、`src/ui/screens/result.ts`、`src/ui/screens/shop.ts`、`src/e2e/playthrough.test.ts`、`src/stages/data/*.json` の `goal`・`hints`

## 作るもの
- **並び**(`worlds.ts`)
  - `WorldDef` を `{ id; title; stages: readonly number[] }` にする(`firstStage`・`lastStage` をやめる。`stages` はそのワールドの面の id を並び順に)。今の 5 つのワールドの中身は今と同じ並び(1〜10・11〜15・16〜20・21〜25・26〜30)。
  - 関数(純粋):
    - `stageOrder(): number[]`(全ワールドを順につないだ id の列)
    - `orderIndex(id)`(0 から)
    - `displayNo(id)`(1 から。表示の番号)
    - `nextStageId(id): number | null`
    - `worldOf(id)`
    - `groupByWorld(stages)`
  - テスト: `allStages()` のすべての id が `stageOrder()` にちょうど 1 回ずつ出る。逆に `stageOrder()` に、ない id がない。
- **解放**(`progress.ts`): `canPlay`・`unlockSources` を並び順で決める。規則の中身は同じ。
  - 並びの最初の面は遊べる。
  - 1 つ前の面をクリア済みなら遊べる。
  - 2 つ前をクリア済みで、1 つ前が初登場の面(`PART_DEBUT_STAGE`)でなければ遊べる。
  - `unlockSources` は id を返す。
- **表示の番号に替える所**
  - 一覧のカードの番号と `lockText`(「面 N をクリアすると解放」)。
  - play のヘッダー「面 N 題名」。
  - ショップの「薄い値は面 N では使えません」と「面 N をクリアすると解放」(`PART_DEBUT_STAGE` の id を `displayNo` で)。
  - 結果シートの「次の面へ」(`nextStageId`)と `isLast`(`nextStageId === null`)、T62 の「次は: 面 N」。
  - そのほか `stage.id` を番号として見せている所(grep で探す)。
- **練習の面の印**: `StageDef.practice?: true`。一覧のカードの番号の横と play のヘッダーに小さな「練習」の札(`.practice-tag`)。今の面には付けない(T75 から使う)。
- **面の番号を書いた文**: `goal` と `hints` の中の「面 N」(面 5・7・9・13・15・20・24・30 にある)を、題名で言い換える(例:「面 2 の分圧の回路に」→「『電圧を分ける』の分圧の回路に」)。
  - `validateStage` で、goal と hints に `/面 ?[0-9]/` があれば拒否する(並びが変わっても文が古くならないように)。
- **e2e**(`playthrough.test.ts`): 通しの順を `stageOrder()` にする。「先に遊べる解放」の確かめも並び順にする。
- `stage.id` の数値の大小で順番を決めている所が残っていないか grep で確かめ、実装メモに書く(`Math.max(...id)` など)。
- architecture.md の 6・7・7.1・8.6・8.11 を書き換える。

## 受け入れ基準
- [ ] 並びを変えていないので、見た目と遊び方が今と同じ(一覧・ヘッダー・解放・次の面へ)
- [ ] テスト用に並びを入れ替えた `WorldDef[]` を渡すと、`canPlay`・`displayNo`・`nextStageId` がその並びに従う(関数がワールドの一覧を引数で受け取れるようにするか、テスト用の差し替えを用意する)
- [ ] goal・hints に「面 N」が残っていない
- [ ] e2e が通る
- [ ] `npm run check` が成功する

## 対象外
- 新しい面を足すこと(T75〜T77)

## 実装メモ
- `worlds.ts` の関数は末尾の引数 `worlds = WORLDS` で並びを差し替えられる(`canPlay`・`unlockSources` も)。`PART_DEBUT_STAGE`・`LAB_UNLOCK_STAGE`・`debutsGranted`・セーブの面キーは id のまま。表示するときだけ `displayNo`。`NextPreview` に `no` を足した。
- 「練習」の札は `src/ui/practiceTag.ts`(CSS `.practice-tag` は screens.css)。見た目の実機確認は practice の面がまだないので未実施(T75 で確認)。
- goal・hints の「面 N」は 8 面ぶん題名の『』で言い換え。`validateStage` が `/面 ?[0-9]/` を拒否する。
- 数値の大小で順番を決める所の grep: `allStages()` を `.sort((a,b)=>a.id-b.id)` する `stages/index.ts` だけ残る(表示順は `groupByWorld` が並びで決めるので影響なし)。`Math.max(...id)` は play・partCards から除いた。dev のログとエラー文の `面 ${stage.id}` は内部用なので id のまま。
- e2e の通しは `stageOrder()` 順。`saves` は「並びで n 面目までクリア後」の添字。確認: 面 1〜9 クリア済みのセーブで一覧(面 1〜10 等の範囲・実験室の「面 10」・鍵の文)と play ヘッダーが今と同じ。
