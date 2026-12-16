# T335: 学ぶの単元と章の番号を id で書く

## 目的
章の JSON の本文にある「13-7」「第 2 章」を単元の id の参照(`[[c13-lpf]]`・`[[章:c2-time]]`)に直し、読み込むときに番号へ置き換える。次のチケットで章を 1 つ挟んでも、本文を直さずに済むようにする。**画面に出る文は 1 文字も変わらない。**

## 読むもの
- `docs/spec/3.69-learn-theorems.md` の「1. 単元と章の番号を id で書く」だけ
- `src/learn/chapters.ts` の `allChapters`(`grep -n 'let cache'`)、`src/learn/validate.ts` の `fail`
- 章の JSON は開かない(下のスクリプトで直す)

## 作るもの

### 新しい `src/learn/refs.ts`(純粋)
- `refTable(chapters: readonly { id: number; lessons: { id: string }[] }[]): Map<string, string>` — 単元の id → `'13-7'`、`章:` + 単元の id → `'第 13 章'`。
- `expandRefs<T>(v: T, table: ReadonlyMap<string, string>, path?: string): T` — 文字列・配列・オブジェクトをたどり、文字列の中の `/\[\[([^\[\]]*)\]\]/g` を表の文に置き換えた写しを返す(元は変えない。数・真偽・null はそのまま)。表にないときは `fail(path, 'の参照 [[…]] の単元がありません')`。

### `chapters.ts`
`allChapters()` で、18 章の生の JSON の配列から `refTable` を作り、`parseChapter(expandRefs<unknown>(c, table), seen)` に通す。`parseChapter` の形は変えない。

### データの置き換え(第 1〜18 章。一度だけ)
先に、いまの `JSON.stringify(allChapters())` を一時ファイルに残す。そのあと次のスクリプトをリポジトリの根で 1 回実行する(スクリプトはコミットしない)。294 か所が直る。

```python
import json, re
ch = [json.load(open(f'src/learn/data/chapter{n}.json')) for n in range(1, 19)]
no = {f"{c['id']}-{i+1}": l['id'] for c in ch for i, l in enumerate(c['lessons'])}
first = {c['id']: c['lessons'][0]['id'] for c in ch}
R = re.compile(r'(?<![\w.\-−/])(\d{1,2}-\d{1,2})(?![\w\-/])|第 (\d{1,2}) 章', re.A)
total = 0
for n in range(1, 19):
    f = f'src/learn/data/chapter{n}.json'
    t, k = R.subn(lambda m: f'[[{no[m[1]]}]]' if m[1] else f'[[章:{first[int(m[2])]}]]', open(f).read())
    total += k
    json.loads(t)
    open(f, 'w').write(t)
print(total)  # 294
```

単元の面(`lessonNNN.json`)と挿し絵(`illust/*.svg`)は直さない。

## テスト(新しい `src/learn/refs.test.ts`)
- 小さな表で: `'前の [[a]] と [[章:a]]'` が `'前の 1-1 と 第 1 章'` になる。入れ子の配列・オブジェクトの中も直り、数はそのまま、元の値は変わらない。1 つの文に同じ参照が 2 回あっても両方直る。
- 表にない id は「単元がありません」の Error。
- 生の章の JSON(`import.meta.glob('./data/chapter*.json', { query: '?raw', … })`。手本は `illust.ts`)18 個に、`/(?<![\w.\-−/])\d{1,2}-\d{1,2}(?![\w\-/])|第 \d{1,2} 章/` が 1 つも残っていない(これからの章も番号を直に書かないための見張り)。
- `JSON.stringify(allChapters())` に `/\[\[(章:)?[a-z]/` が残っていない(`[[` だけで調べると、図の `points` の数の配列に当たる)。

## 受け入れ基準
- 置き換えの前に残した `JSON.stringify(allChapters())` と、置き換えのあとのものが完全に同じ(一時的な確認。結果を実装メモに書く)
- `npm run check` が通る(今あるテストの期待値は変えない)
- プレビューの確認は要らない(文が同じことを上で確かめるため)
- `docs/architecture.md` 10 節「学ぶ」に 1 行足す: 章の JSON で単元・章の番号を書くときは `[[単元の id]]`・`[[章:単元の id]]`。単元の面と挿し絵では使えないので、そこに応用編の番号を書かない。`docs/arch/ui-learn.md` の「状態・画面」に `refs.ts` の 1 行を足す

## 対象外
章をずらすこと、新しい章・1-9 の取り込み(中身を書いたあとのチケット)。単元の id を変えること(修了の記録が消える)。テスト・コメント・文書の中の番号。

## 実装メモ

- `learn/refs.ts`(`refTable`・`expandRefs`)を足し、`allChapters` が検証の前に置き換える。章の JSON は 17 ファイル・272 行(294 か所。直す番号がない章が 1 つ)。
- 置き換えの前後で `JSON.stringify(allChapters())` は完全に一致(一時テストで確認し、テストは消した)。
- 中身を書く人へ: 章の JSON の番号は `[[単元の id]]`・`[[章:章の最初の単元の id]]`。直に書くと `refs.test.ts` が落ちる。
