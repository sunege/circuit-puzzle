# T189: トランスの部品(盤・記号・ショップ)

## 目的
T188 のトランスを、盤に置ける 4 端子の部品にする。巻数比を値として選び(10:1 など)、記号には巻き始めの点を描く。

## 読むもの
- `docs/architecture.md` の 3.3(T188 で足した `transformer`)・5.1〜5.6・7・8.12・10
- `tickets/done/T188-transformer-sim.md`・`tickets/done/T101-fet.md`・`tickets/done/T116-logic-gate-parts.md` の実装メモ(新しい素子を足したときに触った所)
- FET を扱っているファイル(`grep -rl nmos src | grep -v test` で出る): `src/board/catalog.ts`・`eseries.ts`・`items.ts`・`model.ts`・`shape.ts`・`netlist.ts`・`partLeads.ts`・`potential.ts`・`wireFlow.ts`、`src/game/economy.ts`、`src/stages/burn.ts`、`src/ui/board/geometry.ts`・`symbols.ts`・`labels.ts`、`src/ui/partCards.ts`・`partSpecs.ts`・`learnSymbolLayout.ts`、`src/ui/format.ts`

## 作るもの
- **部品の種類**: `PartType` に `transformer`、表示名「トランス」。まとまり(`PART_FAMILIES`)には入れない。
- **端子と本体**(rot 0 のオフセット): p1 (0,−1)・p2 (0,1)・s1 (3,−1)・s2 (3,1)。本体の点 (1,−1)・(1,0)・(1,1)・(2,−1)・(2,0)・(2,1)。基準点 (0,0) は端子でない。回転の中心は他と同じ (1,0)(オペアンプと同じ扱い)。端子の並び(`terminalPositions` の順)は p1・p2・s1・s2。
- **値 = 巻数比**: 新しい `ValueKind`(例 `'ratio'`)。候補 `TRANSFORMER_RATIOS = [1, 2, 5, 10, 20]`(`eseries.ts`)、既定 10。品物のキーは `transformer:10`。値の書式は「10:1」(`formatValue`)、品物の名前は「トランス 10:1」。`ValuedType`・`isValuedType` に足す。`allowedValues` の対象には足さなくてよい。
- **ネットリスト**: `{ kind: 'transformer', id, p1, p2, s1, s2, ratio: value }`。
- **配線ごとの電流**(`partTerminalCurrents`): p1 = `<id>:p`、p2 = −`<id>:p`、s1 = `<id>:s`、s2 = −`<id>:s`。
- **電位の色**(`definedNodes`): p1–p2 と s1–s2 をそれぞれつなぐ。**一次と二次の間はつながない**(絶縁。二次をどこにもつながなければ不定の色になるのが正しい)。
- **記号**(1 マス = 40 px の局所座標で、端子は (0,±40)・(120,±40)): 左に一次のコイル(縦に 4 つほどの山)、右に二次のコイル(山は左と向かい合う)、その間に鉄心の縦線 2 本。巻き始めの点(●)を p1 と s1 の側(上)のコイルの端の近くに描く。端子からコイルの端までは横の線(`partLeads.ts` にも同じ形を足す)。部品の文字は巻数比「10:1」。
- **枠・アイコン・文字の障害物・鍵**: オペアンプ(`isTriangleShaped`)と同じ大きさの枠(`{ x: -12, y: -52, w: 144, h: 104 }` を目安)。必要なら `geometry.ts` に新しい判定を足す。空の盤(13×13・GND レールあり)の置けるどの位置・向きからでも回せること(`placement.test.ts` に足す)。
- **経済**: `PRICES.transformer = 60`、`PART_DEBUT_STAGE.transformer = 72`(面 72 は T190 で作る。それまでは授業モード・全開放・実験室でだけ出る。T101 と同じ)。焼ける判定(`burn.ts`)には入れない。
- **部品カード**: 「2 つのコイルを鉄心で結んだもの。巻き数の比で交流の電圧を変える。直流は通らない。一次と二次は電気的につながっていない」と小さな波形(例: 一次の正弦波と、10:1 で小さくなった二次の正弦波)。
- **データシート**(`partSpecs.ts`): 巻数比(n : 1)、一次のインダクタンス 10 H、結合係数 0.999、一次の巻線抵抗 100 Ω(二次は 100 Ω / n²)、「直流をつなぐと 0.1 秒ほどで二次は 0 V になる」。
- **学ぶの記号**(`learnSymbolLayout.ts` など): 型の網羅のために要る分だけ足す(学ぶの単元は後のフェーズ)。
- セーブ・回路ファイル・共有の URL・自作の問題で、トランスを含む盤面が読み書きできること(値の検証は候補リストで)。
- architecture.md の 5.1 の表・5.2 の型・5.3 の値の候補・5.5 の約束・5.6・7 を書き換える。

## テスト
- 端子の位置・本体の点・回転(4 方向)、`placementConflict`、置けるどの位置・向きからでも回せる。
- `boardToNetlist` が p1・p2・s1・s2 と ratio を正しく渡す(10:1 を 141.4 V・60 Hz の固定の信号源につなぎ、Δt 1e-4・0.05 s で OUT の最大 13.828 V(±0.5%)= T188 のテスト 1 と同じ数になる)。
- `partTerminalCurrents` の 4 端子の電流と、`definedNodes` で二次をどこにもつながないとき二次の節点が不定になること。
- 品物のキー・書式(`transformer:10`・「10:1」・「トランス 10:1」)と、候補にない値(`transformer:3`)を `parseItemKey` が拒むこと。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(授業モード)でトランスを置き、信号源 9 V・50 Hz を一次に、二次に 1 kΩ と測定点をつなぐと、2:1 で山の高さ約 4.27 V の正弦波が出る(試作: 1 秒以降の最大 4.267〜4.273 V)。二次の向きを逆にすると反転する
- [ ] 記号・文字・巻き始めの点が 4 方向の回転で崩れない(スマホ幅のスクショで確かめる)
- [ ] 全 68 面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功する

## 対象外
- 面とワールド 9(T190)
- 学ぶの単元(後のフェーズ)
- 信号用のトランス・センタータップ

## 実装メモ
- 仕様の数値はそのまま通った(盤から 10:1 で OUT 最大 13.828 V、実験室 9 V・50 Hz・2:1・1 kΩ で 1 秒以降 ±4.273 V、二次の配線を入れ替えると反転)。テストは `src/board/transformerPart.test.ts` と `placement.test.ts` の回転(opamp と it.each)。
- 形の判定は `ui/board/geometry.ts` の `isTransformer`・`isWideShaped`(枠・トレイのアイコン)。文字は中央 (60,0) の上下 54 px、障害物は 4 端子の長方形、鍵は (104,0)・(16,0)。`labelCands.ts` にトランスの分岐。
- 仕様外で足したもの: `hitPart` のトランスの当たりを局所 (60,0) 中心に広げた(既定の (40,0) ±24 では二次側を押しても選べなかった)。部品カードの `DemoSpec.ref`(一次を薄い線で重ねる)。
- `potential.ts` の `edgesOf` は T188 のまま(p1–p2・s1–s2)で仕様どおり。`burn.ts` は触っていない。学ぶは `symbolBox` だけ足した(PIN_SPECS なし)。
- `ValuedType` に transformer を足したので、T190 の面は `allowedValues.transformer` で巻数比を絞れる。
