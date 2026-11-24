# T18: 全面の通しテストと仕上げ

## 目的
フェーズ 3 のゲートを自動テストで固める: 初期データから報酬だけで面 1〜10 を想定解でクリアでき、抜け道が通らない。合わせて開発者向けの README を整える。

## 読むもの
- `docs/spec.md` の「開発ロードマップ」のゲート 3
- `docs/architecture.md` の 6・7
- `src/game/progress.ts`、`src/stages/evaluate.ts`、`src/stages/index.ts`、`src/stages/stages.test.ts`(抜け道テストの確認)

## 作るもの
- `src/e2e/playthrough.test.ts`(DOM なし。game と stages のモジュールだけで進行を再現する)
  - 初期データから始め、面 1〜10 を順に: `canPlay` を確認 → `enterStage` → 想定解に必要な個数が `placeableCount` で足りなければ、足りない分だけ `buy`(コインが足りなければテスト失敗)→ 想定解 + 固定部品を `evaluateBoard` → passed を確認 → `applyClear`
  - 最後に、全面クリア済み・コインが 0 以上・不要な購入をしていないこと(買った数 = 足りなかった数)を確認
  - 星 1 つ分の報酬しか入らない場合(コスト・精度の星を取らない想定)でも詰まないことを、報酬の計算を変えた 2 回目の進行で確かめる
- 抜け道テストが stages.test.ts に面 2・3・5〜10 すべてそろっているか確認し、足りなければ足す
- `README.md`(リポジトリ直下): 概要、必要な Node のバージョン、`npm install` / `npm run dev` / `npm run check` / `npm run build`、ディレクトリ構成の要約(詳しくは docs/architecture.md)、チケットの進め方(詳しくは CLAUDE.md)、`dist/` を静的ホスティングに置けば動くこと
- 仕上げ
  - `npm run build` の `dist/` を `npm run preview` で開き、面 1 が遊べることを確かめる(相対パスで動くこと)
  - console にエラーや警告が出ていないか、面 1〜10 を `__cp.loadReference` で回して確かめる。出ていれば直す
  - 本番ビルドに `window.__cp` が含まれていないことを確かめる

## 受け入れ基準
- [ ] `src/e2e/playthrough.test.ts` が通る(**ゲート 3**)
- [ ] 抜け道テストが面 2・3・5〜10 にそろっている
- [ ] `npm run check` と `npm run build` が成功し、`npm run preview` で面 1 が遊べる
- [ ] 報告に、ユーザーがスマホで確かめるためのチェックリスト(面 1〜10 の通しプレイ、ショップ、再読み込み後のセーブ、暗い配色)を書く

## 対象外
- 公開作業(静的ホスティングへのデプロイ)。ユーザーが行う
- チュートリアル・音・演出(フェーズ 4)

## 実装メモ
- `src/e2e/playthrough.test.ts`: 初期データから面 1〜10 を想定解で通す。足りない素子は `buy`(コイン不足なら失敗)。星を全部取る進行と、クリアの星だけの進行の 2 通りとも詰まらない。
- 抜け道テストは面 2・3・5〜10 にすでにそろっていたので追加なし。`window.__cp` は `import.meta.env.DEV` ガード済みで、`dist/` に含まれないことを確認。
- `.claude/launch.json` に `preview`(4173)を追加。`dist/` を開いて面 1 が遊べること、面 1〜10 の `loadReference` で console にエラー・警告がないことを確認。
- `README.md` を追加。Node は vite 8 の要件に合わせて 20.19 以上と書いた。
