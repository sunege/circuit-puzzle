# T336: 1-9「キルヒホッフの法則」を取り込む(単元の面 839)

## 目的
管理者のセッションが置いた 1-9 のデータ(`src/learn/data/new/c1-kirchhoff.json`・`lesson839.json`・挿し絵 `junction-rule`・`junction-currents`)を第 1 章の最後に足して登録し、テストで数値を固める。データの文・数値は変えない。

## 読むもの
- `docs/spec/3.69-learn-theorems.md` の「2. 1-9 キルヒホッフの法則」と「5. 中身で決めたこと」だけ
- `src/learn/stages.ts`(import と `RAW`)
- テストの手本: `src/learn/chapter12.test.ts` の 70〜83 行(想定解の確かめ方)

## 作るもの
1. 次のスクリプトをリポジトリの根で 1 回実行する(スクリプトはコミットしない)。`chapter1.json` の最後に単元を足し、`new/c1-kirchhoff.json` を消す。`chapter1.json` のほかの行は変わらない。

```python
import json, os
D = 'src/learn/data/'
new = open(D + 'new/c1-kirchhoff.json').read().rstrip('\n').replace('\n', '\n    ')
t = open(D + 'chapter1.json').read()
tail = '\n    }\n  ]\n}\n'
assert t.endswith(tail)
t = t[:-len(tail)] + '\n    },\n    ' + new + '\n  ]\n}\n'
assert [l['id'] for l in json.loads(t)['lessons']][-2:] == ['c1-tester', 'c1-kirchhoff']
open(D + 'chapter1.json', 'w').write(t)
os.remove(D + 'new/c1-kirchhoff.json')
```

2. `stages.ts`: `lesson839` を import して `RAW` に足す(704〜709・723・724 は T337 で足す)。
3. 既存のテストを今のデータに合わせる: `learn.test.ts` の第 1 章の単元 8 → 9・単元の面 142 → 143・`nextLessonId('c1-tester')` は `'c1-kirchhoff'`(`nextLessonId('c1-kirchhoff')` が `'c2-time'`)、`levelsParts.test.ts` の 25 枚 → 26 枚(題 2 か所と数)、`src/ui/screens/learnModel.test.ts` の `'3 / 8 修了'` → `'3 / 9 修了'`。
4. 新規 `src/learn/kirchhoff.test.ts`(下の「テスト」)。

## テスト(`kirchhoff.test.ts`)
数値は計画で測った実測。許す差は ±0.5%。値は `readProbe(ev.sim, p)` の最後の時刻(`sim/probe.ts`)、部品の差し替えは `figure.ts` の `editParts`。
- `lessonNo('c1-kirchhoff')` は `'1-9'`、カードは 9 枚、`stages` は空、`prereq` なし。
- 839 の想定解: issues・焼け・熱いなし、合格。OUT 6 V、全体 3 mA、道 A 2 mA、道 B 1 mA。
- `p2` を 3 kΩ: 5.4 V・3.6・1.8・1.8 mA。1.5 kΩ: 4.5 V・4.5・1.5・3 mA。
- どちらの場合も、全体 = 道 A + 道 B(差 1 µA 以内)。

## 受け入れ基準
- `npm run check` が通る
- プレビュー(`dev`)で要点だけ: 第 1 章に 1-9 があり、4 枚目の「動かす」と 9 枚目の「組む」が最後まで進む。スクショはスマホ幅で 1 枚まで
- `docs/architecture.md` 10 節「学ぶ」の「空きは 800・839・…」から 839 を消す

## 対象外
章をずらすこと・第 11 章(T337)。データの文・数値の手直し(気になる所は実装メモへ)。

## 実装メモ
- データは文・数値とも変えていない。839 の 6 kΩ が E24 になく盤で選べなかったので、ユーザーの判断でコードを直した(範囲外の変更)。
- `board/items.ts` の `LESSON_EXTRA_VALUES` に単元の面の値を足し(T337 の 704〜708・724 の分も含む)、`swapModel.ts` の `allSwapKeys` は単元の面で `allowedValues` も並べる。
- `learn/lessonValues.test.ts` が、登録した単元の面の値がすべて選べることを守る。T337 で登録すれば 704〜724 も対象になる。
- T337 のプレビューで、724 が画面で合格まで進むことを確かめる(単体テストの `evaluateBoard` は選べるかを見ない)。
