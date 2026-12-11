# T80: 面の中からショップへ行き、そのまま戻る

## 目的
面の中から直接ショップへ行けないので、素子を売るには一覧まで戻る必要がある。ヘッダーのコインの表示を押すとショップが開き、戻るボタンで**同じ盤面・同じ元に戻すの履歴のまま**面に戻れるようにする。

## 読むもの
- `docs/architecture.md` の 8.1(`AppState`・`app.ts` の作り直しの条件)・8.7(ショップと手持ち・`shopFrom`・`sellableCount`)
- `src/ui/state.ts`(`gotoShop`・`leaveShop`・`gotoStage`)、`src/ui/app.ts`、`src/ui/coins.ts`(`createCoinChip`)、`src/ui/screens/play.ts`(ヘッダー・結果シートの `onShop`)、`src/ui/screens/shop.ts`、`src/ui/trayModel.ts`(`sellableCount`)

## 作るもの
- **入口**: play のヘッダーのコインの表示をボタンにする(`button.coin-chip`。見た目は今のチップのまま、押せることが分かるよう右に小さな「›」か、ホバー・押した色を付ける。`aria-label`「ショップを開く(N コイン)」)。押すと `gotoShop(store, stageId)`。
  - 測定の演出中(ヘッダーが `inert`)は押せない(今のしくみのまま)。
  - 実験室でも同じ。
  - 結果シートの「ショップへ」も同じ経路にする。
- **盤面と履歴を残す**: `gotoShop(store, from)` は、面から来たとき `play` を消さずに残す(`screen: 'shop'`、`play` はそのまま、`shopFrom: from`)。`leaveShop` は、`play` があり `play.stageId === shopFrom` なら `screen: 'play'` に戻すだけにする(`gotoStage` を通さない)。そのとき `granted` は `{}` にする(支給のトーストをもう一度出さない)。`play` がない(一覧から来た)なら今までどおり。
  - 一覧へ戻る(`gotoStageSelect`)・別の面へ行くときは今までどおり `play` を消す。
  - `app.ts` は `screen` が変わると画面を作り直すので、戻ると play 画面は作り直しになるが、盤面と履歴は `play.history` から復元される。グラフの測定結果(`measureController` の中の状態)は消えてよい(盤面の保存は今までどおり)。
- **ショップで売れる数**: 面から来たときは、今の盤面(`play.history.present`)に置いてある品物を売れないようにする。売れる数 = `sellableCount(save, board, key)`。手持ちの欄の「売る」は 0 なら押せず、チップに「盤上 N」と添える。一覧から来たときは今までどおり。
- **戻るボタンの文言**: 面から来たときは、ヘッダーの ← に `aria-label`「面 N に戻る」(表示の番号。実験室は「実験室に戻る」)。
- テスト(`state.ts` は DOM に触れないので node 環境で書ける): 面で部品を置いて履歴を 2 件積み → `gotoShop` → `leaveShop` で、`history` が同じ参照で戻り `granted` が `{}`。一覧から来たときは一覧へ。面から来て盤上に 1 個ある品物を 1 個しか持っていなければ、売れる数が 0。
- architecture.md の 8.1・8.7 を書き換え、10「第 5 回の改善」の T80 を「実装済み」にする。

## 受け入れ基準
- [ ] 面で部品を置いて配線し、コインを押してショップへ → ← で戻ると、盤面がそのままで、元に戻すで置いた操作を順に戻せる
- [ ] ショップで買った品物が、戻った面のトレイにすぐ出る
- [ ] 盤に置いている品物は、手持ちがそれだけなら売れない
- [ ] 一覧から開いたショップは、今までどおり一覧へ戻る
- [ ] 375×812 と 1280×800 でヘッダーが崩れない(コインのボタンが 44 px の高さを保つ)
- [ ] `npm run check` が成功する

## 対象外
- ショップの画面の作り直し
- 測定結果(グラフの線)をショップの行き来で残すこと

## 実装メモ
- `gotoShop` は `from === play.stageId` のとき `play` を残す。`leaveShop` は `screen: 'play'` に戻すだけ(`granted` は `{}`)。`createCoinChip(coins, onClick?)` で onClick があればボタン。
- ショップは `play` があれば `sellableCount` で売れる数を絞り、手持ちのチップに「盤上 N」、−/＋ の下に「盤上の N 個は売れません」。戻るボタンの `aria-label` は「面 N に戻る」。
- 逸脱: T79 の取りこぼしで、ショップの種類のタブ・値の格子が `debugUnlockAll` を見ず鍵のままだったので、`shop.ts` の `typeOpen` で全開放を反映した。
- プレビューで確認: 面 3 で部品を置く→コイン→購入→← で同じ履歴(参照一致)に戻り、元に戻すが効く。トレイに買った品物がすぐ出る。375×812・1280×800 でコインのボタンは高さ 44 px。
