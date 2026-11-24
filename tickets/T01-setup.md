# T01: プロジェクトの土台

## 目的
TypeScript + Vite + Vitest の空のプロジェクトを作り、以降のチケットが `npm run check` で検証できる状態にする。

## 読むもの
- `docs/architecture.md` の 1(技術スタック)・2(ディレクトリ構成)・9(開発コマンド)

## 作るもの
- `git init`(まだなら)と `.gitignore`(`node_modules/`、`dist/`、`.DS_Store`)
- `package.json`
  - `"name": "circuit-puzzle"`、`"private": true`、`"type": "module"`
  - scripts: `dev`(vite)、`build`(`tsc --noEmit && vite build`)、`preview`(vite preview)、`test`(`vitest run`)、`check`(`tsc --noEmit && vitest run`)
  - devDependencies: `vite`、`typescript`、`vitest` のみ。`npm install -D` で現行の安定版を入れる
- `tsconfig.json`: `strict: true`、`target: ES2022`、`module: ESNext`、`moduleResolution: bundler`、`resolveJsonModule: true`、`isolatedModules: true`、`noEmit: true`、`lib: ["ES2022", "DOM", "DOM.Iterable"]`、`types: ["vite/client"]`、`include: ["src"]`
- `vite.config.ts`: Vitest の設定を含める(`test.environment: 'node'`、`test.passWithNoTests: true`)。`base: './'`(静的ホスティングのどこに置いても動くように)
- `index.html`: `lang="ja"`、`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`、`<div id="app"></div>`、`src/main.ts` を読む
- `src/main.ts`: `#app` に「回路パズル」と表示するだけ
- 空のディレクトリは作らなくてよい

`.claude/launch.json`(開発サーバの設定)はすでにある。消さないこと。

## 受け入れ基準
- [ ] `npm run check` が成功する
- [ ] `npm run build` が成功し、`dist/index.html` ができる
- [ ] プレビュー(`.claude/launch.json` の `dev`)で「回路パズル」と表示される
- [ ] 最初のコミットに `node_modules` と `dist` が含まれていない

## 対象外
- ESLint・Prettier の導入
- 画面のデザイン(T09)

## 実装メモ
- 入ったバージョン: vite 8.3.8 / typescript 7.0.2 / vitest 5.1.1(`npm install -D` の現行安定版)。
- `vite.config.ts` は `vitest/config` の `defineConfig` を使い、Vite と Vitest の設定を 1 ファイルにまとめた。
- テストがまだ無いので `passWithNoTests: true` で `npm run check` が通る。T02 以降でテストを置けば自然に実行される。
- `index.html` に `<title>回路パズル</title>` を足した(チケットに明記なし)。
