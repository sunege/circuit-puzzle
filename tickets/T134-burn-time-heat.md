# T134: 焼けた時刻と熱くなった部品(純粋)

## 目的
今の焼けの判定(T102)は、焼けたかどうかしか分からない。盤の見た目を、焼ける電流が流れた時刻に合わせて変えたい(T135)。また、限度の手前まで来た部品を「熱い」と見せたい(T135)。そのために、焼けた時刻と熱くなった部品を、純粋な関数で求める。合否と、焼けたかどうかの判定は変えない。

## 読むもの
- `docs/architecture.md` の「部品が焼ける(T102)」の項(`src/stages/burn.ts` の説明)と、10「第 8 回の改善」
- `src/stages/burn.ts`、`src/stages/evaluate.ts`
- `src/stages/burn.test.ts`(書き方を合わせる)

## 作るもの

### `src/stages/burn.ts`
- `firstOver(values, n, threshold): number` を足して export する。窓の移動平均が初めて `threshold` を超える点の添字を返す。超えなければ −1。
  - 窓の点の数は `w = min(max(1, n), values.length)`。添字 i での平均は「`values[max(0, i − w + 1)] … values[i]` の和 / w」。最初の w − 1 点は、始まる前を 0 とみなすので、和は w 点に満たないが w で割る。
  - こうすると、`maxMovingAverage(values, n) > threshold` のときは必ず添字が見つかる(値はすべて 0 以上なので)。
- 定数 `BURN_HOT_RATIO = 0.7` を足す(限度の 70% 以上で「熱い」)。
- `Burn` に `atS: number` を足す。窓の移動平均が限度を初めて超えた時刻で、`sim.times[firstOver(…, limit)]` で求める。
- 新しい型 `Hot`。フィールドは `Burn` と同じで `{ partId; kind; what; value; limit; atS }`。`value / limit` が `BURN_HOT_RATIO` 以上・1 以下の部品で、`atS` は `limit × BURN_HOT_RATIO` を初めて超えた時刻。
- `partHeat(netlist, sim, dt, partOf): { burned: Burn[]; hot: Hot[] }` を足す。今の `burnedParts` の中身をここへ移す。
  - 1 つの部品が複数の量を持つとき(トランジスタのベースとコレクタ)は、今と同じく割合が最大の量を代表にする。代表の割合が 1 を超えれば `burned`、`BURN_HOT_RATIO` 以上なら `hot` に入れる。焼けた部品は `hot` に入れない。
  - 抵抗は電力、ほかは電流の絶対値で比べる(今と同じ)。
- `burnedParts(...)` は `partHeat(...).burned` を返す形で残す(呼び出し元を変えないため)。

### `src/stages/evaluate.ts`
- `Evaluation` に `hot: Hot[]` を足す(issues があれば空)。`evaluateBoard` は `partHeat` を 1 回呼んで、`burned` と `hot` の両方を入れる。
- `Evaluation` をそのまま作っているテスト(`diagnose.test.ts` など)には `hot: []` を足す。

### 記録
- architecture.md の「部品が焼ける(T102)」の項に、`atS`・`Hot`・`partHeat`・`firstOver`・`BURN_HOT_RATIO` を書き足す。10「第 8 回の改善」の T134 を「実装済み」にする。

## テスト(`src/stages/burn.test.ts` に足す)
数値は Opus の試作の実測です。ネットリストは直接組みます。`bat = { kind: 'battery', id: 'b', pos: 1, neg: 0, volts: 9 }`。特に書かない限り、`simulate(net, { duration: 2, dt: 1e-3 })` で計算し、`partHeat(net, sim, dt, partIdOf)` に渡します。

- `firstOver([0, 0, 1, 1, 1], 2, 0.4)` → 2(添字 2 で (0 + 1) / 2 = 0.5)。`firstOver([0.1, 0.1], 10, 0.5)` → −1。`firstOver([], 3, 0)` → −1。
- **スイッチを閉じると焼ける LED**: bat、`{ kind: 'switch', id: 's', a: 1, b: 2, events: [{ t: 1, closed: true }] }`、`{ kind: 'led', id: 'd', anode: 2, cathode: 0 }`(nodeCount 3)
  - burned は 1 件。value ≈ 0.6930(相対誤差 1e-3)、`atS` ≈ 1.007(`toBeCloseTo(1.007, 6)`)。hot は空。
  - dt 2e-4 では `atS` ≈ 1.0072。
- **抵抗なしの LED**: bat と `led d`(anode 1・cathode 0、nodeCount 2)。`atS` ≈ 0.007。
- **熱い LED**: bat、`resistor r`(a 1・b 2・150 Ω)、`led d`(anode 2・cathode 0)
  - burned は空。hot は 1 件で、partId 'd'、value ≈ 0.04372(相対誤差 1e-3)、`atS` ≈ 0.080(`toBeCloseTo(0.08, 3)`)。
  - 同じ回路の前にスイッチ(t = 1 で閉じる)を挟むと、hot の `atS` ≈ 1.080。
  - 220 Ω にすると(割合 0.608)、burned も hot も空。
- **抵抗の電力**: bat と `resistor r`(a 1・b 0)
  - 82 Ω: hot に 1 件(value ≈ 0.9854 W、`atS` ≈ 0.071)。burned は空。
  - 68 Ω: burned に 1 件(value ≈ 1.1877 W、`atS` ≈ 0.084)。
- 既存の `burnedParts` のテストはそのまま通ること。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] 全 68 面の想定解のテスト(`allStages.test.ts`)と e2e の数字が変わらない(判定は変えていない)
- [ ] `npm run check` が成功する

## 対象外
- 盤やグラフの見せ方(T135・T136)
- 焼けたあとの計算を変えること(焼けた部品は計算の上では焼けていない扱いのまま)

## 実装メモ
- `firstOver` は `>`(厳密)。`hot` の閾値ちょうどで −1 になる稀な場合は、最後の時刻を `atS` にする(`partHeat` の `timeAt`)。
- `partHeat` は部品ごとの代表を割合の最大で選ぶ。焼けた部品の判定は従来の `burnedParts` と同じ結果(既存の面の想定解も焼けない)。
- 「スイッチを挟む」テストは直列(節点 3 を挟む)。並列に置くと抵抗が効かない。
- 数値はすべて Opus の試作の実測と一致。`npm run check` は 131 ファイル・1390 テストが通る。burn.ts は 139 行。
