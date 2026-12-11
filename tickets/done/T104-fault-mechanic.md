# T104: 故障の仕組み(新品に交換して直す)

## 目的
「壊れた部品が 1 つ入った回路を、テスターと電位の色で調べて直す」面のための仕組みを作る。面そのものは T105。

## 読むもの
- `docs/architecture.md` の 5.2(`BoardState`)・6(`StageDef`・固定部品)・8.3・8.9(ツールバー)・8.10(テスター)・10「第 5 回の改善」の「電位の色」「電流の札」・10「第 6 回の拡張」の「故障」
- `src/stages/types.ts`(`withStageFixtures`・`netlistContextOf`)、`src/stages/validate.ts`、`src/stages/cost.ts`、`src/board/netlist.ts`、`src/board/model.ts`、`src/stages/evaluate.ts`、`src/stages/target.ts`、`src/ui/board/interaction.ts`・`src/ui/board/fixedTap.ts`・`src/ui/board/selection.ts`・`src/ui/board/selectionToolbar.ts`・`src/ui/board/gesture.ts`、`src/ui/state.ts`、`src/game/save.ts`(`lastBoard` の読み込み)

## 作るもの
- **型**: `StageDef.fault?: { partId: string; mode: 'open' | 'short' | 'value'; value?: number }`(`partId` は固定の 2 端子の部品。value は mode が value のときだけで、その部品の候補の値)。`BoardState.repaired?: string[]`(交換した固定部品の id。空なら省く)。`validateStage` が検証する(部品がない・2 端子でない・value の抜け)。`lastBoard` の読み込みで `repaired` を残す。
- **ネットリスト**: `fault` のある面で `repaired` にその id がなければ、その部品を open → 1 GΩ の抵抗、short → 1 mΩ の抵抗、value → `value` の同じ種類の部品として作る(端子は同じ 2 点)。`netlistContextOf` に `fault` と `repaired` を渡すなど、`boardToNetlist` の外から入れる形にする(`src/board` は面を知らないため)。電流の記録の id は部品の id のまま(電流の札・配線の電流が今までどおり出る)。
- **コスト**: `boardCost` は `repaired` の部品の値段の合計を足す(固定部品は今まで 0 なので、故障の面ではこれがコストになる)。
- **想定解**: 故障の面の `reference` は `{ parts: [], wires: [], repaired: [fault.partId] }` と書く。目標は直した回路の出力になる。
- **編集できない盤**: `fault` のある面では、置く・線を引く・部品や配線を動かす・消す・範囲選択・消しゴム・電源と OUT の移動を止める(トレイは「この面は部品を置きません。テスターで調べて、壊れた部品を新品に交換します」の 1 行だけにする)。テスター・再生・電位の色・電流の札・ヒントはふつうに使える。
- **交換**: 故障の面で固定部品(電池・信号源を除く 2 端子の部品)を押すと、そばのツールバーに「🔧 新品に交換」(交換済みなら「交換済み」で無効)。押すと `repaired` に足した盤面を履歴に 1 件積む(元に戻すで戻る)。交換した部品には小さな「新」の印。
- 判定・星は今の仕組みのまま(出力が合えばクリア。コストの星は「故障の部品だけを交換」したときに取れる)。
- architecture.md の 5.2・6・8.3・8.9 を書き換え、10 の T104 を「実装済み」にする。

## テスト
- 試しの面(9 V → 4.7 kΩ → 4.7 kΩ(故障 open)→ OUT → 10 kΩ → GND、OUT は 2 つ目と 3 つ目の間): 交換前の OUT 0 V、1 つ目と 2 つ目の間 9 V。2 つ目を交換すると OUT 4.639 V(±0.01)で合格、コストの星あり。1 つ目と 2 つ目を交換すると合格でコストの星なし。1 つ目だけ交換すると不合格。
- short・value もネットリストの置き換えを確かめる。
- `validateStage` の検証エラー。`repaired` の保存の往復。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビュー(試しの面を dev 用に一時的に登録してよい。コミットしない)で、盤を編集できず、テスターで調べて交換すると直ってクリアできる
- [ ] `npm run check` が成功する

## 対象外
- 故障の面 40〜43(T105)
- 3 端子の部品の故障

## 実装メモ
- 型は `FaultDef`(`src/board/netlist.ts`、`stages/types.ts` から再エクスポート)。置き換えは `netlistContextOf(stage, board)` が未交換のときだけ `ctx.fault` を入れ、`boardToNetlist` が作る。純粋な関数は `src/stages/fault.ts`(`repairPart`・`isRepairable`・`repairableIds`・`checkFault`)、UI は `src/ui/board/repair.ts`。
- 仕様に足したこと: 電池・信号源の故障と、value で元と同じ値・候補にない値は `validateStage` が拒否。故障の面では `movableFixedPartIds`・`movableMarkerLabels` を空にして電源・OUT の移動を止めた。ヒントの「盤に置き場所を出す」も出さない。`getTarget` の referenceCost は固定部品込みの想定解で数える(既存の面の値は変わらない)。
- 「全消去」は故障の面でも押せる(固定の配線があるので履歴に変化のない 1 件が積まれる。既存の固定の配線の面と同じ挙動)。交換は戻さない。
- 400 行対策で play.ts のヘッダー(`playHeader.ts`)と合格の処理(`playPass.ts`)を切り出した(400 → 341 行)。selection.ts は 398 行、gesture.ts は 388 行。
- T105 の面は JSON に `"fault": { "partId": "r2", "mode": "open" }` と `"reference": { "parts": [], "wires": [], "repaired": ["r2"] }`、`limits: {}` で書く。試しの面は `src/stages/fault.test.ts` の `rawStage`。
