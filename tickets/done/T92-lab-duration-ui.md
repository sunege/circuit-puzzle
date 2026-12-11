# T92: 実験室の観測時間を選ぶ

## 目的
授業で「1 kHz の RC フィルタ」や「20 秒かかる充電」を見られるように、実験室の観測時間を選べるようにする。短い時間に合わせて、信号源の周波数とコンデンサの値の候補も広げ、グラフの時間軸を ms で書く。

## 読むもの
- `docs/architecture.md` の 8.5(グラフ)・8.14(実験室)・10「第 6 回の拡張」の「授業で使える実験室」
- `tickets/done/T91-lab-settings-model.md` の実装メモ
- `src/stages/lab.ts`(`LabSettings`・`labStageFor`・`LAB_HZS`・`LAB_AMPLITUDES`)、`src/stages/dynamic.ts`、`src/ui/state.ts`、`src/ui/screens/play.ts`(実験室のヘッダー)、`src/ui/screens/labMode.ts`(信号源のシート)、`src/ui/graph.ts`・`src/ui/graphRange.ts`・`src/ui/format.ts`(時間の書式)、`src/board/eseries.ts`、`src/ui/trayModel.ts`・`src/ui/swapModel.ts`(実験室の値の候補)

## 作るもの
- **設定のシート**: 実験室のヘッダーに「⚙ 設定」(`data-action="lab-settings"`)。シートに「観測時間」のチップ(`LAB_DURATIONS`。10 ms・20 ms・…・1 s・2 s・…・20 s と書く)。押すと `saveLabSettings` → `labStageFor` → `setDynamicStage` → 今の盤面のまま再評価(試し表示の線も)。前の測定は古いものとして扱う(再生の行を閉じる)。盤の大きさの欄は T93 で同じシートに足す(場所だけ空けておく)。
- **時間軸の書式**: 観測時間が 1 s 未満のとき、グラフの目盛り・カーソルの時刻・再生の時刻・テスターの時刻を ms で書く(`formatTime(t, durationS)` のような関数を `format.ts` に。1 s 以上は今の書き方)。
- **信号源**: `LAB_HZS` = 0.5・1・2・5・10・20・50・100・200・500・1000・2000・5000、`LAB_AMPLITUDES` = 0.1・0.2・0.5・1・2・5・9。シートの周波数のチップは 100 Hz 以上を「100 Hz」「1 kHz」のように書く。
- **実験室のコンデンサ**: 実験室の値の候補(トレイ・交換)だけ 1 nF〜1000 µF(E6。`LAB_CAPACITOR_VALUES` を eseries.ts に足し、`CAPACITOR_VALUES` の要素はそのまま含める)。書式は 1 µF 未満を nF で(「22 nF」)。ショップ・ふつうの面は変えない。
- **測る手間**: 1 万ステップは今の実験室と同じ。盤が大きいと時間がかかるので、測定中に 300 ms を超えたら「計算中…」を出す(出す仕組みがすでにあれば流用)。
- architecture.md の 8.5・8.14 を書き換え、10 の T92 を「実装済み」にする。

## テスト
- `formatTime`: 0.0125 s(観測 0.02 s)→「12.5 ms」、1.5 s(観測 2 s)→ 今の書き方。
- 実験室のコンデンサの候補が 1e-9 から始まり、`CAPACITOR_VALUES` の要素(同じ number)を含む。ふつうの面の候補は変わらない。
- 観測 0.02 s(Δt 2 µs)の実験室で、方形波 1 kHz(大きさ 5 V、中心 0)→ 1 kΩ → OUT1、OUT1 → 100 nF → GND の盤面を `evaluateBoard`: 最後の 1 周期(19〜20 ms)の OUT1 の最大 +4.93 V・最小 −4.93 V(±0.02。τ = 0.1 ms で半周期に 5τ。Opus の試作の実測)、警告なし。

## 受け入れ基準
- [ ] プレビューの実験室で観測時間を 20 ms にして 1 kHz の方形波を RC に通すと、グラフの時間軸が ms になり、角の丸い方形波が見える
- [ ] 20 s にして 1000 µF と 10 kΩ の充電が最後まで見える
- [ ] 設定がセーブに残り、実験室に入り直しても同じ
- [ ] ふつうの面の時間軸・候補が変わらない
- [ ] `npm run check` が成功する

## 対象外
- 盤の大きさ(T93)
- スイッチの時刻の刻み(0.1 秒刻みのまま。短い観測時間では使いにくいが、今回は変えない)

## 実装メモ
- 設定のシートは `screens/labSettingsSheet.ts`(`applyLabSettings` が保存→一覧を挟んで `gotoStage` で play を作り直す。履歴は初期化。T93 は同じシートに盤の大きさの欄を足す)。
- 実験室のコンデンサは `allowedValues.capacitor`(`labStageFor`)で表す。`trayItems`・`parseItemKey`・`decadeTabs(type, lab)`・`createValueGrid({lab})` が対応。
- ms 表記は実験室だけ(`formatTime(t, durationS, lab)`。ふつうの面は 0.3 s・0.5 s も従来の「0.025 s」「2.31 s」)。`formatPlayTime`・`cursor.show`・`TransportOptions.lab`・グラフの目盛りが `stage.lab` を渡す。
- 「計算中…」は出していない(評価が同期で、描画できない。既存の仕組みもない)。盤が大きくなる T93 で、評価の前に 1 フレーム描かせる方式を検討。
- 試作の実測: RC(1 kHz・100 nF・観測 0.02 s)の最後の周期は ±4.93 V 内(テストで ±0.02)。
