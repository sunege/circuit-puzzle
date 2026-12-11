# T135: 焼ける見せ方を再生の時刻に合わせる

## 目的
ユーザーから 3 つの報告がありました。

- 「スイッチを閉じると LED が焼ける回路で、出力を押した瞬間から焼けて見える」
- 「焼けた LED が光っている」
- 「回路を変え始めたら、焼けた部品を元の見た目に戻してほしい」

部品が黒くなる・煙が出る・LED の光が消える、の 3 つを、T134 の焼けた時刻 `atS` に合わせます。限度の 70% を超えた部品には、「熱い」の印を時刻に合わせて付けます(T134 の `Hot`)。判定(合否)は今までどおり、最初に全部の時刻で決めます。

## 原因の見当(Opus がコードを読んだ結果。確かめてから直す)
- `src/ui/board/potentialLayer.ts`(174 行目付近): 電位の色の層を作るとき、`evaluation.burned` に入っている部品の本体を、最初から `.pot-body.burned` にしている。再生の最初の時刻から黒い。
- `src/ui/screens/measureController.ts`: `syncBurns` は `busy()` の間(1 回目の再生中)は呼ばれない。そのため `g.part.burned` も煙も付かない。
- `src/ui/board/ledGlow.ts` の `renderLedGlows`: 光を消すかどうかを、DOM の `.part.burned` で決めている。1 回目の再生中はこの印がないので、黒い本体の LED が光る。
- 盤を変えたとき: `syncBurns` は `burns.clear()` を呼ぶ。しかし、電位の層の `.pot-body.burned` が残る場面があるかもしれない。プレビューで確かめる。

## 読むもの
- `docs/architecture.md` の「焼けた部品(T102)」の項(10 の第 3 回の改善の中)、T85 の電位の色の項、10「第 8 回の改善」
- `src/stages/burn.ts`(T134 の `Burn.atS`・`Hot`)、`src/stages/evaluate.ts`
- `src/ui/board/burnMarks.ts`、`src/ui/styles/burn.css`
- `src/ui/board/potentialLayer.ts`、`src/ui/board/ledGlow.ts`、`src/ui/screens/boardTime.ts`
- `src/ui/screens/measureController.ts`(`syncBurns`・`start`・`createPlaybackController` の `onTime`・`onClose`・`reattach`)。356 行あるので、足す処理が 40 行を超えそうなら、焼けの印の同期を `src/ui/screens/burnSync.ts` などに切り出す。

## 作るもの

### 時刻の決まり
- 盤の時刻 t は、再生の行が出ている間は `view.t`(`onTime`)。再生の行がない、または閉じたあと(`onClose`)は、測定が今の盤面のままなら `stage.durationS`。
- 時刻 t で、`burned` のうち `atS ≤ t + 1e-9` の部品を「焼けた」とする。`hot` のうち `atS ≤ t + 1e-9` の部品を「熱い」とする。
- シークバーやなぞる操作で焼ける前の時刻へ戻したら、焼けた印も熱い印も外す(盤の見た目は、いつもその時刻の状態)。
- 測定した盤面から盤を変えたら(`status !== 'fresh'`)、焼けた印・熱い印・電位の層の黒い本体を、すべて外して元の見た目に戻す。

### `src/ui/board/burnMarks.ts`
- 今の `show(ids)` を、`set(burned: readonly {partId; atS}[], hot: readonly {partId; atS}[])` と `setTime(t)` に分ける。
  - `set` は測定のたびに呼ぶ。`setTime` は時刻が変わるたびに呼ぶ。
  - 印を付け直すのは、時刻で「焼けた」「熱い」の集まりが変わったときだけにする(毎フレーム DOM を作り直さない)。
- 焼けた印: 今までどおり。`g.part[data-part]` に `.burned` を付け、煙 `.burn-smoke` を立てる。
- 電位の層の本体にも付ける: `potentialLayer.ts` の `.pot-body` に `data-part="<部品 id>"` を足す。`burnMarks` は `g.part` と `.pot-body` の両方に `.burned`・`.hot` を付け外しする。
- `potentialLayer.ts` が自分で `burned` を決めるのはやめる(174〜175 行目の判定を消す)。
- 熱い印: `.hot` を付ける。見た目は `burn.css` に書く。
  - 本体に橙色のにじみを付ける。`filter: drop-shadow(0 0 4px var(--hot))`。`--hot` はライト `#ff8a00`・ダーク `#ffa640` を `base.css` に足す。
  - 記号の中央の上に、小さな波線を 2 本立てる。クラス `burn-heat`、`pointer-events: none`。ゆっくり揺らし、`prefers-reduced-motion` では止める。
  - 焼けた部品には熱い印を付けない(T134 で hot と burned は重ならない)。
