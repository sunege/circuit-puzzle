# T183: 実験室に電流計を置き、その電流を測る

## 目的
フェーズ 3.30(実験室の電流)。ユーザーの要望: 実験室の出力グラフに電流も出し、「学ぶ」2-2 の最後の「盤で組む」(単元の面 812)のように凡例のトグルで出し隠ししたい。最初は電流を隠す。

実験室の測定点(OUT1〜3)は回路の「点」なので、電圧は測れるが電流は定まらない(測定点を導線の先に付けただけなら 0 A)。ユーザーと相談して、**2-2 と同じ電流計を実験室で置けるようにし、置いた電流計ごとに電流を測る**ことにした。

このチケットは「置けて、測れて、ほかの機能を壊さない」まで。グラフでの見せ方(右の mA の軸・凡例で出し隠し・最初は隠す・色)は T184。

## 読むもの
- `src/stages/lab.ts`(`labStageFor`・`labDtOf`)・`src/stages/labProbes.test.ts`・`src/stages/labFree.test.ts`
- `src/stages/types.ts`(`LAB_LIMITS`・`typeLimitOf`・`activeProbes`・`netlistContextOf`)
- `src/stages/evaluate.ts`(`evaluateBoard`。`probeLabels` と `judge` に渡す `probes`)
- `src/game/progress.ts` の `labUnlockedTypes`
- `src/board/items.ts`(46 行目: 信号源だけを特別に通している)・`src/ui/placement.ts`(84・160 行目の同じ特別扱い)
- `src/board/catalog.ts` の `ammeter`(`placeable: false`)・`src/board/model.ts` の `StageProbe`
- `src/ui/board/labels.ts`(`partLabelText`・`layoutAnnotations`。**399 行**なので、足す前に切り出す)
- 電圧の測定点の並びを読む所: `src/ui/labParts.ts`(`labHeadParts`)・`src/ui/graphXy.ts`・`src/ui/graphSpectrum.ts`・`src/stages/labSweep.ts`(`sweepNetlist`・`sweepLabels`)・`src/ui/screens/labSoundButton.ts`・`src/ui/screens/labCsvButton.ts`
- `docs/architecture.md` の実験室の測定点(T90)・グラフの表示の状態(T125)の段落

## 作るもの
### 置ける
- 実験室のトレイに**電流計**(`ammeter`)を出す。最初から置ける(電池・信号源と同じく開放の条件なし)。実験室の上限は **2 個**(`LAB_LIMITS.ammeter = 2`。グラフの色と凡例の幅のため)。パズルの面・自作の問題・単元の面では今までどおり置けない(`FREE_LIMITS` は 0 のまま)。
- 信号源だけを特別扱いしている所(`items.ts`・`placement.ts`・`LAB_LIMITS`・`labUnlockedTypes`)は、「実験室だけで置ける種類」(例: `LAB_ONLY_TYPES = ['acSource', 'ammeter']`)にまとめてよい。自作の問題で信号源を許す所(`validateFixtures.ts` の `stage.custom`)に電流計は足さない。
- 動かす・回す・消す・部品カード(内部抵抗 1 mΩ。`partSpecs.ts` にある)は、ほかの部品と同じ。値はない。

### 名前
- 盤の電流計に、`board.parts` の並びの順で **「電流1」「電流2」** の名前を付ける(純粋な関数。例: `labAmmeterNames(board): { id: string; label: string }[]`)。消すと詰める(電流2 だけ残れば、それが電流1 になる)。
- 盤の電流計の横に、その名前を札で出す(ほかの部品の値の札と同じ置き方・同じ重なりの避け方)。実験室だけ。単元の面の固定の電流計は今のまま。
- `labels.ts` は 399 行。**先に**切り出してから足す(例: 札の候補の作り方を `labelCands.ts` へ)。

### 測る
- 実験室では、測定点の並びを **「出している電圧の測定点(今の `activeProbes`)」→「盤の電流計(名前の順)」** にする。電流のプローブは今の形 `{ kind: 'current', fixedPartId: <部品 id>, label: '電流1' }` を使ってよい(`boardToNetlist` は id を素子の id にするだけ。名前の `fixedPartId` は固定でなくても動く。気になるならコメントで補う)。`evaluateBoard`・`labRefine`(細かく測り直す)・「試し」が同じ並びを使い、`Evaluation.probeLabels` にも名前が入る。
- **判定には電圧のプローブだけを渡す**。実験室の目標は OUT1〜3 の 3 本ぶんしかないので、全部を渡すと OUT1〜3 + 電流計 1 つで `judge: target has no samples for probe 3` の例外になる。`short`(ショート)は今までどおり出る。
- 向き: 電流計の端子 a → b に流れる向きが正(盤の記号の向き。試作で確かめた: 下の数値)。

