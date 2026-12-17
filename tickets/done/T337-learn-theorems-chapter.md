# T337: 章を 1 つずらして第 11 章「回路の定理」を取り込む(単元の面 704〜709・723・724)

## 目的
いまの第 11〜18 章を第 12〜19 章にずらし、管理者のセッションが置いた新しい第 11 章(`src/learn/data/new/chapter11.json`・単元の面 8 面・挿し絵 8 枚)を入れる。単元の id は変えない(修了の記録が残る)。データの文・数値は変えない。

## 読むもの
- `docs/spec/3.69-learn-theorems.md` の「3. 第 11 章 回路の定理」と「5. 中身で決めたこと」だけ
- `src/learn/chapters.ts`(import と `allChapters` の `raw`)、`src/learn/stages.ts`(import と `RAW`)
- テストの手本: T336 の `src/learn/kirchhoff.test.ts`

## 作るもの
1. 次のスクリプトをリポジトリの根で 1 回実行する(スクリプトはコミットしない。`git mv` を使うので、作業ツリーがきれいな状態で始める)。章の JSON とテストのファイルを 1 つずつ後ろへずらし、章の id・テストの中の番号を直し、`c14-diff` の `prereq` に `th-super` を足し、`new/chapter11.json` を `data/` へ移す。

```python
import os, re, subprocess
D = 'src/learn/data/'
for n in range(18, 10, -1):  # 後ろから 1 つずつずらす
    subprocess.run(['git', 'mv', f'{D}chapter{n}.json', f'{D}chapter{n + 1}.json'], check=True)
    f = f'{D}chapter{n + 1}.json'
    t, k = re.subn(r'^(\{\s*"id": )%d,' % n, r'\g<1>%d,' % (n + 1), open(f).read())
    assert k == 1, f
    if n == 14:
        t, k = re.subn(r'("id": "c14-diff",.*?"prereq": \[\s*"c14-opamp")', r'\1,\n        "th-super"', t, count=1, flags=re.S)
        assert k == 1
    open(f, 'w').write(t)
    subprocess.run(['git', 'mv', f'src/learn/chapter{n}.test.ts', f'src/learn/chapter{n + 1}.test.ts'], check=True)
    f = f'src/learn/chapter{n + 1}.test.ts'
    t = open(f).read()
    t = t.replace(f'第 {n} 章', f'第 {n + 1} 章').replace(f'allChapters()[{n - 1}]', f'allChapters()[{n}]')
    t = re.sub(rf"(?<![\w.\-]){n}-(\d)(?![\w\-/])", rf'{n + 1}-\1', t)
    open(f, 'w').write(t)
os.rename(D + 'new/chapter11.json', D + 'chapter11.json')
```

2. `chapters.ts`: `chapter19` を import して `raw` の最後に足す(ほかはファイル名が同じなので変わらない)。`stages.ts`: `lesson704`〜`709`・`723`・`724` を import して `RAW` に足す。
3. スクリプトで直らない既存のテスト:
   - `learn.test.ts`: 章 18 → 19、単元の面 143 → 151
   - `progress.test.ts`: 最後の章 18 → 19(`...ids(18)` も足す)
   - `chapter10.test.ts`: `nextLessonId('c10-adder')` は `'th-nodes'`
   - `chapter15.test.ts`: `c14-diff` の前提は `['c14-opamp', 'th-super']`
   - `chapter18.test.ts`・`chapter19.test.ts`: `chaptersForWorld(12)`・`(13)` の章の id は `[18]`・`[19]`
4. 新規 `src/learn/chapter11.test.ts`(下の「テスト」)。
5. `src/ui/screens/learn.ts` の `appliedPartHead` の文: 「数学の章から読むとわかりやすくなります。」を「最初の「回路の定理」は四則と連立方程式だけで読めます。そのあとは、数学の章から読むとわかりやすくなります。」にする(第 11 章が数学の章でなくなるため)。`styles/` のコメントの番号(`learnApplied.css` の「前提: 11-1」・`learnIllust.css` の「15-8 の A 局」)は「前提: 12-1」・「16-8」に直す。

