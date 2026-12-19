# T339: 学ぶの本文のステージ番号を id で書く

## 目的
章の JSON に「ステージ 95」のように直接書いた番号が 76 か所あり、面を足すとずれる。T335 の単元の番号と同じように id で書き、読み込むときに番号にする。このチケットでは**表示を 1 文字も変えない**。

## 読むもの
- `docs/spec/3.70-more-stages.md` の「番号を id で書く」の節だけ
- `src/learn/refs.ts`・`src/learn/refs.test.ts`(短い)、`src/learn/chapters.ts` の 230〜240 行、`src/stages/worlds.ts` の `stageOrder`
- `docs/architecture.md` 10 節「学ぶ」の `[[単元の id]]` の行

## 作るもの
- `src/learn/refs.ts`: `refTable(chapters, stageIds: readonly number[] = [])`。`stageIds` の i 番目の id について、`面:<id>` → `ステージ <i+1>`、`番:<id>` → `<i+1>` を表に足す。`expandRefs` のエラーの文は「の行き先がありません」にする(単元だけではなくなるため。既存のテストの文も直す)
- `src/learn/chapters.ts`: `refTable(raw, stageOrder())`
- 章の JSON の書き換え。下のスクリプトを scratchpad に置いて 1 回だけ流す(リポジトリには入れない)。**`worlds.ts` の並びを変える前に流す**:

```js
// 章の JSON の「ステージ N」を [[面:id]]・[[番:id]] に書き換える。番号 → id は今の worlds.ts の並びで引く(並びを変える前に流す)
import fs from 'node:fs';
const root=process.argv[2];
const { WORLDS } = await import(`${root}/src/stages/worlds.ts`);
const order = WORLDS.flatMap((w) => w.stages);
const id = (n) => { const i = order[Number(n) - 1]; if (i === undefined) throw Error('番号 ' + n); return i; };
let total = 0;
for (const f of fs.readdirSync(`${root}/src/learn/data`).filter((x) => /^chapter\d+\.json$/.test(x))) {
  const p = `${root}/src/learn/data/${f}`, s = fs.readFileSync(p, 'utf8');
  const t = s.replace(/ステージ (\d+)((?:[〜・]\d+)*)/g, (_, a, rest) => { total++; return `[[面:${id(a)}]]` + rest.replace(/\d+/g, (n) => `[[番:${id(n)}]]`); });
  if (t !== s) fs.writeFileSync(p, t);
}
console.log('置き換え', total);
```

  `node conv.mjs /Users/konya/dev/circuit-puzzle` → 「置き換え 76」と出る(試作と同じ)
- テスト(`refs.test.ts`): ①`[[面:95]]`・`[[番:15]]` の置き換え ②章の JSON に `ステージ \d` を直に書いていない ③読み込んだ結果に `[[面:`・`[[番:` が残っていない
- 文書: `docs/architecture.md` 10 節「学ぶ」の参照の行と `docs/arch/ui-learn.md` の「番号の参照(T335)」に、`[[面:id]]`・`[[番:id]]` を足す

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] `allChapters()` を JSON にしたものが、直す前と後で 1 文字も違わない(一時テストで書き出して `cmp`。試作では同じだった。一時テストは消す)

## 対象外
- 文の言い換え、面の並びの変更(T340)、単元の面・挿し絵(番号は書かれていない)

## 実装メモ
- 章の JSON 76 か所を `[[面:id]]`・`[[番:id]]` に書き換えた(変換スクリプトは scratchpad で 1 回だけ流し、リポジトリには入れていない)。`allChapters()` の JSON 出力は前後で `cmp` 一致(一時テストは削除済み)。
- `refTable(chapters, stageIds = [])` に面の並びを足した。`chapters.ts` は `stageOrder()`(`stages/worlds`)を渡す。エラー文は「の行き先がありません」。
- 後続(T340)へ: 面の並びを変えると本文の「ステージ N」は自動で追従する。直に「ステージ N」と書くとテストが落ちる。
- 読み込んだ結果の残り確認は `[[(章:|面:|番:|[a-z])` で見る(`[[0` は図の points に当たるため数字は含めない)。
