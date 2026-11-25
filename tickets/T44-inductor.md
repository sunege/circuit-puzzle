# T44: インダクタ

## 目的
インダクタ(コイル)を足す。電流の変化を嫌う素子で、RL の遅れ・切ったときの逆起電力・LC の共振が作れるようになる。

## 読むもの
- `docs/architecture.md` の 3・5.3・7・8.7・10(「第 3 回の拡張」の節)
- `src/sim/devices.ts`(T42)、`src/sim/stamps.ts`、`src/sim/transient.ts`、`src/sim/types.ts`、`src/board/catalog.ts`、`src/board/eseries.ts`、`src/board/items.ts`(`formatValue`)、`src/board/model.ts`(`ValuedType`)、`src/board/netlist.ts`、`src/game/economy.ts`、`src/ui/shopModel.ts`(`decadeTabs`)、`src/ui/board/symbols.ts`、`src/ui/screens/play.ts`(ショートの警告の出し方)

## 作るもの
- **シミュレータ**
  - `ElementSpec` に `{ kind: 'inductor'; id; a; b; henries }`。後退オイラーのコンパニオン: コンダクタンス Δt/L と、直前の電流 i_prev を a → b に流す電流源。解いたあと i_n = i_prev + (Δt/L)·(v_a − v_b)。初期電流は 0。
  - `SimResult.currents` にインダクタの電流(a → b)も記録する(テスト・診断用)。
  - **火花**: どこかの節点の電圧の絶対値が 1000 V を超えた最初の時刻を `SimResult.spark: { t: number; volts: number } | null` に記録する(計算は止めない)。
- **盤と品物**
  - `PartType` に `'inductor'`(2 端子。抵抗と同じ形の端子と本体)、`label: 'インダクタ'`、`valueKind: 'henries'`、`placeable: true`、`adjustable: false`。
  - `INDUCTOR_VALUES`: E6 × 10ⁿ の 1 mH〜10 H(1, 1.5, 2.2, 3.3, 4.7, 6.8 mH … 6.8 H と 10 H。25 個)。`eseries.ts` の丸め方に従う。
  - 品物のキー `inductor:<値>`。`formatValue` は「1 mH」「470 mH」「10 H」。`ValuedType` と `allowedValues` で使えるようにする。
  - `PRICES.inductor = 40`、`PART_DEBUT_STAGE.inductor = 16`。
  - ショップの桁のタブ: 1 mH台・10 mH台・100 mH台・1 H台・10 H。
- **見た目**: コイルの記号(半円を 4 つ)。プレビューで `__cp.place('inductor', …)` で確かめる。
- **UI**: `spark` があれば、ショートの警告と同じ場所に「火花が飛びそうです(1.2 kV)」を出す(ショートが優先)。判定には使わない(火花が出てもクリアにはできる)。
- テスト: RL の立ち上がり(5 V・100 Ω・10 H で τ = 0.1 s。t = τ で最終値の 63%)、LC の振動の周波数(1 H・100 µF で約 15.9 Hz。dt = 1e-4 で、1 周期の減り方が 5% 以内)、スイッチを切ったときの `spark`。
- architecture.md の 3.3・3.4・5.3・7・8.7 を更新する。

## 受け入れ基準
- [x] 上のテストが通る
- [x] 面 16 をクリアするまでショップのインダクタに鍵がかかっている(面 16 はまだないので、`isPurchasable` のテストで確かめる)
- [x] 電池とインダクタだけをつなぐとショートの警告が出る
- [x] `npm run check` と `npm run build` が成功する

## 対象外
- インダクタを使う面(T52)

## 実装メモ
- コンパニオンは `stamps.ts` の `stampInductor` / `inductorCurrent`。既定の値は 100 mH。`ValuedType` を広げ、`StageDef.allowedValues` と `validate.ts` もインダクタを受け付ける。
- 後退オイラーでは、切ったときの電圧はおよそ i·L/Δt で頭打ちになる(1 ms・1 H・0.1 A なら 100 V で火花にならない)。T52 で火花を見せる面は電流・L・Δt を大きめにする。
- 警告の文は `measure.ts` の `boardWarningText`(play.ts は 401 行のまま。増やすなら分割が必要)。
- 逸脱(バグ修正): `save.ts` が種類の一覧を独自に持っていて、インダクタを置いた盤面を保存するとセーブ全体が初期化された。`catalog.ts` の `PART_TYPES` を使うように直した。T45〜T48 の新しい種類も自動で通る。
- ショップの種類のタブは 7 つになった(800 px 幅で 2 列 × 4 段。崩れはないが、最後の段は 1 つだけ)。
