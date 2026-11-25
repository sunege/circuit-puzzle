# T29: GND レールと OUT の配置

## 目的
面 2・4〜10 では OUT と GND の間がちょうど部品 1 個ぶん(2 マス)しかなく、組み方が 1 通りに縛られ、GND へ寄せる配線もぶつかる。**盤の最下段の行全体を GND(GND レール)にし、OUT は盤の右側に離して置く**。どこからでもアースに落とせるようにして、組み方の自由度を上げる。

## 読むもの
- `docs/architecture.md` の 5(盤面モデル)・6(ステージ定義)・7(SaveData)・8.2・10(「第 2 回の改善」の節)
- `src/board/model.ts`(`Marker`)、`src/board/netlist.ts`、`src/board/layout.ts`(`placementConflict` `pointInfo` `junctionPoints` `floatingEnds`)、`src/stages/types.ts`、`src/stages/validate.ts`、`src/stages/evaluate.ts`、`src/stages/target.ts`、`src/stages/data/stage01〜10.json`、`src/stages/stages.test.ts`、`src/ui/board/render.ts`(`renderMarker`)、`src/ui/board/labels.ts`、`src/ui/board/geometry.ts`(`contentBounds`)、`src/ui/wiring.ts`(`connectionPoints`)、`src/ui/screens/play.ts`(markers を渡している所)、`src/game/progress.ts`・`src/game/save.ts`(version)

## 仕様
- **ステージ定義**
  - `StageDef` に `ground: { y: number }` を足す。y の行のすべての格子点(x = 0..cols−1)が GND。全面 `y = rows − 1`(= 12)。
  - `markers` には GND を**書かない**(OUT・OUT1・OUT2 だけ)。`validateStage` は「`ground` が必須」「markers に GND があればエラー」「`ground.y` が盤の中」を検証する。
- **マーカーの展開**
  - `Marker` に `rail?: boolean` を足す。`stageMarkers(stage): Marker[]` を `src/stages/types.ts`(か新しい純粋なファイル)に作り、`stage.markers` に、レールの各格子点の `{ label: 'GND', x, y, rail: true }` を足して返す(ステージごとにメモ化してよい)。
  - **markers を受け取るすべての関数には、この展開したリストを渡す**: `boardToNetlist`(`evaluateBoard`・`getTarget` の中)、`connectionPoints`、`pointInfo` / `junctionPoints` / `floatingEnds`、`testerPoints`、`renderBoard`、`layoutAnnotations`、`placeCallout`、`contentBounds` など。`boardToNetlist` はもともと複数の GND を 1 つの節点にまとめるので、ネットリスト側の変更は要らないはず。
  - レールの点は接続点になる(配線の始点・終点、部品の端子を直接置いてもよい)。
- **重なり**
  - 部品の**本体の点**はレールの行に置けない(`placementConflict` の理由「GND レールの上には部品の本体を置けません」)。端子をレールに置くのは許す。
  - レールに沿った配線(行の上を走る配線)は禁止しなくてよい(意味はないが害もない)。
- **描画**
  - レールは行の左端から右端まで太い線(`.gnd-rail`、色は今の GND 記号と同じ系統)で描き、左端の外側に接地記号と「GND」の文字を 1 つだけ出す。レールの各点に GND 記号は描かない。
  - 配線中の接続点の印(`.conn-point`)はレールの各点にも出る。
  - `.junction`(●)はレールの点では描かない(レールはそれ自体が導体の線なので、端子や配線の端点が乗っても●は要らない)。
- **回路の範囲(`contentBounds`)**
  - `rail` のマーカーは x を範囲に含めず、y だけを含める(レールの行まで見えるように下へ広げるが、横は回路の範囲のまま)。
- **OUT の位置**
  - OUT は盤の右寄り(x = 10 か 11)に置く。目安: OUT とレールの縦の距離は 4 マス以上、2 つの OUT どうしは 3 マス以上離す。
  - OUT のタグ(`.marker-tag`)は今は右に出るので、盤の外にはみ出すなら左に出す。値の文字(`layoutAnnotations`)はマーカーのタグも避ける(今は OUT のタグと抵抗の「1 kΩ」が重なることがある)。
- **ステージデータ**
  - 10 面すべての `markers` と `ground` を書き換え、固定部品(面 3 の電流計、面 8〜10 の負荷抵抗と交流電源)と `reference`(想定解)を新しい配置で組み直す。盤は 13×13 のまま。
  - **目標波形・想定解の部品と値・判定の数値は変えない**(配置だけを変える)。`stages.test.ts` の抜け道テストなど、座標に依存するテストも新しい配置に合わせる。
- **セーブ**
  - 座標が変わるので、SaveData を version 3 にし、version 1・2 を読んだら各面の `lastBoard` を捨てる(v1 → v2 と同じ扱い)。保存キーは変えない。
- architecture.md の 5・6・7・8.2 を更新する。

## 受け入れ基準
- [x] 全面の想定解が合格し、抜け道が通らない(`stages.test.ts`・`e2e`)
- [x] レールのどの点に電池の − をつないでも、同じ結果になるテストがある(`boardToNetlist` か `evaluateBoard`)
- [x] レールの行に部品の本体を置こうとすると、理由が出て置けない
- [x] 375×812 のプレビューで、面 2 の分圧回路を「下の抵抗をレールの好きな位置へつなぐ」組み方でクリアできる
- [x] 面 10 で想定解を読み込み、「回路に合わせる」でレールと OUT が両方見える
- [x] version 2 のセーブを読むと `lastBoard` が消え、コイン・星・手持ちは残るテストがある
- [x] `npm run check` と `npm run build` が成功する

## 対象外
- 電池を面の固定部品にする変更(T31)
- 盤の大きさの変更

## 実装メモ
- `stageMarkers` と `netlistContextOf` は `src/stages/types.ts`。UI は `stage.markers` の代わりに `stageMarkers(stage)` を渡す。`placementConflict` に 4 番目の引数 `groundY` を足し、`placement.ts` の `StageLike` に `ground?` を足した(テストのステージ風オブジェクトはそのまま使える)。
- 配置: 電池は x = 6 縦置きで − をレールへ、OUT は x = 10(面 10 だけ x = 11。330 µF の値の文字が右端で切れるのを避けるため、ブリッジを x = 2〜4 に寄せた)。面 8〜10 の負荷抵抗は OUT から縦に置き、下の端子からレールへの配線は想定解に含める(固定の配線はないため。プレイヤーが自分でアースへ落とす)。
- `validateStage` は「OUT がレールの行にない」「固定部品の本体がレールの行にない」も検証する(仕様に足した検証)。
- タグの左右は `markerTagRect` が盤の右端(レールの右端から推定)で決める。今の配置(x ≤ 11)ではどの面も右に出る。
- レール左端の接地記号は x < 0 にあり、「全体」(回路の範囲)では横に入らないので、左へパンしたときだけ見える(仕様どおり)。移動ドラッグでレールに重ねたときは従来どおり赤い影だけで、理由の文はトレイから置くときに出る。
