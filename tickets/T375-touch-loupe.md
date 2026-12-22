# T375: 指のドラッグの拡大鏡とガイド線

## 目的
指で配線や部品を動かすとき、指の下に隠れる置き先を、画面の上の拡大鏡と、盤の端まで伸びるガイド線で見せる。

## 読むもの
- `docs/spec/3.74-touch-small-screen.md` の 2 節
- `docs/spec/3.74-proto/proto.patch` の `loupe.ts`・`touchAid.ts`・`interaction.ts` の分(粗い試作)
- `src/ui/board/interaction.ts` の `render`、`gesture.ts`、`trayDrag.ts`、`overlay.ts` の `wirePlan`、`context.ts`
- `src/ui/trayButton.ts` の `pointerdown`〜`pointercancel`
- `docs/arch/ui-edit.md` の `board/interaction.ts` の段落

## 作るもの
- `src/ui/board/touchAid.ts`: 状態から「拡大鏡に入れる範囲」と「ガイド線の行・列」を決める純粋な関数とテスト(配線・置けない位置の部品・動かしている部品・タグ・対象外は null)
- `src/ui/board/loupe.ts`: 窓の位置と倍率を決める純粋な関数とテスト、窓の表示。盤の絵の複製は 1 フレームに 1 回まで
- `interaction.ts` でつなぐ。指かどうかは `pointerType` で見る。トレイからのドラッグは盤の外で始まるので、そこも分かるようにする
- ガイド線の class と拡大鏡の CSS

## 気をつけること
- 拡大鏡は `pointer-events: none`。シートやダイアログより下、ヘッダーより上
- 値のスライダー・回転でも仮の盤面(`ctx.override`)を使う。位置が変わっていないものは対象にしない
- 自動パンの間も、置き先に合わせて動く
- 画面を離れたら窓とイベントを片づける
- プレビューのクリックはマウスで届く。確かめるときは `pointerType: 'touch'` の `PointerEvent` を流す(作ったイベントでは `setPointerCapture` が例外になるので、ページで一時的に空の関数に置き換える)

## 受け入れ基準
- [ ] `npm run check` が通る。テスト: 窓は指が離れていれば上端で指の真上、近ければ左右の反対側、画面の外に出ない。部品の枠が窓に入る倍率
- [ ] プレビュー 375×667、id 113(ステージ 133): 配線・部品の移動・トレイからの配置・OUT の移動で、置き先が拡大鏡に見える(スクショは配線の 1 枚だけ)
- [ ] 置けない位置では拡大鏡の中も赤い。離す・取り消す・2 本目の指で、拡大鏡とガイド線が残らない
- [ ] マウスのドラッグでは何も出ない
- [ ] id 111(ステージ 132)で、複製にかかる時間を測って実装メモに書く

## 対象外
- 範囲選択・消しゴム・まとめて動かすときの拡大鏡、タップだけの配線

## 実装メモ
