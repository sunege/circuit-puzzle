# T08: 面 6〜10 と抜け道テスト

## 目的
面 6〜10 のデータと想定解を入れ、フェーズ 1 のゲート(面 6 の想定解が式と一致)と全面の抜け道テストを通す。

## 読むもの
- `docs/spec.md` の「ステージ設計」(数式を含む)「各面の測定条件」「判定と評価」
- `docs/architecture.md` の 6(ステージ定義)・10(決定事項)
- `src/stages/data/stage05.json`(書き方の見本として 1 つだけ)、`src/stages/stages.test.ts`、`src/stages/index.ts`

## 作るもの
- `src/stages/data/stage06.json` 〜 `stage10.json`、`index.ts` への登録
- `src/stages/stages.test.ts` に面 6〜10 の仕様値チェックと抜け道を追加

## 各面のデータ
盤面は `cols: 7, rows: 9`。

| 面 | title | 観測 | judge | limits | 固定部品・イベント | 想定解 |
| --- | --- | --- | --- | --- | --- | --- |
| 6 | ゆっくり上がる | 3 s | waveform 0.05 | battery 1, resistor 2, capacitor 1, switch 1 | battery: 5 のみ。switch: t = 0.5 で閉。debut: capacitor 1 | 5 V → スイッチ → 10 kΩ → OUT、OUT–GND に 100 µF |
| 7 | 山を作る | 5 s | waveform 0.05 | battery 1, resistor 2, capacitor 1, spdt 1 | battery: 5 のみ。spdt: t = 2 で b へ。debut: spdt 1 | 電池正極 → spdt.a、spdt.b → GND、spdt.common → 10 kΩ → OUT、OUT–GND に 100 µF |
| 8 | 半分だけ通す | 0.3 s | waveform 0.05 | diode 1 | 固定: 交流電源(振幅 5 V・10 Hz、neg = GND)、負荷 1 kΩ(OUT–GND)。debut: diode 1 | 交流 pos → ダイオード(アノード)→ OUT |
| 9 | なめらかにする | 1 s | ripple fromS 0.5, tolerance 0.05, rippleMaxV 0.4 | diode 1, capacitor 1 | 面 8 と同じ固定部品 | 面 8 + OUT–GND に 1000 µF |
| 10 | ボス: きれいな直流 | 1 s | ripple fromS 0.5, tolerance 0.05, rippleMaxV 0.15 | diode 4, capacitor 2 | 固定: 交流電源(振幅 6.5 V・10 Hz、両端とも GND 以外の点)、負荷 1 kΩ(OUT–GND) | ダイオード 4 本のブリッジ(+ → OUT、− → GND)、OUT–GND に 1000 µF と 330 µF |

- `circuitName` と `hint` の例
  - 6: RC 充電回路(ローパスフィルタ)/「τ = R × C 秒で、最終値の約 63% に届く」
  - 7: RC 充放電回路 /「切り替えると、コンデンサは同じ抵抗を通って放電する」
  - 8: 半波整流回路 /「ダイオードは一方向にしか電流を通さない。通るとき 0.7 V 下がる」
  - 9: 平滑回路 /「コンデンサが大きいほど、谷が浅くなる」
  - 10: ブリッジ全波整流 + 平滑回路 /「4 本のダイオードで、負の半分も正に折り返せる」

## 受け入れ基準(すべてテストにする)
- [ ] 10 面すべて `validateStage` を通り、`allStages()` が id 順に 10 面を返す
- [ ] **ゲート 1**: 面 6 の目標波形の t = 1.5 s の値が 5(1 − e⁻¹) ≈ 3.161 V の ±1% 以内、t = 0.4 s で 0.01 V 未満
- [ ] 面 7: t = 2.0 s で 4.323 V、t = 3.0 s で 1.590 V(±1%)
- [ ] 面 8: 最大が 4.257 V(±0.03 V)
- [ ] 面 9: 目標の average が 3.7〜4.0 V、想定解の ripple が 0.4 V 以下
- [ ] 面 10: 目標の average が 4.4〜4.7 V、想定解の ripple が 0.15 V 以下
- [ ] 面 6〜10 の想定解が `evaluateBoard` で passed、星 3 つ
- [ ] 抜け道(すべて passed でない): 面 6 でスイッチなし直結 / 面 7 で抵抗を 4.7 kΩ / 面 8 でダイオードの代わりに配線 / 面 9 で 680 µF / 面 10 で 330 µF を外す / 面 10 でダイオード 1 本の半波整流 + 1000 µF と 330 µF
- [ ] 抜け道(`issues` が出る): 面 6・7 で 9 V の電池、面 8 で電池を置く
- [ ] `npm run check` が成功する

仕様値が合わない、または抜け道が通ってしまうときは、データの数値を勝手に変えずに実測値を「実装メモ」に書いてユーザーに確認する。

## 対象外
- UI(T09 以降)

## 実装メモ
- 仕様値はすべてデータの数値を変えずに満たした。実測: 面 8 最大 4.257 V / 面 9 平均 3.829 V・ripple 0.332 V / 面 10 平均 4.558 V・ripple 0.139 V(想定解コスト 面 6・7 = 65、面 8 = 40、面 9 = 70、面 10 = 220)。
- 固定の交流電源・負荷は端子を GND/OUT マーカーの点に直接重ねて置く(固定の配線は存在しないため)。面 8・9 は ac が (5,7)–(3,7)、負荷が (3,5)–(3,7)。面 10 は ac を (3,5)–(5,5) に置き、ブリッジの 2 脚(x = 3, 5)の中点につなぐ。
- 面 10 の「ダイオード 1 本の半波整流」は、ダイオード p2 だけ残して ac の負側(5,5)を GND(5,7)に配線した盤面でテストした(誤差 13.8%、ripple 0.35 V で不合格)。
- 面 7 の spdt は rot 270(common が下、a が左上、b が右上)。想定解の id は面 7 で p2 = spdt、p3 = 抵抗、p4 = コンデンサ。
