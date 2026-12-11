# T56: 配線の掃除(長さ 0・重なった配線で詰まない)

## 目的
配線のついた部品を動かす・回すと、配線の端点もいっしょに動く。そのとき配線の両端が同じ点に来る(長さ 0)と、`validateBoard` が「配線の長さが 0 です」を出して「出力」が押せなくなる。長さ 0 の配線はタップでも選べないので、プレイヤーは消せずに詰む。**動かした結果できた長さ 0・同じ 2 点を結ぶ配線を自動で消し、保存済みの盤面も読み込むときに掃除する**。

## 読むもの
- `docs/architecture.md` の 5.2・5.4・7・7.1
- `src/board/model.ts`(`movePart` `rotatePart` `followTerminals` `validateBoard`)、`src/game/save.ts`(`parseSave` の盤面の検証)、`src/game/progress.ts`(`fitBoardToInventory`)、`src/ui/state.ts`(`gotoStage` の復元)

## 作るもの
- `model.ts` に `normalizeWires(board): BoardState`(純粋)。
  - 長さ 0 の配線を消す。
  - 同じ 2 点を結ぶ配線(逆向きも)は最初の 1 本だけ残す。
  - 何も消さなければ同じ参照を返す。
- `movePart` と `rotatePart` は、`followTerminals` のあとに `normalizeWires` を通す。
- 前回の盤面を復元するとき(`gotoStage` → `fitBoardToInventory` のあと)にも `normalizeWires` を通す。
- `parseSave`: `lastBoard` に長さ 0・重複の配線があっても、セーブ全体を不正にしない。読み込むときに `normalizeWires` で掃除して受け入れる。今それで拒否しているなら直す。今のユーザーのセーブに、詰んだ盤面が残っている可能性があるため。
- `validateBoard` の「長さ 0」「重なり」の検査は残す(ほかの経路から来た盤面の安全網)。
- architecture.md の 5.2・5.4・7.1 に書き足す。

## 受け入れ基準
- [ ] 部品 A の端子から 2 マス右の空いた点へ配線を引き、A を 2 マス右へ動かして端子がその点に重なっても、「出力」が押せる(テスト: `movePart` の結果に長さ 0 の配線が残らない)
- [ ] 回して端子が別の配線の端点に重なり、同じ 2 点を結ぶ配線が 2 本になる場合も 1 本になる(テスト)
- [ ] 長さ 0 の配線を含む `lastBoard` のセーブを読み込むと、セーブが初期化されず、掃除した盤面で面に入れる(テスト)
- [ ] 元に戻す・やり直すで、動かす前の盤面(消えた配線を含む)に戻れる
- [ ] `npm run check` が成功する

## 対象外
- 斜めになった配線を L 字に直すこと(斜めの配線は今も読める・つながる)

## 実装メモ
- `normalizeWires` を `model.ts` に追加し、`movePart`/`rotatePart`・`parseSave`(parseBoard)・`gotoStage` で通す。
- `parseSave` は元から長さ 0 の配線を拒否していなかった(形だけ検証)ので、掃除だけ足した。
- 純ロジックのみの変更のため、ブラウザでの目視確認は省略(テストで確認)。
