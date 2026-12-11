# T85: 電位で色を付ける(高い = 赤 → 低い = 青、不定 = 灰色)

## 目的
再生中(T83 の再生の行が出ている間)、導線・素子の端点・コンデンサの極板などを**その時刻の電位**で塗る。高いほど赤、低いほど青、どこにもつながらず電位が決まらない所は灰色。電圧がどこで下がるかが目で見える。

## 読むもの
- `docs/architecture.md` の 3.3(素子モデル・スイッチ)・3.4(`SimResult`)・5.1(接続の規則)・5.4(`boardToNetlist`・`pointNodes`・`partSwitchEvents`)・8.2(盤の描画)・8.5(T83 の再生)・8.5b(`flowLayer` の層の入れ方)
- `src/board/netlist.ts`、`src/board/wireFlow.ts`(`sampleIndex`)、`src/sim/types.ts`、`src/ui/board/render.ts`、`src/ui/board/symbols.ts`、`src/ui/board/flowLayer.ts`(層の差し込みと `reattach` のまね)、`src/ui/screens/measureController.ts`(T83 で分けたなら `playbackController.ts`)、`src/ui/styles/base.css`(色の変数)・`board.css`

## 作るもの
- **電位の計算**(純粋。`src/board/potential.ts`)
  - `definedNodes(netlist: Netlist, t: number): boolean[]`(長さ `nodeCount`)。節点 0(GND)から、次の「辺」をたどって届く節点を true にする。
    - 2 端子の素子(抵抗・コンデンサ・インダクタ・ダイオード・LED・ツェナー・電池・信号源・電流計)は両端を結ぶ。
    - スイッチは時刻 t で閉じているときだけ。切替スイッチは時刻 t につながっている側(common–a か common–b)だけ(状態は 3.2 の約束どおり、時刻 t + 1e-9 以下のイベントをすべて適用したもの)。
    - トランジスタは 3 端子を互いに結ぶ。
    - オペアンプは out と節点 0 を結ぶ(出力は GND に対して出す)。+ と − は辺にしない(入力に電流は流れない)。
    - 届かない節点が「電位不定」。
  - `potentialRange(sim): { lo: number; hi: number }` = 全節点・全ステップの電圧の最小と最大に 0 を含めた範囲(lo ≤ 0 ≤ hi)。1 回の測定で固定し、時刻で変えない。
  - `potentialFraction(v, range): number` = (v − lo) / (hi − lo) を 0〜1 に丸める。hi − lo < 1e-6 なら 0。
- **色**: `base.css` に `--pot-high`(赤)・`--pot-low`(青)・`--pot-none`(灰色)を、明るい・暗いの両方で足す。色は `color-mix(in oklch, var(--pot-high) {f×100}%, var(--pot-low))` で作る(中間は紫になる)。灰色の線は破線にしない(電流の破線と紛れないように)。
- **電位の層**(`src/ui/board/potentialLayer.ts`): `createPotentialLayer(svg): { show(board, evaluation, netlist, range); setTime(t); reattach(); stop(); destroy() }`。時刻 t の節点電圧(`sim.voltages[node][sampleIndex(sim, t)]`)で塗る。
  - **配線**: 配線は線分上のどの点も同じ節点なので、`pointNodes` で端点の節点を引き、その色の線を配線の上に重ねる(太さは配線と同じ。電流の破線 `flowLayer` より下)。`pointNodes` にない配線(どこにもつながらない)と不定の節点は灰色。
  - **端子**: 部品の端子の丸・マーカーの点をその節点の色で塗る。
  - **2 端子の部品の本体**: 記号の線に、端子 a から b の向きの `linearGradient`(`gradientUnits="userSpaceOnUse"`)を当てる。
    - 抵抗・可変抵抗(a–b)・インダクタ・ダイオード・LED・ツェナーはなめらかに(a の色 → b の色)。
    - コンデンサ・可変コンデンサ・電池・信号源・スイッチは真ん中で切り替える(stop を 50% に 2 つ置く)。これでコンデンサの極板はそれぞれ自分の側の色になる。
    - 3 端子の部品(切替スイッチ・トランジスタ・オペアンプ)は端子の丸だけ塗る。
    - 固定部品も同じに塗る。選択の枠・鍵の印・値の文字の色は変えない。
  - 盤の描き直しで層が外れたら `reattach`(`flowLayer` と同じ)。
- **凡例**: 再生の行が出ている間、盤の左上に小さな凡例 `.pot-legend` を出す(横 120 px ほどのグラデーションの帯、両端に「lo V」「hi V」(`formatQuantity`)、その右に灰色の四角と「不定」)。マーカーのタグ・ツールバーと重なるなら左下へ。
- **出し入れ**: 1 回目の再生の始めから、再生の行を閉じる(✕・編集で stale)までの間だけ塗る。T83 の時刻の通知で `setTime(t)` を呼ぶ。測定に `issues` がある・ショートのときは塗らない。
- テスト(`potential.test.ts`。小さな Netlist を手で組む):
  - 電池 9 V と抵抗 2 本の分圧: すべて定まる。`potentialRange` は lo = 0・hi ≈ 9、中点の `potentialFraction` ≈ 0.5(`toBeCloseTo`)。
  - 開いたスイッチの先に抵抗が 1 本ぶら下がるだけの節点は不定。スイッチが閉じる時刻のあとは定まる。
  - 切替スイッチの選ばれていない側の先だけにつながる節点は、その間だけ不定。
  - オペアンプの + にだけつながる節点は不定、out の節点は定まる。
  - 全部 0 V の回路で `potentialFraction` が 0。
- architecture.md の 5(`potential.ts`)・8.5 を書き足し、10「第 5 回の改善」の T85 を「実装済み」にする。

## 受け入れ基準
- [ ] 面 3「電圧を分ける」(id 2)の想定解を再生すると、電池の + 側の配線が赤、GND 側が青、OUT の配線がその間の色。抵抗の本体が赤から青へのグラデーションになる
- [ ] 面 10「山を作る」(id 7)で 2 秒の前後を行き来すると、コンデンサの上の極板の色が、充電で赤寄りに、放電で青寄りに変わる。切替スイッチの外れた側の電池からの配線は、電池の + なので赤のまま
- [ ] どこにもつながらない配線を 1 本引いて出力すると、その配線が灰色
- [ ] 明るい・暗いの両方の配色で、赤・青・灰色が見分けられ、電流の破線が見える
- [ ] 再生の行を ✕ で閉じると色が消える
- [ ] `npm run check` が成功する

## 対象外
- 測定前(試し表示)に色を付けること
- 電位の数値を盤に出すこと(テスターで読む)

## 実装メモ
- 電位の層は `src/ui/board/potentialLayer.ts`、凡例は `potentialLegend.ts`、両方をつなぐのは `screens/potentialController.ts`(`begin(m)`・`setTime(t)`・`reattach()`・`stop()`)。`measureController`(386 行)に 8 行足しただけで、play.ts は触っていない。
- Evaluation に netlist がないので、controller が `boardToNetlist(withStageFixtures(...))` で作り直す。部品の本体は `g.part` の記号を写して `.pot-body` にし、スイッチは `setTime` で写し直す(記号が時刻で描き直されるため)。
- 凡例は盤の左上(バナーが出ている間は重なる。マーカーのタグとの衝突は未確認)。後続 T86 は `PotentialController` と同じ流れで `onPlayback` に札を足せる。

