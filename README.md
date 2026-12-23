# circuit-puzzle

目標の波形と同じ出力を、手持ちの素子で回路を組んで作るブラウザ向けパズルゲームです。全 145 面(と実験室・自作の問題)を、電池・抵抗・スイッチ・コンデンサ・ダイオード・トランジスタ・オペアンプ・論理ゲートなどを配線して解きます。実験室には、波形・XY・スペクトル・周波数特性のグラフとカーソル・自動測定、雑音の信号源と熱雑音があります。部品が焼ける様子や熱い部品は、再生の時刻に合わせて盤とグラフに出ます。「学ぶ」タブでは、中学の理科の電流と電圧・オームの法則から、文・選ぶ・動かす・組むのカードで第 1 章(8 単元)と第 2 章(スイッチとコンデンサ、4 単元。波形の図つき)を学べ、面のヒントや見出しからも関係する単元へ行けます。TypeScript + Vite + Vitest で、UI のフレームワークは使っていません。

## 必要なもの

- Node.js 20.19 以上(開発は Node 26 で確認)
- ランタイム依存はなく、devDependencies は `vite` `typescript` `vitest` のみ

## コマンド

```bash
npm install        # 依存を入れる
npm run dev        # 開発サーバ(http://localhost:5173)
npm run check      # 型チェック + テスト(変更後はこれが通ること)
npm run build      # 型チェック + 本番ビルド(dist/ に出力)
npm run preview    # dist/ をローカルで確認する
```

## 公開

`npm run build` でできる `dist/` を、そのまま静的ホスティングに置けば動きます。アセットは相対パス(`base: './'`)なので、サブディレクトリに置いても動きます。サーバ側の処理は要りません。セーブはブラウザの localStorage に保存されます。

## ディレクトリ構成

```
src/
  sim/      回路シミュレータ(MNA + 後退オイラー法)
  judge/    波形の判定と星
  board/    盤面モデル・ネットリスト変換
  stages/   ステージ定義(data/stage01.json … stage133.json)・評価
  game/     進行・経済・セーブ
  ui/       画面(DOM を触るのはここだけ)
  e2e/      DOM なしの通しテスト(全面の想定解で進行を再現)
  main.ts
docs/       設計書(spec.md)とアーキテクチャ(architecture.md と節ごとの arch/)
tickets/    実装チケット
```

`sim` `judge` `board` `stages` `game` は DOM に触れない純粋なロジックで、テストは対象ファイルの隣の `*.test.ts` にあります。型・規約の詳細は [docs/architecture.md](docs/architecture.md)、何を作るかは [docs/spec.md](docs/spec.md) を参照してください。

## 開発の進め方

1 セッション = 1 チケットで進めます。チケットは [tickets/README.md](tickets/README.md) に一覧があり、手順と規約は [CLAUDE.md](CLAUDE.md) にあります。

## デバッグ入口

開発サーバ(`npm run dev`)では、ブラウザの console から `window.__cp` が使えます(`goto` / `loadReference` / `getState` / `addCoins` / `resetSave`)。本番ビルドには含まれません。