- `reattach()`: 盤や電位の層を描き直したあとに、今の時刻の印を付け直す。

### `src/ui/screens/measureController.ts`
- `start` で測定を作ったら、`burns.set(ev.burned, ev.hot)` と `burns.setTime(0)` を呼ぶ。再生を飛ばすとき(`animate = false` や reduced motion)は、時刻を `stage.durationS` にする。
- `onTime(view)` で `burns.setTime(view.t)`、`onClose` で `burns.setTime(stage.durationS)` を呼ぶ。
- `syncBurns` は「盤が変わったら外す」だけにする。`busy()` の間も、盤が変われば外す(今は `busy()` の間は何もしない)。
- `potential.begin`・`potential.reattach` のあとに、`burns.reattach()` を呼ぶ順にする(電位の層を作り直すと印が外れるため)。

### `src/ui/board/ledGlow.ts`
- `ledGlows(board, evaluation, around?)` で、`evaluation.burned` に入っていて、`atS ≤ (around ? around.t : Infinity) + 1e-9` の LED は光らせない。`evaluation` の型の `Pick` に `'burned'` を足す。
- `renderLedGlows` の DOM の判定(`.part.burned` を探す 1 行)は消す。データで決めるので、要らなくなる。
- 焼ける前の時刻では、今までどおり電流の平均で光る。

### 記録
- architecture.md の「焼けた部品(T102)」の項を書き換える(時刻に合わせること、`set`・`setTime`、`.hot`、`--hot`)。10「第 8 回の改善」の T135 を「実装済み」にする。

## テスト
- `ledGlow.test.ts` に足す: `burned: [{ partId: 'L', atS: 1, … }]` の評価では、`around.t = 0.5` で光る(電流があれば)。`around.t = 1.5` と `around` なしでは、その LED を返さない。
- `burnMarks` を、時刻から「焼けた・熱い」の id を決める純粋な関数に分けられるなら、テストする。例: `marksAt(burned, hot, t): { burned: string[]; hot: string[] }`。
  - burned `[{ partId: 'a', atS: 1 }]`・hot `[{ partId: 'b', atS: 0.08 }]` のとき
  - t = 0 → 両方空
  - t = 0.5 → hot ['b']
  - t = 1 → burned ['a']・hot ['b']

## 受け入れ基準(プレビューで確かめる)
回路の例: 実験室で、電池 9 V → スイッチ → LED → GND。スイッチの時刻は「1 秒で閉じる」に設定する(実験室は時刻を自分で決められる)。LED に抵抗はつけない。測定点 OUT1 を LED の + 側につなぐ。
- [ ] 出力を押すと、再生が 1 秒の手前までは LED が元の見た目で、光らない(電流が流れていない)。1 秒を過ぎた直後に黒くなり、煙が出る。光も出ない
- [ ] 電位の色が出ている間も同じ(本体が最初から黒くならない)
- [ ] 再生のあとでシークバーを 0.5 秒に戻すと元の見た目、1.5 秒に進めると焼けた見た目になる
- [ ] 部品を 1 つ動かす・値を替える・線を足すと、黒い本体と煙がすぐ消え、元の見た目に戻る(再生の途中で変えても)
- [ ] LED の前に 150 Ω を入れると、焼けずに橙色のにじみと波線が出る(約 44 mA。限度 50 mA の 87%)。220 Ω にすると出ない
- [ ] ふつうの面で焼けたときの見出し・手がかりの文(「LED が焼けました…」)は今までどおり
- [ ] `npm run check` が成功する

## 対象外
- グラフの印(T136)
- 光の強さ(T137)
- 焼けたあとの計算を変えること

## 実装メモ
- `burnMarks`: `set(burned, hot)`・`setTime(t)`・純粋な `marksAt`。`.pot-body` に `data-part`。熱い印は `.hot` + `.burn-heat`(波線 2 本)。`--hot` は base.css。
- `ledGlows` は `burned.atS` と時刻で除く。DOM 判定は廃止。スイッチが開いている間の漏れ電流(nA)でも 0.25 の光が出たため `LED_MIN_AMPS`(1 µA)未満は光らせない(仕様への追加)。
- `syncBurns` は「測定から盤が変わったら外す」だけで、`busy()` の前に呼ぶ。measureController.ts は 368 行。
- プレビュー確認済み(電池 9 V・スイッチ 1 秒・LED で 1 秒前は元の見た目・光なし、後は黒+煙、シークで戻る・進む、盤を変えると消える、150 Ω で hot、220 Ω で出ない)。
