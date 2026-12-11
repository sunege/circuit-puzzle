# T278: 実験室の FFT を、時刻のまわりで見る

## 今の FFT と、困っていること

- 実験室の FFT(T130)は、**波形で見えている区間の全体**(`timeWindow`。拡大していなければ観測時間の全体)のスペクトル。
- そのため、「いつの時刻の FFT か」が分からない。音が時間とともに変わる様子(ADSR・エフェクターなど)も見えない(2026-12-09 の要望)。

## 決めたこと

- FFT に **区間** の選び方を足す。選べるのは「全体(今と同じ)」と「時刻のまわり 20 / 50 / 100 ms」。
- 時刻のまわりのときは、次の 3 つでスペクトルが時刻に合わせて変わる。
  - 「出力」(1 回目の掃引)や「▶ 発音」の再生
  - シークバー
  - キーボード
- **既定は「50 ms」**。区間の長さと、見分けられる周波数の細かさには、次の関係がある。
  - 50 ms なら 20 Hz 刻み。
  - 熱雑音のように細かく見たいときは、「全体」にする。

## 読むもの

- `src/ui/graphSpectrum.ts`(`renderSpectrumGraph`。`timeWindow` で区間を決めている)
- `src/ui/spectrum.ts` の `spectrum`(区間を n 点に取り直し、ハン窓をかける)
- `src/ui/labView.ts`(`LabGraphView`・`DEFAULT_LAB_VIEW`・`timeWindow`)
- `src/ui/screens/labViewControls.ts`(「表示」の周波数・縦軸の行)
- `src/ui/screens/measureViewKey.ts`(`labViewKey`)
- `src/ui/screens/measureController.ts`(`onTime`・`playback()`・`seekPlayback`。384 行なので、足す処理は新しいファイルへ)
- `src/ui/screens/playbackController.ts`・`transport.ts`(シークバー・キー)
- `src/ui/graph.ts` の `GraphInput`
- `docs/arch/ui-graph.md`(スペクトルの節)

## 作るもの

### 1. 見え方の値

- `LabGraphView` に `fftSpan: number | null` を足す。
  - 単位は秒。null は全体。
  - `DEFAULT_LAB_VIEW` の値は 0.05。
- `labViewKey` に入れる。
- 純粋な関数を `labView.ts` に足す。

```ts
/** FFT の区間。fftSpan が null なら timeWindow と同じ。そうでなければ t を中心に fftSpan(観測時間より長ければ全体)。0〜durationS からはみ出すときは、幅を保ってずらす。 */
export function spectrumWindow(view: LabGraphView, durationS: number, t: number): { t0: number; t1: number };
```

### 2. 「表示」の行

- スペクトルのときだけ、「区間」の行を出す: 全体 / 20 ms / 50 ms / 100 ms。
- 置き場は「周波数」「縦軸」の行の近く。

### 3. 時刻を渡して描き直す

- **時刻を渡す**: `GraphInput` に、今の時刻 `timeS?: number` を足す。
  - 値は再生の時刻(`playback()?.t`)。再生がないときは観測時間(右端)。
- **区間を決める**: `renderSpectrumGraph` は、`spectrumWindow(view, durationS, timeS)` で区間を決める。
- **区間の文字**: グラフの上の端に、区間を小さく出す。
  - 時刻のまわりのとき: 「t = 0.300 s のまわり 50 ms」(時刻は ms・s を今の書き方に合わせる)
  - 全体のとき: 「0〜0.6 s の全体」
- **描き直す**: 時刻が変わったら(`onTime`)、スペクトルのときだけ描き直す。
  - 対象は、1 回目の掃引・▶ 発音の再生(`seekPlayback`)・シークバー・キーのすべて。
  - 描き直しは 1 フレームに 1 回までにまとめる(requestAnimationFrame。測定点ごとに 8192 点の FFT をするため)。
  - 新しいファイル(例: `src/ui/screens/spectrumFollow.ts`)に置き、measureController からは数行でつなぐ。
- **区間が全体のとき**: 時刻で描き直さない(今と同じ)。
- **グラフの上のドラッグ**: スペクトルのとき、グラフをドラッグしても時刻は動かさない(横軸は周波数なので)。今そうなっていなければ、そうする。

### 4. 文書

- `docs/arch/ui-graph.md` のスペクトルの節に、`fftSpan`・`spectrumWindow`・時刻での描き直しを書く。
- `docs/arch/ui-lab-learn.md` の「表示」の節に、区間の行を書く。

## テスト

`labView.test.ts`:
- **`spectrumWindow`**:
  - null なら `timeWindow` と同じ。
  - 観測時間 0.6・50 ms・t = 0.3 → 0.275〜0.325。
  - t = 0 → 0〜0.05(幅を保ってずらす)。
  - t = 0.6 → 0.55〜0.6。
  - 観測時間 0.03・50 ms → 0〜0.03。

`graphSpectrum` のテスト(fakeSvgDoc を使う。なければ純粋な部分だけ):
- **ピークが時刻で動く**: 最初の 0.3 s は 440 Hz、あとの 0.3 s は 880 Hz の波を測った値を用意する。
  - t = 0.15 なら、ピークは 440 Hz の近く。
  - t = 0.45 なら、ピークは 880 Hz の近く。
  - 全体なら、両方が出る。

## 受け入れ基準

- `npm run check` が通る。
- プレビューで確かめる。
  - **ADSR**: 実験室で画面の番号 98(id 101)の ADSR の回路例を開き、グラフを FFT にする。
    - 「▶ 発音」で鳴っている間、スペクトルの大きさが音量の形に合わせて変わる(アタックで大きくなり、リリースで下がる)。
    - 区間の文字の時刻も進む。
    - プレビューでは requestAnimationFrame が動かないことがある。そのときは、シークバーやキーで時刻を動かして確かめ、実装メモに書く。
  - **シークバー**: シークバーとキーで時刻を動かすと、その時刻のスペクトルになる。
  - **全体**: 区間を「全体」にすると、今までと同じ形になり、時刻では変わらない。
  - **通常のモード**: 「出力」の 1 回目の掃引の間も、スペクトルが時刻に合わせて変わる。

## 対象外

- 時間と周波数を 1 枚の絵にする表示(スペクトログラム)。
- 窓関数を選べるようにすること(ハン窓のまま)。

## 実装メモ
- 区間の中心の文字は、端で幅を保ってずらした区間の実際の中心(t = 0.6 なら「575 ms のまわり」)。時刻の書き方は `formatTime(…, lab)` に合わせた(「t = 300 ms」)。
- `measureController` が 1 回目の掃引の間も `refresh` を止めるので、`spectrumFollow` の `redraw` は `drawGraph('solid', 'fresh')` を直接呼ぶ(`active` は fresh・試しの線なしのとき)。`measureController.ts` は 397 行。
- 受け入れ基準はすべてプレビューで確認(ADSR の ▶ 発音で区間の文字と線が時刻に合わせて変わる・シークバー・全体は変わらない)。出力の 1 回目の掃引は、観測時間 10 ms の見本では区間が全体になるため直接は確かめられていない(同じ onTime の経路)。
- プレビューでは、シークバーを動かしたあとの描き直しが約 0.5〜0.9 秒遅れることがあった(requestAnimationFrame がこのペインで遅れる。通常の速度の rAF は 30 fps で動いた)。