## テスト(`chapter11.test.ts`)
数値は計画で測った実測(試作のテストで全部通した)。許す差は ±0.5%、0 は 5 µA 以内。値の並びは面の `probes` の順。
- 章: `applied` が true、`worlds` が空。単元の id は `th-nodes, th-super, th-source, th-thevenin, th-norton, th-bridge, th-maxpower`、カードの数は `[8, 8, 8, 9, 8, 8, 9]`。どの単元も `stages` は空。`prereq` は順に [c1-kirchhoff]、[th-nodes]、[c1-divider]、[th-super, th-source]、[th-thevenin]、[th-thevenin]、[th-super, th-thevenin]。
- ずれた番号: `lessonNo` は `th-maxpower` が `'11-7'`、`c11-deriv` が `'12-1'`、`c18-ring` が `'19-8'`。
- 8 面の想定解がすべて issues・焼け・熱いなしで合格。
- 704(OUT・I₁・I₂・I): 4.8 V・4.2・−1.8・2.4 mA。`b2` 6 V: 6 V・3・0・3 mA。`b1` 12 V: 6 V・6・−3・3 mA。`p1` を外す: 6 V・3・−3・0 mA。
- 705: 3.6 V・5.4・−3.6・1.8 mA。706: 1.2 V・−1.2・1.8・0.6 mA。4 つの値とも、705 + 706 = 704。
- 等価: 負荷 `p1` が 250・500・1000・2000 Ω のとき、704 と 707 の OUT がどちらも 2・3・4・4.8 V。
- 723(I₁・I₂・短絡電流): 9・3・12 mA。
- 708(A・B・橋の電流): 5.4 V・3.6 V・0.9 mA。`p1` を外す: 6・3 V。`r4` 4 kΩ: 6・6 V・0 mA。
- 709 の「負荷」: 4.223 V(電流 2.11 mA)。`b2` を 1e-9 V(E1 だけの代わり): 3.03 V、`b1` を 1e-9 V: 0.637 V。

## 受け入れ基準
- `npm run check` が通る
- 修了の記録が残る: `learned` に `c11-deriv` があるセーブで、第 12 章の 12-1 に修了の印が出る(プレビューかテスト)
- プレビュー(`dev`)で要点だけ: 一覧の「応用編」が第 11 章「回路の定理」から始まり、第 19 章まで並ぶ。11-4 の 2 枚目(挿し絵)と 9 枚目の「組む」。ワールド 9 の見出しの「学ぶ」が第 13 章「電源アダプタ」を開く。スクショはスマホ幅で 1 枚まで
- 文書: `docs/architecture.md` 10 節「学ぶ」の「第 N 章は 700 + 10(N−11) から」を「応用編は 700〜799 の空きを使う(エフェクター 780〜789・DC-DC 790〜799 は予約)」に直す。`docs/arch/ui-learn.md` の「応用編の章の一覧」に第 11 章(`chapter11.json`・`worlds: []`・単元 `th-*`・単元の面 704〜709・723・724・挿し絵 `two-sources`・`source-box`・`source-inside`・`thevenin-box`・`thevenin-r0`・`current-source`・`norton-load`・`bridge-r0`)を足し、以前の第 11〜18 章の番号とファイル名を 1 つずつずらす(単元の id は `c11-*` のまま)

## 対象外
データの文・数値の手直し(気になる所は実装メモへ)。古い spec・decisions-log の中の章の番号(当時の記録なので直さない)。テストの変数名(`c14` など)。

## 実装メモ
- データは文・数値とも変えていない。スクリプトと直すテストは書いてあるとおり。
- 724 が画面で解けなかった(単元の面でも実験室向けの絞り込みで電池 6・12 V が出ない)。`ui/trayItems.ts` の絞り込みから単元の面を外し、`lessonValues.test.ts` に「allowedValues はどれもトレイに出る」を足した。704〜706 の電池 6 V も同じ理由で隠れていた。
- プレビューで 724 の合格・12-1 の修了の印・ワールド 9 → 第 13 章を確かめた。README の既知の課題の「18-4」は「19-4」に直した。
