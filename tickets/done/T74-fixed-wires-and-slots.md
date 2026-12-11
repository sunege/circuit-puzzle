# T74: 固定の配線と、置き場所の印(穴埋めの面の土台)

## 目的
練習の面(T75・T76)は、**ほとんど組んである回路の 1〜2 か所だけをプレイヤーが埋める**形にする。そのために 2 つ足す。
- **固定の配線**: 今は固定部品だけで、固定の配線の仕組みがない(architecture.md 10 の T52 の記録)。
- **置き場所の印**: 埋める場所を薄い破線で示す。

## 読むもの
- `docs/architecture.md` の 5.2・5.4(`withFixedParts` `clearBoard` `movePart` の端点の追従)・6・7(`fitBoardToInventory`・セーブの盤面)・8.3・8.4(配線の選択と削除)
- `src/board/model.ts`、`src/board/netlist.ts`、`src/stages/types.ts`、`src/stages/validate.ts`、`src/stages/evaluate.ts`、`src/stages/target.ts`、`src/game/progress.ts`、`src/game/save.ts`、`src/ui/state.ts`、`src/ui/hit.ts`、`src/ui/board/selection.ts`、`src/ui/board/render.ts`、`src/ui/wiring.ts`

## 作るもの
- **固定の配線**
  - `Wire.fixed?: true`。`StageDef.fixedWires?: Wire[]`(id は `fw1`, `fw2`, …。`fixed: true`)。
  - `validateStage` は次を調べる。
    - 盤の中にある。
    - 長さが 0 でない。
    - 互いに重複しない。
    - 部品の本体を通らない(`wireBlocked`)。
    - `reference.wires` と同じ 2 点を結ばない。
  - `reference.wires` に固定の配線は入れない(固定部品と同じ約束)。
  - `withFixedParts(fixedParts, board, fixedWires = [])`。足りない固定の配線を足す(id で重複を見る)。
    - 呼んでいる所(`evaluateBoard` `getTarget` `gotoStage` `loadReference` `reference.ts` e2e など)は `stage.fixedWires` も渡す。
    - 引数を増やす代わりに `withStageFixtures(stage, board)` を足してもよい。どちらにしたか実装メモに書く。
  - `clearBoard` は固定の配線を残す。`removeWire` は固定の配線を消さない。
  - 部品を動かす・回すときの端点の追従(`followTerminals`)は、固定の配線を動かさない。動かした部品の端子に固定の配線の端点があったときは、固定の配線はそのまま残り、部品だけが離れる。
  - T56 の `normalizeWires` は固定の配線を消さない。
  - UI: 固定の配線はタップで選べない(`pickTarget` で wire にしない)。ただし途中や端点から配線を引き始めるのはできる(今の配線と同じ)。T61 の範囲選択・消しゴムでも選ばない・消さない。色は固定部品と同じ `--part-fixed`(`.wire.fixed`)。
  - セーブ: `lastBoard` の固定の配線は、読み込むときに捨てて `withFixedParts` で付け直す(ステージ側が変わっても古い固定の配線が残らない)。
- **置き場所の印**
  - `StageDef.slots?: { type: PartType; x: number; y: number; rot: Rot }[]`。`validateStage` は次を調べる。
    - 置ける種類である。
    - 盤の中に収まる。
    - 固定部品と重ならない。
  - 盤に薄い破線の記号(`.slot`。T64 の `ghostHint` と同じ描き方を使ってよい。値の文字なし)を、部品より下の層に描く。
  - その場所(同じ x・y・rot か、本体の点が重なる位置)に同じ種類の部品があれば、その印は描かない。
- テスト: 上の検証、`withFixedParts` と固定の配線、全消去で残る、`followTerminals` が固定の配線を動かさない、`pickTarget` が固定の配線を選ばない、セーブの往復で固定の配線が二重にならない。
- architecture.md の 5.2・5.4・6・7 を書き換える。

## 受け入れ基準
- [ ] テスト用のステージ(テストの中で作る)で、固定の配線が盤に出て、選べず、全消去でも残り、ネットリストでつながる
- [ ] 置き場所の印が出て、そこへ部品を置くと消える
- [ ] 面 1〜30 の振る舞いが変わらない(固定の配線も置き場所の印も持たない)
- [ ] `npm run check` が成功する

## 対象外
- 練習の面のデータ(T75・T76)

## 実装メモ
- 引数を増やさず `withStageFixtures(stage, board)`(`stages/types.ts`)を足し、本体の呼び出しはすべてそちらに替えた(`withFixedParts` も `fixedWires` 引数を持つ)。`model.ts` 400 行対策で固定まわりを `board/fixed.ts` に分けた(`model.ts` から再エクスポート)。
- 固定の配線は `hitWire` が除く。固定の配線の途中の点・端点からは、`pickTarget` が `point` を返して配線を引き始められる。検証は `stages/validateFixtures.ts`(配線は縦か横だけ・id は `fw<数>`・置き場所は固定部品・固定の配線・GND レールと重ならない、を追加)。
- 置き場所の印は `board/slots.ts`(`openSlots`)と `ui/board/slotMarks.ts`。`renderBoard` の最後の引数 `slots`。想定解の回路図(`createReferenceSvg`)には印を出さない。
- 確認: 面 2 に一時的に固定の配線 2 本・印 2 個を足して play を開き、描画・固定の配線がタップで選べない・消しゴムで消えない・部品を置くと印が消える、を確認(変更は戻した)。面 1〜30 のデータは未変更。
- 後続(T75): JSON に `fixedWires`(id は `fw1`〜、`fixed` は読み込み側が付けるので書かなくてよい)と `slots` を書けばよい。reference.wires には固定の配線を入れず、同じ 2 点を結ばないこと。

