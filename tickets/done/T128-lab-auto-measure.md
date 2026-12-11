# T128: 実験室の自動測定

## 目的
オシロスコープの「MEASURE」のように、見えている区間の波形から最大・最小・p-p(振幅の 2 倍)・平均・実効値・周波数を自動で出す。スマホではカーソルをドラッグするより手軽に振幅と周波数を読める。

## 読むもの
- `docs/architecture.md` の 8.14・10「第 7 回の改善」の「自動測定」
- `tickets/done/T125-*.md`・`T126-*.md` の実装メモ
- `src/ui/labView.ts`(`timeWindow`・`hidden`)、`src/ui/screens/labScope.ts`、`src/ui/screens/labHeadButtons.ts`、`src/ui/popover.ts`、`src/stages/evaluate.ts`(`Evaluation.probeLabels`)、`src/sim/probe.ts`(`readProbe`)

## 作るもの
- **計算**(純粋。新しいファイル `src/ui/autoMeasure.ts`): `measureWave(times, values, t0, t1): WaveStats | null`(区間のステップが 2 未満なら null)。
  ```ts
  interface WaveStats { max: number; min: number; pp: number; mean: number; rms: number; hz: number | null }
  ```
  - `mean` と `rms` は区間の台形の平均(ステップの間隔で重みを付ける)。`rms` は 0 V を基準(平均を引かない)。
  - `hz`: 平均の値を、p-p の 10% のヒステリシスで上向きに横切る時刻(隣のステップで線形補間)を数え、3 回以上なら `(回数 − 1) / (最後の時刻 − 最初の時刻)`。それ未満、または p-p < 1 mV なら null。
  - 表記 `formatStats(stats, unit): { label: string; value: string }[]`(「最大」「最小」「p-p」「平均」「実効値」「周波数」。周波数は「—」か「50.0 Hz」「1.20 kHz」)。
- **表示**: 実験室のグラフの見出し行に「測定」ボタン `.graph-measure-btn`(`aria-expanded`)。押すとポップアップ(見出し「自動測定(見えている区間)」)に、見えている測定点(`hidden` でない)ごとの列で 6 行の表を出す。ポップアップを開いている間、測定し直す・拡大(T126)を変える・凡例で隠すと表を更新する。測定がないときは「出力を押すと測ります」。
- XY・スペクトル(T130 以降)の間も、表は波形の見えている区間で計算してよい。
- architecture.md の 8.14 を書き換え、10「第 7 回の改善」の「自動測定」を「実装済み」にする。

## テスト(信号源 + 1 MΩ の抵抗の節点を `simulate` で計算した列。内部抵抗 0.1 Ω の影響は 1e-7 で無視できる)
- 正弦 5 V・50 Hz、1 s、dt 1e-4: max ≈ 5.00、min ≈ −5.00、pp ≈ 10.0、mean ≈ 0(|mean| < 0.01)、rms ≈ 3.536(1% 以内)、hz ≈ 50.0(1% 以内)。
- 方形波 5 V・offset 5 V・10 Hz(0〜10 V)、1 s: pp ≈ 10、mean ≈ 5(2% 以内)、rms ≈ 7.07(2% 以内)、hz ≈ 10。
- 直流 3 V(電池): pp < 1 mV、hz = null、rms ≈ 3。
- 区間を 0.505〜0.565 s にしたとき(50 Hz の 3 周期。上向きの横切りは 0.52・0.54・0.56 s の 3 回): hz ≈ 50。Opus の試作の実測: 1 s 全体で横切り 49 回・hz 50.00・rms 3.5355、方形波は mean 5.0000・rms 7.0711・hz 10。

## 受け入れ基準
- [ ] プレビューの実験室で正弦 5 V・50 Hz を測り「測定」を開くと、p-p 約 10 V・実効値 約 3.54 V・周波数 約 50 Hz が出る
- [ ] T126 で拡大すると、表が見えている区間の値に変わる
- [ ] `npm run check` が成功する

## 対象外
- 立ち上がり時間・デューティ比などのほかの測定
- ふつうの面の自動測定

## 実装メモ
- `ui/autoMeasure.ts`(`measureWave`・`formatStats`)、`screens/labMeasureButton.ts`(`createLabMeasureButton`)。ボタンは `labHeadButtons.ts` の「表示」と「カーソル」の間。CSS は `labCursor.css`。
- テストの数値(正弦・方形波・直流・3 周期の区間)はチケットどおりで通った。単位は V か A(電流プローブ)。
- 区間は `t0 ≤ t ≤ t1` のステップ(境界は 1e-9 の許容)。拡大で窓が変わると表が更新されることをプレビューで確認(2 ms/div で 505 Hz)。
