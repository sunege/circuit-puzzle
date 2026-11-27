# T71: スイッチの開け閉めを回路図に見せる

## 目的
スイッチの記号は描いたまま変わらず、出力の再生中に閉じても、切替スイッチが切り替わっても、回路図には出ない。**記号の開け閉め・切り替えを、そのときの状態で描く**。

## 読むもの
- `docs/architecture.md` の 8.2(`symbols.ts` `render.ts`)・8.5(演出の時刻)・T66 の `flowLayer`(演出の時刻の受け渡し)・T70 の `partSwitchEvents`
- `src/ui/board/symbols.ts`、`src/ui/board/render.ts`、`src/ui/board/flowLayer.ts`、`src/ui/screens/measureController.ts`、`src/board/netlist.ts`(`partSwitchEvents`)

## 作るもの
- `symbolShapes(type, params?, rot?, state?)` に `state?: { closed?: boolean; to?: 'a' | 'b' }` を足す。
  - スイッチ: 開は今の記号。閉は可動の線を b の端子まで倒した記号。
  - 切替スイッチ: a 側か b 側へ倒した記号(今の記号がどちらかを確かめ、もう片方を足す)。
  - トレイのアイコン・ドラッグ中の影は `state` なし(今のまま)。
- 純粋な `switchStateAt(part, ctx, t)`(`board/` に置く): `partSwitchEvents` から時刻 t の状態を返す。3.2 の約束どおり、t + 1e-9 以下のイベントを適用する。
- いつ・どの状態で描くか
  - **ふだん(編集中)**: t = 0 の状態。時刻を決められる面では、最初の状態の設定がそのまま見える。
  - **出力の演出中**: 輝点の時刻 t の状態。T66 と同じ時刻の受け渡しを使い、状態が変わったスイッチだけ描き直す。
  - **演出のあと、測定した盤面のまま(`'fresh'`)の間**: 観測時間の最後の状態。盤が変わったら t = 0 に戻す。
- 記号の切り替えで値の文字・鍵の位置が動かないこと(`layoutAnnotations` は状態によらない)。
- テスト: `switchStateAt` の境目(イベントの時刻ちょうど・1e-9 の手前)。面 5 の想定解で t = 0.5 は開・t = 1.5 は閉。
- architecture.md の 8.2・8.5 に書き足す。

## 受け入れ基準
- [ ] 面 5 の想定解で出力すると、輝点が 1 秒を過ぎたところでスイッチの記号が閉じ、演出のあとも閉じたまま。部品を動かすと開いた記号に戻る
- [ ] 面 7 の想定解で、2 秒で切替スイッチが下側に倒れる
- [ ] 時刻を決められる面(T70)で「最初: 閉」にすると、編集中の記号が閉じて見える
- [ ] `prefers-reduced-motion` でも最後の状態の記号になる
- [ ] `npm run check` が成功する

## 対象外
- 記号のアニメーション(倒れる動き)。状態の切り替えだけでよい

## 実装メモ
- `switchStateAt` は `board/switchState.ts`、時刻の保持と差分の描き直しは `screens/switchSymbols.ts`(`createSwitchClock`)。`renderBoard` に第 6 引数 `switchAt`、`updateSwitchSymbols` を追加。
- 時刻の通知は `measureController` の `onSwitchTime`。`refresh` が fresh なら観測時間の最後・それ以外は 0 を通知し、`draw` も `measuredBoard()` との一致で決める(盤が変わると 0)。
- 面 5(閉)・面 7(上→下)を実画面で確認(想定解を出力。掃引中に変わり、終了後も保持、部品を足すと開に戻る)。時刻を決められる面の最初「閉」は `switchStateAt` のテストで確認。
- 後続(T72): 実験室で同じ `createSwitchClock` と `onSwitchTime` が使える。記号のアニメーションは未実装(状態の切り替えのみ)。
