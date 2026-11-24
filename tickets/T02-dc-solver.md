# T02: 線形ソルバと直流の節点解析

## 目的
シミュレータの土台として、型・連立一次方程式ソルバ・時間変化しない素子(抵抗・電池・電流計)の解析を作る。

## 読むもの
- `docs/architecture.md` の 3(シミュレータ)全体
- `docs/spec.md` の「シミュレーション実装」

## 作るもの
- `src/sim/types.ts`: architecture.md 3.4 の型を**すべて**定義する(後続チケットの素子も含む)
- `src/sim/linalg.ts`: `solveLinear(A: Float64Array[], b: Float64Array): Float64Array`
  - ガウスの消去法 + 部分ピボット。入力を書き換えない(コピーして解く)
  - ピボットの絶対値が 1e-300 未満なら `SingularMatrixError` を投げる
- `src/sim/stamps.ts`: 行列 G とベクトル b への書き込み関数。節点 0(接地)の行・列は書かない
  - コンダクタンス、電流源、gmin(全節点に 1e-12 S)
  - resistor、battery(ノートン等価・r = 0.1 Ω)、ammeter(1 mΩ)
- `src/sim/transient.ts`: `simulate(netlist, options)`
  - architecture.md 3.2 の時刻の約束どおりにステップ n = 0..S を回し、毎ステップ G を組み立てて解く(この段階では毎ステップ同じ答えになるが、T03 で時間変化する素子を足すので、ループの形にしておく)
  - `currents` に battery(正極から流れ出る向き)と ammeter(a→b)の電流を記録する
  - capacitor・switch・spdt・acSource・diode は `Error('not implemented: <kind>')` を投げる(T03・T04 で実装)
- `src/sim/probe.ts`: `readProbe`、`sampleUniform`(architecture.md 3.4)
- テスト: `linalg.test.ts`、`transient.test.ts`、`probe.test.ts`

## 仕様
- 節点番号は 0..nodeCount−1。ElementSpec に範囲外の節点があれば `Error` を投げる
- 未知数は節点 1..nodeCount−1 の電圧。結果の `voltages[0]` は常に 0
- 電池の電流 = (V − (v_pos − v_neg)) / 0.1

## 受け入れ基準(すべてテストにする)
- [ ] 3×3 の既知の連立方程式が解ける。対角に 0 があってもピボットで解ける。特異行列で `SingularMatrixError`
- [ ] 分圧: 9 V 電池、20 kΩ(上)と 10 kΩ(下)→ 出力 3.000 V(相対誤差 0.1% 以内)
- [ ] 並列: 9 V 電池 → 1.8 kΩ を 2 本並列 → 電流計 → 接地。電流計の電流 10.0 mA(0.1% 以内)、電池の電流も同じ値で正
- [ ] 多段分圧: 9 V、2 kΩ・1 kΩ・3 kΩ の直列 → 6.0 V と 4.5 V(0.1% 以内)
- [ ] 片側しかつながっていない抵抗があっても NaN にならず、浮いた節点はつながった側と同じ電圧になる
- [ ] `sampleUniform` が 200 点を返し、最初と最後の点がそれぞれ最初と最後のステップの値になる
- [ ] `npm run check` が成功する

## 対象外
- コンデンサ・スイッチ・交流電源・ショート検出(T03)
- ダイオード(T04)

## 実装メモ
- 型は 3.4 をそのまま全部定義。スタンプ関数群の API は architecture.md 3.5 に追記した(T03・T04 はここへスタンプを足す)。
- 未実装の素子は `simulate` の冒頭の検証で投げる(ステップ 0 まで進む前)。T03・T04 は `validate` の switch から該当 kind を外していく。
- `sampleUniform` は `times` が等間隔である前提でインデックスを `round(t/T·last)` で求める(simulate の出力はつねに等間隔)。
- 電流計は a→b、電池は正極から流れ出る向きを正として記録。`short` はまだ常に `null`(T03)。
