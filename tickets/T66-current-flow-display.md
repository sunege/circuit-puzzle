# T66: 電流の流れを見せる

## 目的
「出力」の演出で配線に流れる破線を、**本当の電流の向きと大きさ**で流す。電流が流れていない配線は止まって見える。これで「どこを電気が回っているか」が見え、回路の学びの手がかりになる。例えば面 17 では、スイッチが切れたあと、ダイオードの輪に電流が回り続ける。

## 読むもの
- `docs/architecture.md` の 8.5(`measureController` の演出・`.powered`・`scope.ts`)・T65 で足した `wireFlow.ts` の節
- `src/board/wireFlow.ts`、`src/ui/screens/measureController.ts`、`src/ui/scope.ts`(`sweepProgress` などの時刻)、`src/ui/board/render.ts`、`src/ui/styles/graph.css`(`.board-svg.powered .wire` と `@keyframes wire-flow`)

## 作るもの
- `src/ui/board/flowLayer.ts`: `createFlowLayer(svg): FlowLayer { show(segments, view); setTime(t); stop(); destroy() }`。
  - 区間ごとに線(`.flow-seg`)を、配線の上・部品の下に重ねる。破線は `stroke-dasharray: 8 7`。
  - requestAnimationFrame で `stroke-dashoffset` を毎フレーム動かす。動く向きは電流の向き(from → to が正)。
  - 速さは |I| で決める。測定した電流の最大を I_max として、v = 20 + 100 × clamp(log10(|I| / I_min) / log10(I_max / I_min), 0, 1) px/s(I_min = max(1 µA, I_max × 1e-3))。I_min 未満の区間は止めて、薄くする(`.flow-seg.idle`)。
  - `setTime(t)` で、その時刻の電流に合わせて向き・速さを変える。区間の電流は T65 の `wireFlows` を、測定のたびに 60 時刻ぶん先に求めて持っておく。60 時刻の決め方は、観測時間を等分し、最初と最後を含める。`setTime` は最も近い時刻の値を使う。
- 演出とのつなぎ(`measureController`)
  - 今の `.powered`(配線全体を同じ向きに流す CSS)をやめ、`flowLayer` に替える。
  - 掃引の間は、輝点の時刻に合わせて `setTime` する。
  - 掃引のあとも、測定した盤面と今の盤面が同じ(`measureStatus` が `'fresh'`)の間は、最後の時刻の流れを流し続ける。盤面が変わる・テスターをオンにする・面を出ると止める。
  - 結果シートを出している間も流れていてよい(盤の上は見える)。
- `prefers-reduced-motion` では動かさず、区間の中ほどに向きの矢印(`.flow-arrow`、小さな ▶)を置く。|I| が I_min 未満の区間には矢印を出さない。
- 面 1 の想定解(電池を OUT につないだだけ)では電流が 0 なので流れない。これは正しい(OUT は電圧を測るだけ)。T62 の電池のカードの points の最後に「OUT は電圧を測るだけで、電流は流れない」を足す。
- architecture.md の 8.5(演出の説明)と 10 の「電流のアニメーションと音はフェーズ 4」を書き換える。

## 受け入れ基準
- [ ] 面 2 の想定解で出力すると、電池の + から抵抗を通って GND へ向かう向きに破線が流れる(配線を逆向きに引き直しても向きが変わらない)
- [ ] 面 8 の想定解で、交流の正の半分の間だけ流れ、負の半分の間は止まる(ダイオードが止める)
- [ ] 面 17 の想定解で、スイッチが切れたあと、インダクタとダイオードの輪に流れる
- [ ] 面 1 の想定解では流れない
- [ ] 375×812 で演出がもたつかない(60 時刻の前計算を含めて、出力を押してから演出が始まるまで 100 ms 以内を目安に。開発用の console の時間で確かめ、実測を実装メモに書く)
- [ ] `npm run check` が成功する

## 対象外
- 電流の大きさを数値で出すこと(テスターは電圧のまま)

## 実装メモ
- `show(frames, durationS)` に変更(spec の `show(segments, view)` は、60 時刻の前計算を渡すため)。前計算は `ui/board/flowModel.ts` の `flowFrames`(固定部品込み)。`.powered` は盤の道具を隠す用に残し、配線の破線 CSS は廃止。
- 破線は配線と同系色で見えないため、白(`--flow`)に。`renderBoard` が層を消すので、fresh のままなら `refresh` が `reattach()`。`playScope` に `onProgress` を追加。テスターオンは play.ts が `stopFlow()`(399 行のまま)。
- 前計算 2〜4 ms(開発 console `[flow]`、デスクトップ。375 幅エミュレーション)。ブラウザペインの rAF は約 3 fps で、実時間の動きは確かめられず、`flowFrames` の出力と dashoffset の符号で向きを確認。