### ほかの機能は電圧の測定点だけ
電流は時間の波形のグラフ(T184)と CSV だけに出す。次は**電圧の測定点だけ**を見るようにする(今は `ev.probes` を全部見ているので、電流が混ざると単位 V で出たり、OUT2 の代わりに電流が使われたりする)。
- 見出し行(`labHeadParts`。「OUT1 −5〜5 V」): 電流を出さない。
- XY(`graphXy.ts`。1 本目と 2 本目): 電圧の測定点の 1 本目・2 本目。電圧の測定点が 1 つなら今と同じ(XY を出さない)。
- スペクトル(`graphSpectrum.ts`)・周波数特性(`labSweep.ts`)・音(`labSoundButton.ts`): 電圧の測定点だけ。
- CSV(`labCsvButton.ts`): 電流の列も入れる(単位 A。今のコードで入るはず。確かめるだけ)。
- グラフの表示の状態(`LabGraphView.hidden`)は測定点の並びの番号で持っている。電流は電圧の後ろに足すので、電圧の測定点の番号は変わらない。電流の出し隠しと「最初は隠す」は T184 でやる(このチケットでは、電流の線が左の V の軸に出てもよい。受け入れ基準では見ない)。

### 試作で確かめた数値(実験室の既定の設定。観測 2 s、刻み 10001 点)
- 電池 9 V(p1 (0,8) rot 90)→ 抵抗 1 kΩ(p2 (4,3) rot 0)→ 電流計(p3 (6,3) rot 0)→ OUT1(12,3)→ GND の直列: 電流 **+8.999 mA**(電池の内部抵抗のぶん 9 mA よりわずかに小さい)。
- 同じ電流計を逆向き(p3 (8,3) rot 180): **−8.999 mA**。
- 電流計を電池の両端に直接(電圧計のようにつなぐ失敗): `sim.short` が出る(電池 p1、約 89 A)。見出し行は「ショート」。
- どこにもつないでいない電流計: **0 A**、エラーなし。

## テスト
- 置ける: `typeLimitOf(LAB_STAGE, 'ammeter') === 2`、パズルの面・自由な面は 0。`labUnlockedTypes` に初めのセーブから `ammeter` が入る(`labFree.test.ts` の「電流計は 0」「ammeter を含まない」は、この仕様に合わせて書き換える)。3 個目は置けない。
- 名前: 電流計 2 つで「電流1」「電流2」、1 つ目を消すと残りが「電流1」。
- 測る: 上の直列の盤で `evaluateBoard(LAB_STAGE, b)` の `probeLabels` が `['OUT1', '電流1']`(OUT2・OUT3 を消した盤)、電流の最後の値が 8.999 mA(相対誤差 1e-3)。逆向きで負。電池に直接で `judge.short`。
- 例外にならない: OUT1〜3 を全部出し、電流計 2 つを置いた盤で `evaluateBoard` が例外を出さず、`probes` が 5 本。
- 電圧だけ: 見出し行に「電流1」が出ない。XY・周波数特性の名前に電流が入らない(関数で調べられる所だけ)。
- 既存のテストがすべて通る。

## 受け入れ基準(プレビューで確かめる。スマホ幅 375 と PC 幅 1100)
- [ ] 実験室のトレイに電流計が出て、置ける。2 個まで置け、3 個目は置けない(理由が出る)
- [ ] 置いた電流計の横に「電流1」「電流2」の札が出て、ほかの札・記号に重ならない。消すと詰まる
- [ ] 電池・抵抗・電流計を直列にして「出力」すると、エラーにならず、凡例に「電流1」が出る(線の見せ方は T184)。見出し行は電圧の測定点だけ
- [ ] 電流計を電池に直接つなぐと「ショート」になる
- [ ] XY・スペクトル・周波数特性・音が、電流計を置いても今までどおり電圧の測定点で動く
- [ ] CSV に電流の列(A)が入る
- [ ] パズルの面・単元の面のトレイに電流計は出ない。2-2 の「組む」(単元の面 812)は今までどおり
- [ ] `npm run check` が成功する

## 対象外
- グラフでの見せ方(右の mA の軸・凡例で出し隠し・最初は隠す・色)。T184。
- 電圧の測定点の「電流」(点を通る電流)。ユーザーと相談して電流計にした。
- 電流計の値・内部抵抗を変えること。自作の問題で電流計を使うこと。
- 共有の URL・保存の形式の変更(電流計は今の部品の形で入るはず。入らなければ実装メモに書いて止める)。

## 実装メモ
- `LAB_ONLY_TYPES` を `board/catalog.ts` に置き、items・placement・LAB_LIMITS・labUnlockedTypes で使った。`placeableItemCount` は実験室でも種類の上限を見るように直した(電流計 2 個まで)。
- 測定点は `types.ts` の `measuredProbes`(電圧 → 電流計)。`activeProbes` は電圧だけのまま。`judge` と `sweepNetlist` には電圧だけを渡す(`slice`)。XY の有無(`setCount`)・見出し行・スペクトル・音は `kind === 'voltage'` で絞った。
- 札は `layoutAnnotations` の第 4 引数 `names`。`labels.ts`(399 行)の候補の作り方を `labelCands.ts` に切り出した(labels.ts は 307 行)。
- 既存テストの書き換え: `items.test.ts`(`ammeter` は不正キーでなくなった)・`labFree.test.ts`・`labShare.test.ts`。新しいテストは `labCurrent.test.ts`。
- プレビュー(PC 1100・スマホ 375)で確かめた。グラフの電流の線は左の V の軸に出ている(T184 で直す)。
