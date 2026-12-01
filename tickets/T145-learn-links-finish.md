# T145: パズルから単元へのつなぎと仕上げ

## 目的
パズルで手が止まったときに、関係する単元へすぐ行けるようにします。面の一覧のワールドの見出しと、遊ぶ画面のヒントのシートに、単元へのボタンを付けます。最後に、設計書・README・architecture.md に「学ぶ」を書き足して、フェーズ 3.16 を締めます。

## 読むもの
- `docs/architecture.md` の 8.15(T142〜T144)、10「第 9 回: 学ぶ」
- `src/learn/chapters.ts`(`lessonsForStage`・`chaptersForWorld`・`lessonNo`)
- `src/ui/screens/stageSelect.ts`(`worldSection`)、`src/ui/screens/hintSheet.ts` と、それを開くところ(`grep -rn hintBody src/ui`)
- `src/ui/screens/learn.ts`(T142。一覧の章の `section`)
- `docs/spec.md` のロードマップと UI/UX の節、`README.md`(機能の説明)

## 作るもの

### ワールドの見出し(`stageSelect.ts`)
- `chaptersForWorld(world.id)` があれば、見出しの星の左に小さなボタン「学ぶ」(`.stage-world-learn`、`aria-label`「第 1 章 電気の基本 を学ぶ」)。押すと `gotoLearn(store)` で一覧を開き、その章の `section` が見える位置までスクロールする(`gotoLearn` に章の id を渡せるようにするか、一覧の描画のあとに `scrollIntoView`)。
- ワールド 1 と 6 に出て、ほかのワールドには出ない(第 1 章だけなので)。

### ヒントのシート
- `lessonsForStage(stage.id)` があれば、ヒントの本文の下に「この面に効く単元」と、単元ごとのボタン「1-3 オームの法則」(修了していれば ✓)を出す。押すと盤面を保存(今の `saveBoardNow` の流れ)してから `gotoLearn(store, id)`。
- 単元の面(T144)のヒントには出さない。

### 仕上げ
- `docs/spec.md`: 「学ぶ」の節を足す(目的・単元の形(5 種類のカード)・第 1 章の 8 単元と対応する面・ごほうび 5 コイン・縛らないこと)。ロードマップに「3.16 学ぶ(T141〜T145)」の行。
- `README.md`: 機能の説明に「学ぶ」を 1〜2 行。
- `docs/architecture.md`: 8.15 にこのチケットのつなぎを書き足す。10「第 9 回: 学ぶ」の T145 を「実装済み」にし、次回以降に回したもの(第 2 章以降の中身、単元の途中の保存、図の上の電位の色)を 1 行で書く。

## テスト
- `stageSelect.test.ts` か新しいテストで、ワールド 1・6 の見出しにだけ「学ぶ」のボタンがある。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅)
- [ ] 面の一覧のワールド 1 と 6 の見出しに「学ぶ」があり、押すと第 1 章が見える位置で学ぶの一覧が開く
- [ ] 面 4(id 32「電流を流す」)のヒントのシートに「1-2 電流」「1-3 オームの法則」が出て、押すと単元が開く。面に戻ると盤面が残っている
- [ ] 関係する単元がない面(例: 面 21 = id 16「電流はゆっくり」)のヒントには何も足されない
- [ ] 全 68 面と e2e の数字が変わらない
- [ ] `npm run check` が成功する

## 対象外
- 第 2 章より後の中身(次回以降。単元の面の id は 800〜899 を章ごとに使う予定)

## 実装メモ
- 見出しの「学ぶ」は `learnButton`(stageSelect.ts)、ヒントの単元は `screens/hintLessons.ts`。章への移動は一覧の `#learn-chapter-N` に `scrollIntoView`(第 1 章だけなので見た目の差は小さい)。
- テストは DOM のない環境なので `chaptersForWorld` でワールド 1・6 だけを確かめた。画面は PC 幅・スマホ幅で確認(面 4 で盤に抵抗を置く→ヒント→1-3→戻る→面 4 に抵抗が残る、面 21 のヒントは変化なし)。
