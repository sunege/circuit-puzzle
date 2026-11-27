# T87: 電源と OUT を動かせる仕組み(盤面モデル)

## 目的
各面の電源(固定の電池・信号源)と OUT の位置は決まっていて動かせない。回路を組みやすい位置・向きに**電源を動かし・回し、OUT の点を動かせる**ようにする。このチケットは純粋なロジック(盤面モデル・ネットリスト・セーブ)まで。画面の操作は T88。

## 読むもの
- `docs/architecture.md` の 5.1・5.2(`BoardState`・`Marker`)・5.4(`movePart`・`rotatePart`・`followTerminals`・`boardToNetlist`)・6(`stageMarkers`・`netlistContextOf`・`withStageFixtures`・`evaluateBoard`)・T74 の固定の配線・7.1(セーブの盤面の読み込み)
- `src/board/model.ts`、`src/board/fixed.ts`、`src/board/layout.ts`(`placementConflict`)、`src/board/netlist.ts`、`src/stages/types.ts`、`src/stages/evaluate.ts`、`src/stages/diagnose.ts`、`src/game/save.ts`(盤面の読み込み)、`src/ui/placement.ts`(`moveCheck`・`rotateCheck`)

## 作るもの
- **動かせる固定部品と OUT**(純粋。`src/stages/fixtures.ts`)
  - `movableFixedPartIds(stage): ReadonlySet<string>`: 種類が電池か信号源の固定部品のうち、面の定義の初めの位置で、どの端子も「他の固定部品の端子」「固定の配線の線分上の点」「マーカー(OUT など)」と重ならないもの。ステージごとにメモ化。
  - `movableMarkerLabels(stage): ReadonlySet<string>`: `stage.markers`(GND レールを除く)のうち、点が「固定部品の端子」「固定の配線の線分上の点」と重ならないもの。
  - 試作で求めた、今の 39 面での結果(テストに書く): 動かせない電源は id 17・18・22(電池と信号源)・31・32・33・34・35・36 の電源。動かせない OUT は id 8・9・10・18・19・20・24・31・33・34・35・36・37 の OUT(37 は OUT1・OUT2 とも)。それ以外の電源と OUT は動かせる(id 30 の OUT1・OUT2、id 27 の信号源 2 つも動かせる)。
- **固定部品を動かす・回す**(`model.ts`)
  - `movePart(board, id, x, y, opts?: { allowFixed?: boolean })`・`rotatePart(board, id, shift?, opts?)`。`allowFixed` が true なら固定部品も動かす(固定の配線は今までどおり動かさない。プレイヤーの配線の端点は `followTerminals` で付いてくる)。削除・値の変更・調整は今までどおり固定部品を拒む。
  - `src/ui/placement.ts` の `moveCheck`・`rotateCheck` に `movable?: ReadonlySet<string>` を渡せるようにし、入っている id なら `allowFixed` で試す(重なりの検査は今と同じ `placementConflict`)。
- **OUT の位置を盤面に持つ**
  - `BoardState` に省略できる `markerMoves?: Record<string, GridPoint>`(キーはマーカーのラベル。面の定義から動かした OUT だけ)を足す。
  - `moveMarker(board, label, to: GridPoint): BoardState`(純粋。その点に端点があったプレイヤーの配線も一緒に動かし(`followTerminals` と同じやり方)、`normalizeWires` を通す。面の定義と同じ位置に戻したらキーを消す)。
  - `markerCheck(board, stage, label, to): EditResult`(UI 用。`placement.ts`): 動かせないラベル・盤の外・GND レールの行・部品の本体の点・他のマーカーと同じ点なら理由の日本語を返す。
  - `stageMarkers(stage, board?)`: board の `markerMoves` を当てた位置で返す(レールは変えない)。`netlistContextOf(stage, board?)` も同じ。board を渡さなければ今と同じ。**markers を受け取るすべての呼び出し(architecture.md 6 の一覧。`evaluate.ts`・`diagnose.ts`・`ui/` の 14 ファイルほど)で、盤面があるなら board を渡す**。`target.ts`(想定解)は渡さない(目標は面の定義の位置で作る)。
  - メモ化は「stage と `markerMoves` の参照」の組で行う(`markerMoves` がなければ今のキャッシュ)。
- **検証とセーブ**
  - `validateBoard` に、`markerMoves` のキーが動かせるラベルか・位置が `markerCheck` を通るかを足す(`BoardConstraints` に必要なものを足す)。
  - `save.ts` は `markerMoves` を読み書きする(形が不正なら項目ごと捨てる)。固定部品の位置はすでに `lastBoard` に入って復元される(`withFixedParts` は同じ id を重ねない)ことを確かめ、動かせない固定部品の位置が面の定義と違うセーブは、面の定義の位置に戻す(`gotoStage` で)。
  - 「想定解を見る」・置き場所のヒント(T64)は、今までどおり面の定義の位置で出す。
- テスト: 上の 2 つの集合が試作の結果と一致する。固定の電池を動かす・回すと付いた配線が付いてくる。動かせない固定部品は `allowFixed` でも `moveCheck` が拒む。`moveMarker` と配線、元の位置で消えるキー。`boardToNetlist` が動かした OUT の点を測る(面 3「電圧を分ける」(id 2)の想定解から OUT を 1 マス右へ動かし、配線をつなぎ直した盤面で `evaluateBoard` が合格のまま)。セーブの往復。
- architecture.md の 5.2・5.4・6・7.1 を書き換え、10「第 5 回の改善」の T87 を「実装済み」にする。

## 受け入れ基準
- [x] 上のテストがすべて通り、既存のテスト(e2e を含む)が通る
- [x] 開発用の console で、面 3 の電池を動かした盤面を保存して入り直すと、動かした位置で復元される(実装メモに手順を書く)
- [x] `npm run check` が成功する

## 対象外
- 画面での操作(T88)
- GND レールや電流計を動かすこと
- 実験室の測定点を足す・消すこと(T90)

## 実装メモ
- 39 面の動かせる電源・OUT は試作の一覧と一致(`src/stages/fixtures.movable.test.ts`)。端子・本体の位置は `board/shape.ts` に移し(model.ts から再エクスポート)、OUT の計算は `board/markers.ts`。
- 逸脱: `moveMarker(board, label, to, home)` に面の定義の位置 `home` を足した(盤面だけでは今の位置と「元の位置」が分からないため)。UI は `markerCheck(board, stage, label, to)` を使えば home を渡さなくてよい。
- `clearBoard`・`withFixedParts`・`movePart`・`rotatePart` は `markerMoves` を残す(全消去でも動かした電源・OUT はそのまま)。gotoStage は `restoreFixtures` で動かせない固定部品・OUT を面の定義に戻す。
- 確かめた手順(dev の console): `__cp.goto(2)` → `(await import('/src/board/model.ts')).movePart(盤面, 'b1', 4, 7, { allowFixed: true })` を `save.stages[2].lastBoard` に入れて localStorage に書き、再読み込み → `__cp.goto(2)` で b1 が (4,7)・restored。`markerMoves: { OUT: {x:11,y:4} }` も同様に復元し、OUT のタグが動いた位置に描かれた。
- T88 の入口: `movableFixedPartIds(stage)`・`movableMarkerLabels(stage)`(stages/fixtures.ts)、`moveCheck(..., movable)`・`rotateCheck(..., movable)`・`markerCheck`(ui/placement.ts)、`stageMarkers(stage, board)`。
