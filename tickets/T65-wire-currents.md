# T65: 配線ごとの電流(計算)

## 目的
「出力」の演出で配線に流れる破線は、電源が入った印でしかない。向きは配線を引いた向き(`from` → `to`)のままで、電流の向きと合わない。T66 で破線を本当の電流の向き・大きさで流すために、まず**配線の区間ごとの電流を求める純粋な計算**を作る。

## 読むもの
- `docs/architecture.md` の 3.3・3.4(`SimResult.currents`)・5.1(配線のつながり方。T22)・5.4(`boardToNetlist` の `pointNodes`)・6(`evaluateBoard`)
- `src/sim/transient.ts`、`src/sim/devices.ts`、`src/sim/stamps.ts`(`OPAMP_*`)、`src/board/netlist.ts`、`src/board/layout.ts`(`wireGridPoints` `pointInfo`)、`src/board/model.ts`(`terminalPositions`)、`src/sim/linalg.ts`

## 試作で確かめたこと(Opus)
節点電圧と記録済みの電流から各素子の端子電流を求めると、30 面すべての想定解で、各節点のキルヒホッフの電流則の残差は 1e-11 A 以下だった。
- 抵抗は (v_a − v_b)/R。
- コンデンサは C·(v_n − v_{n−1})/Δt(後退オイラーと同じ式。n = 0 の直前の電圧は 0)。
- スイッチは閉 1 mΩ・開 1 GΩ の抵抗として扱う。
- 例外はオペアンプの出力電流だけ。状態(線形・上・下)を知らないと正しく出せない。面 30 で、±9 V で切る近似の残差は 4.4e-4 A だった。そこでシミュレータに記録させる。
- 計算時間は最も重い面 18(15001 ステップ)でも約 15 ms(node)。

## 作るもの
- **シミュレータ**: `SimResult.currents` に、次の電流を足す。今ある電流のキーと値は変えない。
  - 抵抗(a→b)・コンデンサ(a→b)・スイッチ(a→b)。キーは素子の id。可変抵抗は `<id>:aw`・`<id>:wb` がそのまま入る。
  - 切替スイッチ: `<id>:a`(common → a)・`<id>:b`(common → b)。
  - オペアンプ: `<id>:out`(オペアンプから out の節点へ流れ出る電流)= (出力の目標 − v_out)/`OPAMP_OUT_OHMS`。出力の目標は状態ごとに A·(v₊ − v₋)・+9・−9。`DeviceBank` の `terminalCurrents` の仕組みで記録する。
  - コンデンサは後退オイラーの式(上と同じ)。
- **`src/board/wireFlow.ts`**(純粋。DOM なし)
  - `partTerminalCurrents(part, sim, n): number[]`: 部品の端子ごとに、配線の側から部品へ**入る**電流(A)。並びは `terminalPositions(part)` と同じ。記録した電流から作る。
    - 電池・信号源は + から出る向きが記録の正。
    - ダイオード類は anode → cathode。
    - トランジスタは c・b が入る向き、e = −(c + b)。
    - オペアンプの − と + は 0、out は −`<id>:out`。
    - 可変抵抗の w は `<id>:aw` と `<id>:wb` から求める。
  - `wireFlows(board, markers, sim, pointNodes, n): SegmentFlow[]`。`SegmentFlow { wireId: string; from: GridPoint; to: GridPoint; amps: number }`、amps > 0 は from → to の向き。
    1. **区間に分ける**: 配線を、線分上の格子点のうち T22 の規則でつながりが起きる点(自分の両端、端子・マーカー・他の配線の端点がある点)で区切る。GND レールも、隣り合うレールの格子点を結ぶ区間(`wireId` = `'rail'`)として加える。
    2. **入る電流**: 区間の端の点ごとに、その点にある端子の `partTerminalCurrents` の符号を逆にした値を合計する(その点から配線へ入る電流)。マーカーは 0。
    3. **解く**: 区間をすべて 1 Ω とみなした抵抗の網として、つながった成分ごとにラプラシアン L·φ = s を解く(成分の 1 点を 0 に固定。`solveLinear`)。区間の電流 = φ_from − φ_to。網が木なら答えはこれ 1 つに決まり、輪があるときは「全体として最も小さい流れ方」になる。
    4. 回路につながらない配線(`pointNodes` にない点だけの成分)の区間は 0。
  - `sampleIndex(sim, t): number`(時刻 t に最も近いステップ)も置く。T66 が使う。
- テスト(`wireFlow.test.ts`)
  - 30 面の想定解で、全ステップの 10 か所で、区間の端の点ごとの電流の出入りの合計が 1e-9 A 以下(面 30 も、オペアンプの記録で通る)。
  - 面 2 の想定解の最後のステップで、電池の + から出る配線の区間が 0.3 mA ± 1% で電池から離れる向き。
  - 面 1 の想定解(負荷なし)は全区間 |I| < 1e-9 A。
  - 輪の例(同じ 2 点を 2 通りの配線で結ぶ)で、2 本に半分ずつ流れる。
- architecture.md の 3.3・3.4 と、5 に節を足す。

## 受け入れ基準
- [ ] 上のテストがすべて通る
- [ ] 今ある電流のキー(電池・電流計・ダイオード・`<id>:c` など)と、判定・グラフ・LED の光り方が変わらない(既存のテストが通る)
- [ ] `npm run check` が成功する

## 対象外
- 画面への表示(T66)

## 実装メモ
- 抵抗・コンデンサ・スイッチ・切替スイッチ・オペアンプ(`<id>:out`)の電流を `SimResult.currents` に追加。既存のキー・値は変えていない。
- 仕様との差: オペアンプは GND に対して出すので、out へ出た電流は GND から引き込まれる。これを入れないと面 26 などで残差 3.4e-4 A になる。`opampGroundReturns` を足し、out に最も近い GND マーカーの点から配線へ入る電流として `wireFlows` に加えた(architecture.md 5.5)。
- キルヒホッフ残差の最大は 3.6e-11 A(30 面 × 10 か所、GND の点も個別に検査)。面 2 の電池 + から出る配線は 0.29999900 mA。`npm run check` は 719 テストで約 3 秒(増加は無視できる)。
- T66 は `wireFlows` に `stageMarkers(stage)`(レール込み)と `evaluation.pointNodes` を渡す。部品の本体の点は考えない。
