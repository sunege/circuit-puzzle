# T27: 大きいファイルの分割

## 目的
CLAUDE.md の「1 ファイル 400 行まで」を超えているファイルがある。フェーズ 3.6 で UI を大きく変える前に分けておき、後続のチケットが読む量と衝突を減らす。**振る舞いは一切変えない。**

## 読むもの
- `docs/architecture.md` の 2(ディレクトリ構成)・8.1・8.3・8.4・8.10
- `src/ui/styles.css`(1577 行)、`src/ui/board/interaction.ts`(610 行)、`src/main.ts`(CSS の読み込み方)

## 作るもの
- **CSS の分割**
  - `src/ui/styles.css` を `src/ui/styles/` の下の複数ファイルに分ける。分け方の目安:
    - `base.css`(`:root` の変数・暗い配色・`#app`・`.btn` などの共通部品)
    - `play.css`(ヘッダー・目標・盤・グラフ・トレイ・操作パネル)
    - `board.css`(盤の svg の中: 部品・配線・マーカー・接続点・テスター)
    - `graph.css`(グラフ・オシロスコープの演出)
    - `sheet.css`(シート・ダイアログ・結果・想定解)
    - `screens.css`(ステージ選択・ショップ)
  - どれも 400 行以内。読み込みは 1 か所(`src/ui/styles/index.css` で `@import` するか、`main.ts` で順に import する。どちらでもよい)。
  - **詳細度と順序を変えない**。元のファイルの上から順に切り出し、規則の並びを入れ替えない(後勝ちの上書きが壊れるため)。
- **interaction.ts の分割**
  - `src/ui/board/interaction.ts` を、責務ごとに 400 行以内のファイルへ分ける。例:
    - `interaction.ts`(`createBoardInteraction` と公開の型。各部品を組み立てるだけ)
    - `gesture.ts`(ポインタの押下・移動・離す、パン・自動パン・2 本目の指)
    - `selection.ts`(選択・操作パネル・キー操作)
    - `testerMode.ts`(テスターのピンと吹き出し)
    - `overlay.ts`(選択の枠・影・配線のプレビューの重ね描き)
  - 外から使う関数と型(`createBoardInteraction`・`BoardInteraction`・`InteractionOptions` など)の名前と形は変えない。`play.ts` などの呼び出し側は import 先が同じなら触らない。
- architecture.md の 2 と 8.x のファイル名の記述を新しい構成に合わせる。

## 受け入れ基準
- [ ] `src/` の `.ts` と `.css` に 400 行を超えるファイルがない(`wc -l` で確認。テストファイルは除く)
- [ ] `npm run check` と `npm run build` が成功する
- [ ] ブラウザのプレビュー(375×812)で、面 1 の配置・配線・回転・削除・テスター・出力・クリアが分割前と同じに動き、見た目も変わらない
- [ ] 暗い配色(`prefers-color-scheme: dark`)でも見た目が変わらない

## 対象外
- 振る舞いや見た目の変更(次のチケットから)
- テストの書き直し(import 先が変わる分の修正だけ)

## 実装メモ
- CSS は元の順のまま 7 つに連続で切り出した(`styles/index.css` が `@import`)。主題が交互に出てくるため、案の 6 分類に `layout.css`・`panels.css` を足し、各ファイルの先頭に中身を書いた。`npm run build` の CSS は分割前とバイト単位で同一。
- interaction.ts は `context.ts`(共有状態 `InteractionCtx`)を介して `gesture` / `selection` / `testerMode` / `overlay` に分けた。公開の型・関数は変えていない。keydown の登録が svg のポインタ登録の後になったが、種類の違うイベントなので影響はない。
- 後続へ: CSS の規則を足すときは、上書きしたい規則より後ろのファイルに置く。`.header` の詰めなど同じセレクタが複数ファイルにまたがるので、grep で探す。
- 確認中に気づいた既存の振る舞い: 部品を回すと、つながった配線の端も端子と一緒に動く(斜めの配線ができる)。T27 では変えていない。
