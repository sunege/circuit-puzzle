# T389: 信号源のデューティ比(計算とデータ)

## 目的
方形波の信号源にデューティ比を持たせる。この回では設定のシートは変えない(選べるようにするのは T390)。

## 読むもの
- `docs/spec/3.77-lab-source.md` の「4. ボードの上」「5. データ」「6. 計算の細かさ」
- `docs/spec/3.77-proto/proto.patch` の `sim/source.ts`・`sim/types.ts`・`stages/lab.ts`・`board/model.ts`・`ui/format.ts`・`ui/board/symbols.ts` の分(ビット列 `bits` の行は T391)
- `docs/arch/sim.md` の信号源の行と `SourceParams`、`docs/arch/stages.md` の「実験室」の「刻み」

## 作るもの
- `SourceParams.duty?: number`(方形波が上にいる割合。省くと 0.5)。`waveShape(wave, x, duty = 0.5)` と `sourceEmf` で使う。方形波のほかでは使わない
- `readSourceParams`: `duty` は 0 より大きく 1 より小さい有限の数。`board/model.ts` の `sameParams` でも `duty` を比べる(忘れると変更が無視される)
- `labDtFor`: 盤にデューティ比が 50% でない方形波の信号源があれば、刻みを `1 / (200·hz)` と「幅の狭いほうの時間 / 20」以下にもする。50% と上限(`LAB_MAX_STEPS`)は今のまま
- `labCoarseNote`: 今の条件に当たらず、狭いほうが 10 点未満なら「観測時間 2 s では 1 kHz の方形波の幅を細かく計算しきれません(狭いほうが 2.5 点)。観測時間を短くしてください」。信号源が 2 つ以上なら一番狭いもの
- `formatSource`: 50% でなければ末尾に「・25%」。丸の中の印は、方形波の幅をデューティ比に合わせる
- 文書: `docs/arch/sim.md`(起電力の式・`SourceParams`)、`docs/arch/stages.md`(刻み・注意)

## テスト(試作で通した値)
- `sourceEmf`: 0〜5 V・1 Hz・25% が t = 0・0.2・0.25・0.3・0.99・1 s で 5・5・0・0・0・5 V
- `readSourceParams`: `duty` が 0・1 なら不正。`duty` のない今までの params は結果に `duty` を持たない
- 保存(`parseBoard`)と回路のファイル(`parseLabFile`)を通しても `duty` が残る。`setPartParams` で `duty` だけ変えると新しい盤面になる
- `formatSource`: 「方形波 0〜5 V・1 kHz・25%」、`duty: 0.5` は「方形波 0〜5 V・1 Hz」
- 刻み・注意と、信号源を OUT1 につないだ盤の出力の平均から測ったデューティ比:

| 観測 | 周波数 | 設定 | 刻み [s] | 実際 | 注意 |
| --- | --- | --- | --- | --- | --- |
| 2 s | 1 Hz | 33% | 2e-4 | 33.0% | なし |
| 2 s | 100 Hz | 33% | 5e-5 | 33.0% | なし |
| 2 s | 100 Hz | 1% | 2e-5 | 1.0% | 5.0 点 |
| 2 s | 1 kHz | 25% | 2e-5 | 26.0% | なし |
| 2 s | 1 kHz | 5% | 2e-5 | 6.0% | 2.5 点 |
| 2 s | 5 kHz | 33% | 2e-5 | 40.0% | 3.3 点 |
| 0.1 s | 1 kHz | 5% | 2.5e-6 | 5.0% | なし |
| 0.1 s | 10 kHz | 33% | 1e-6 | 33.0% | なし |
| 0.01 s | 100 kHz | 25% | 1e-7 | 25.0% | なし |

## 受け入れ基準
- [ ] `npm run check` が通る(今までのテストは直さずに通る。試作で確かめた)
- [ ] 面・単元・回路例の波と刻みが変わらない

## 対象外
- 設定のシート(T390)、ビット列(T391)
- 「問題にする」で作った問題の刻み(観測時間 / 10000 のまま)、パズルのタイミングチャートの区切り(`timingModel.ts`。面でデューティ比を使わない)

## 実装メモ
- 試作の差分(`docs/spec/3.77-proto/proto.patch`)のうち `duty` の分だけを入れた。`bits` の行は T391。
- テストは `src/stages/labDuty.test.ts` に集めた(起電力・検証・保存・ファイル・`setPartParams`・名札・刻み・注意・OUT1 の平均から測ったデューティ比の 9 行)。表の値はすべて試作どおり。
- `readSourceParams` は方形波以外の `duty` も通す(使わないだけ)。設定のシートがないので、画面では `duty` を選べない(T390)。名札(`formatSource`)はテストで確かめた。丸の中の印(`symbols.ts`)は型検査だけで、画面では見ていない(T390 で `duty` を選べるようになったときに見る)。
- `npm run check` 通過(4084 テスト、既存テストは直していない)。`docs/arch/sim.md`・`docs/arch/stages.md` を更新。
