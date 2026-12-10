# T289: つまみをつかんでいる間は盤の評価を休む

## 目的
ゲート 62 の指摘「つまみを動かしたときのカクつき」。音は Worker で計算しているので途切れていないが、画面のスレッドで、つまみを 1 段動かすたびに盤全体の評価(観測 0.5 s 分。グラフ・警告・LED の光のため)が走り、その間スライダーが止まる。管理者の実測(PC 幅、回路例 3「フルセットのシンセ」)では評価 1 回が約 200 ms で、5 段動かすのに約 3 秒かかった。つまみをつかんでいる間は評価を休み、離したときに 1 回だけ評価する。仕様は `docs/spec.md` の「シンセのキット(フェーズ 3.58)」の「鍵盤のパネル」の「つまみをつかんでいる間」。

## 読むもの
- `docs/spec.md` の「シンセのキット(フェーズ 3.58)」の「鍵盤のパネル」
- `docs/arch/ui-lab-learn.md` の 8.14 の「鍵盤のパネル」、play 画面の評価の予約(`evalScheduler`)が書いてある節(`grep -n "evalScheduler" docs/arch/*.md`)
- `src/ui/screens/evalScheduler.ts`・`evalScheduler.test.ts`・`src/ui/screens/livePanelControls.ts`・`src/ui/screens/livePanel.ts`
- `src/ui/screens/play.ts` の `createEvalScheduler` と `createLivePanel` を呼ぶ所(ファイルは 390 行。400 行を超えないように)

## 作るもの
- `createEvalScheduler` に、評価を休ませる口を足す。例: `hold(on: boolean): void`。休んでいる間の `schedule(board)` は最新の盤だけを覚えて評価しない。`hold(false)` で、覚えた盤があれば次のフレームで 1 回評価する(なければ何もしない)。`evaluateNow`・`peek`(「出力」を押したときなど)は休んでいても今どおり評価する。
- 鍵盤のパネルのつまみ(`livePanelControls.ts`)が、つかんだとき(pointerdown)に休ませ、離したとき(pointerup・pointercancel)に戻す。キーボードの矢印でスライダーを動かしたとき(pointer なし)は、最後の入力から 200 ms たったら 1 回評価する(休ませて、200 ms 入力がなければ戻す)。パネルを消す(`destroy`)ときは必ず戻す。
- 口の受け渡しは `createLivePanel` の options に足す(例: `onKnobDrag(on: boolean)`)。play.ts がそれを `evals.hold` につなぐ。
- 音(`livePlayer.update`)は今どおり、つまみの 1 段ごとにすぐ渡す。盤の絵の再描画もそのまま。
- 評価を休んでもまだカクつく(つまみの `input` 1 回の処理に 50 ms 以上かかる)なら、何に時間がかかっているかを測って実装メモに書く。直すのが小さければ直してよい(盤の再描画など)。大きければ書くだけにして止める。
- `docs/arch/` の `evalScheduler` の節とパネルの節に、休ませる口を書き足す(今の状態だけを短く)。

## テスト
- `evalScheduler.test.ts`(今のテストの差し替え用の `evaluate`・`raf` を使う):
  - `hold(true)` の後に `schedule` を 3 回呼んでも評価しない。`hold(false)` で、最後の盤を 1 回だけ評価する。
  - 休んでいない盤を 1 度も渡さずに `hold(true)` → `hold(false)` としても評価しない。
  - 休んでいる間も `evaluateNow` は評価する。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(PC 幅 1366×768)で回路例 3「フルセットのシンセ」を開き、つまみ 1 をつかんで動かしている間はコンソールに `[eval]` が出ず、離すと 1 回だけ出る。つまみの `input` 1 回の処理(イベントから次のフレームまで)が 50 ms 未満(測り方と値を実装メモに)
- [ ] 離したあと、グラフ・警告が今の盤の評価に戻る
- [ ] 部品の値の調整のスライダーなど、パネルの外の操作の評価は今のまま
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 評価そのものを Worker へ移すこと・評価を速くすること
- パネルの置き場所(T290)

## 実装メモ
- `createEvalScheduler.hold(on)` を足し、つまみ(`livePanelControls.ts`)の pointerdown〜pointerup/cancel と、矢印キー(最後の入力から 200 ms)で休ませる。つなぎは `onKnobDrag`(livePanel → play.ts の `evals.hold`)。`destroy` で必ず戻す。
- 実測(dev、PC 幅 1366×768、回路例 3): JS でつまみ 2 を pointerdown → 5 段 input → pointerup。ドラッグ中の `[eval]` は 0 回、離した後 1 回(約 200 ms)。input からの次のフレームまでは 7〜17 ms(最大 34 ms)で 50 ms 未満。キー入力 4 回(60 ms 間隔)も最後の 200 ms 後に 1 回だけ。
- 実機のマウスでの操作ではなく、合成した PointerEvent・input イベントでの測定。1 度だけ、同じ手順でキー入力の評価が 0 回になることがあったが、リロード後は 3 回続けて再現せず原因は不明(コードの上では評価が漏れる道は見つからなかった)。
