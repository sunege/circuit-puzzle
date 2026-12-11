# T09: アプリの骨格と画面構成

## 目的
画面遷移・状態ストア・スマホ縦画面のレイアウトを作る。中身(盤面・グラフ)は後続チケットで入れるので、ここでは枠だけ。

## 読むもの
- `docs/architecture.md` の 8(UI)
- `docs/spec.md` の「UI/UX」
- `src/stages/index.ts`、`src/stages/types.ts`、`src/board/model.ts`(型と公開関数だけ)

## 作るもの
- `src/ui/styles.css`
  - 色・余白・角丸・文字サイズを `:root` の CSS 変数で定義し、`@media (prefers-color-scheme: dark)` で暗い配色を上書きする
  - `body` に背景色を明示。タップできる要素は最小 44 px
- `src/ui/store.ts`: `createStore<T>(initial)` → `{ getState, setState(updater), subscribe(listener) → unsubscribe }`
- `src/ui/app.ts`: 画面の切り替え。状態 `screen: 'stageSelect' | 'play' | 'shop'`。各画面モジュールは `mount(root, store) → unmount` の形にする
- `src/ui/screens/stageSelect.ts`: 10 面の一覧(番号・title)。フェーズ 2 の間は全面を遊べる状態で表示。タップで play へ
- `src/ui/screens/play.ts`: レイアウトの枠
  - ヘッダー: 戻る(一覧へ)、面の番号と title、元に戻す/やり直す/全消去のボタン(押しても何もしない。T12 でつなぐ)
  - 盤面エリア(残りの高さをすべて使う)、グラフエリア(折りたたみボタン付き。開いた状態で画面の約 30%)、部品トレイ(下端に固定)
  - 目標文 `stage.goal` を盤面の上に 1 行で表示
- `src/ui/screens/shop.ts`: 「ショップ(準備中)」と戻るボタンだけ(T16 で作る)
- プレイ中の状態: `{ stageId, history }`(`history` は `src/board/history.ts`。中身は `withFixedParts` で固定部品を入れた盤面)
- `src/main.ts`: `#app` にアプリを起動する
- 開発時だけ `window.__cp = { goto(stageId), getState() }` を出す(`import.meta.env.DEV` で囲み、型は `declare global` で付ける)

## 受け入れ基準
- [ ] プレビューを 375×812(mobile)で開き、一覧 → 面 1 → 戻る が動く。スクリーンショットで確認する
- [ ] play 画面で、ヘッダー・目標文・盤面エリア・グラフエリア・トレイが縦に並び、横スクロールが出ない。グラフを折りたたむと盤面が広がる
- [ ] 1280×800 のデスクトップ幅では、幅 520 px の列が中央に寄る
- [ ] 暗い配色(prefers-color-scheme: dark)でも文字が読める
- [ ] `store.ts` に購読・解除のテストがある
- [ ] `npm run check` と `npm run build` が成功する

## 対象外
- 盤面の描画(T10)、配置(T11)、配線と元に戻す(T12)、グラフ(T13)
- 星・ロック・コインの表示(T16)

## 実装メモ
- 状態は `{ screen, play: PlayState | null }`。画面の作り直しは `screen` / `play.stageId` が変わったときだけで、`history` の更新では起きない(盤面の再描画は後続が `subscribe` で行う)。
- 一覧にヘッダー右のショップ導線を足した(shop 画面に行けるようにするため)。部品トレイは文字だけの枠で、中身は T11。
- 追加ファイル: `src/ui/state.ts`(型と遷移関数)、`src/ui/dom.ts`(要素ヘルパ)。詳細は architecture.md 8.1。
- プレビューで確認: 375×812 で一覧→面 1→戻る、グラフ折りたたみで盤面 370→614 px、1280 幅で #app が 520 px 中央、横スクロールなし、ライト/ダークとも可読。
