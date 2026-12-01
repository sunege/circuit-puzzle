# T124: 実験室の計算の刻みと、細かい波の帯

## 目的
実験室で周波数を上げると、グラフにうなりや低い周波数の偽の波が出る。原因は 2 つある。(1) 表示: 実験室のグラフは観測時間を 200 点に間引いて描くので、1 秒の幅に 500 Hz(500 周期)を描くと 1 周期 0.4 点しかない。(2) 計算: 刻みが観測時間 / 10000 で固定なので、20 s の観測で 5000 Hz の信号源は 1 周期 0.5 点でしか計算されない。
計算の刻みを信号源の周波数に合わせ、表示は横 1 px ごとに最小と最大を描く(デジタルオシロスコープのピーク検出)。嘘の波を出さず、計算しきれないときははっきり伝える。

## 読むもの
- `docs/architecture.md` の 3.2(時刻)・6 の実験室(`labStageFor`)・8.5(グラフ)・8.14(実験室)・10「第 7 回の改善」の「計算の刻み」「細かい波の帯」
- `src/stages/lab.ts`(`labDtOf`・`labStageFor`)、`src/stages/evaluate.ts`、`src/stages/burn.ts` の `burnedParts` の引数 `dt`
- `src/ui/graph.ts`(388 行。`renderGraph`・`sampleUniform`)、`src/ui/graphRange.ts`、`src/ui/graphCursor.ts`(`geometry.paths` を使う)、`src/ui/scope.ts`(同じく)

## 作るもの
- **刻み**(`src/stages/lab.ts`、純粋):
  - `LAB_MAX_STEPS = 100000`。`labSourceHzMax(board): number`(盤の `acSource` の `params.hz` と `params.extra?.hz` の最大。`params` がなければ `LAB_DEFAULT_SOURCE.hz`。信号源がなければ 0)。
  - `labDtFor(durationS, board): number` = `max(durationS / LAB_MAX_STEPS, min(durationS / 10000, hzMax > 0 ? 1 / (40 · hzMax) : Infinity))`。
  - `labCoarseNote(durationS, board): string | null`: 1 周期の点 `1 / (hzMax · dt)` が 10 未満なら「観測時間 {T} では {hz} Hz の波を細かく計算しきれません(1 周期 {n} 点)。観測時間を短くしてください」(T は `formatTime`、hz は今の信号源の表記、n は小数 1 桁)、それ以外は null。
  - `labStageFor` の `dtS` は今のまま(`labDtOf`。面の検証と自作の問題はこれを使う)。
- **評価**(`evaluate.ts`): `stage.lab` のときだけ、`simulate` と `burnedParts` に `labDtFor(stage.durationS, full)` を渡す(ふつうの面・自作の問題・箱の面は `stage.dtS` のまま)。
- **帯の表示**(実験室だけ):
  - まず `graph.ts` を分ける: 出力・試しの点列を作る部分を新しいファイル(例: `src/ui/graphLab.ts`)に出し、graph.ts を 360 行以下にする。
  - 純粋な関数 `envelope(times, values, t0, t1, cols): { min: Float64Array; max: Float64Array; mid: Float64Array }`(`graphLab.ts` か `graphRange.ts`): t0〜t1 を cols 列に等分し、列ごとにその範囲のステップの最小・最大を取る。ステップが入らない列は、列の中央の時刻を前後のステップで線形補間した値(min = max)。`mid` は列の中央の時刻に最も近いステップの値。
  - 実験室の出力と試しの線は、列の数 = 描画の枠の幅(px、整数、最低 2)で `envelope` を取り、列 i ごとに (x_i, max_i) → (x_i, min_i) を順につないだ 1 本の折れ線で描く(列の中で min = max なら 1 点)。ゆっくりした信号はふつうの線、細かく振れる信号は塗った帯に見える。
  - 縦軸の範囲は今の決め方(`labBaseRange` と `fitOutputRange`)に min・max の両方を入れる。
  - `GraphGeometry.paths` は、実験室では `mid` の点列にする(時刻の線の丸・演出の輝点が、その時刻の値に乗る)。
  - ふつうの面・箱の面のグラフは今のまま(200 点)。
- **注意**: `GraphInput.note?: string` を足し、あればグラフの枠の左下に小さな文字(`.g-note`、`--text-dim`)で 1 行出す。実験室は `labCoarseNote` を渡す。
- CSV・音・XY は `sim.times` の全ステップを使う今のまま(行が最大 100001 行になってよい)。
- architecture.md の 6・8.5・8.14 を書き換え、10「第 7 回の改善」の「計算の刻み」「細かい波の帯」を「実装済み」にする。

## テスト(数値は Opus の計算)
- `labDtFor`: 信号源なし・2 s → 2e-4(今と同じ)。1 s・500 Hz → 5e-5(2 万ステップ)。1 s・1 Hz → 1e-4。2 s・5000 Hz → 2e-5(1 周期 10 点)。5 s・5000 Hz → 5e-5(上限で 1 周期 4 点)。extra.hz 1500 の混ざった波・0.2 s → 1 / 60000。
- `labCoarseNote`: 2 s・5000 Hz → null。5 s・5000 Hz → 「1 周期 4.0 点」を含む文。20 s・1000 Hz → 「1 周期 5.0 点」。
- `evaluateBoard`: 実験室で 1 s・500 Hz の信号源 → `sim.times.length` が 20001。ふつうの面の `sim.times.length` は変わらない。
- `envelope`: 正弦 5 V 500 Hz を dt 5e-5 で 1 s 計算した列を 300 列にすると、どの列も max > 4.9・min < −4.9。1 Hz の正弦を 300 列にすると、どの列も max − min < 0.11 V。ステップより列が多いとき(10 ステップを 100 列)は補間した値で min = max。

## 受け入れ基準
- [ ] プレビューの実験室で、観測時間 1 s・正弦 500 Hz の信号源を測定点につなぐと、うなりではなく ±の振幅の帯が描かれる
- [ ] 同じ回路で観測時間を 0.01 s にすると、正弦波の形が見える
- [ ] 観測時間 20 s・1000 Hz でグラフの左下に注意が出る。2 s・5000 Hz では出ない
- [ ] 再生の時刻の線の丸が線の上に乗る
- [ ] `npm run check` が成功する(既存の実験室のテストで、時間刻みに依存するものは新しい規則に合わせて直してよい。直したら実装メモに書く)

## 対象外
- グラフの拡大(T126)・細かく計算し直す(T129)
- ふつうの面の刻み

## 実装メモ
- `labDtFor`・`labCoarseNote`・`labSourceHzMax` は lab.ts、`envelope`・`traceSeries` は新ファイル `ui/graphLab.ts`、`niceTicks` 等は `ui/graphAxis.ts` に移した(graph.ts は 347 行)。テストは `labDt.test.ts`・`graphLab.test.ts`(既存テストの修正は不要だった)。
- 注意の文の時間は `formatTime` ではなく `formatDuration`(「20 s」。formatTime だと「20.00 s」)。lab.ts が `ui/format` を import する。注意は幅に入らないので「。」で 2 行に分けて出す(9px)。
- measureController.ts は 398 行(注意を渡す 1 行を追加)。プレビューで 1 s・500 Hz の帯、0.01 s の正弦、20 s・1 kHz の注意を確認。
