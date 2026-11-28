# T103: ワールドの分かれ道

## 目的
新しいワールド(6「調べる」・7「増幅」・8「論理」)を、全部の面を順に解かなくても入れるようにする。ワールドごとに「この面をクリアしたら開く」を決められる仕組みを作る。

## 読むもの
- `docs/architecture.md` の 6(並び)・7・7.1(解放)・8.11・10「第 4 回の改善」の「面の並び」・10「第 6 回の拡張」の「ワールドの分かれ道」
- `src/stages/worlds.ts`・`src/stages/worlds.test.ts`、`src/game/progress.ts`(`canPlay`・`unlockSources`・`isDebutStage`)、`src/ui/screens/stageSelect.ts`(鍵の文)、`src/ui/screens/result.ts`(次の面)、`src/e2e/playthrough.test.ts`

## 作るもの
- `WorldDef.opensAfter?: number`(面の id)。
- `canPlay`: その面がワールドの最初で、ワールドに `opensAfter` があれば「`opensAfter` をクリア済み」で遊べる(並びの 1 つ前は見ない)。ワールドの 2 面目からは今の規則だが、「2 つ前」を数えるのは同じワールドの中だけ(`opensAfter` のあるワールドの 2 面目は、1 つ前 = 最初の面のクリアだけで開く)。`opensAfter` のないワールドは今までどおり(ワールドをまたいで数える)。全開放は今までどおり。
- `unlockSources` も同じ規則にする(鍵の文「面 N をクリアすると開く」が正しく出る)。
- `nextStageId`(結果シートの「次へ」)は並びのまま(ワールド 5 の最後の次はワールド 6 の最初)。ただし次の面が遊べなければ「次へ」を出さない(今の扱いを確かめる)。
- 一覧: `opensAfter` のあるワールドの見出しに「面 N(表示の番号)をクリアで開く」を小さく添える(まだ開いていないときだけ)。
- このチケットではワールドを足さない(面のチケット T105・T111・T114 が `WORLDS` に足す)。テストは引数のワールドの一覧で確かめる。
- architecture.md の 6・7.1 を書き換え、10 の T103 を「実装済み」にする。

## テスト
- 試しのワールド `[{1, [1,2,3]}, {2, [4,5], opensAfter: 2}]`: 面 4 は面 2 のクリアで遊べ、面 3 のクリアでは遊べない。面 5 は面 4 のクリアで遊べ、面 3 のクリアでは遊べない。面 3 は今の規則(面 2 か、面 1 で面 2 が初登場でない)。
- `unlockSources(4)` = [2]、`unlockSources(5)` = [4]。
- 既存の `worlds.test.ts`・e2e が変わらない。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] `npm run check` が成功する

## 対象外
- 新しいワールドと面(T105 以降)

## 実装メモ
- `progress.ts` の `unlockChain`(canPlay・unlockSources 共通)に分かれ道を入れた。`nextPlayableId` を足し、play の onNext は次が遊べなければ「一覧へ」にする(結果シートの次の予告も消す)。
- 一覧の見出しの添え書きは `.stage-world-opens`(stageSelect.ts、layout.css)。ワールドがまだないのでブラウザでは確かめていない(テストは progressBranch.test.ts)。
- play.ts は 400 行のまま(isLast の 2 行を 1 行にして相殺)。後続は play.ts に足すなら先に分けること。
