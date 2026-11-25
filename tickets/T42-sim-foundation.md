# T42: シミュレータの土台(時間刻み・状態を持つ素子・開発用の部品置き)

## 目的
インダクタ・トランジスタ・オペアンプを足す前に、シミュレータの土台を整える。(1) 面ごとに時間刻みを細かくできるようにする、(2) ダイオードだけのための状態の反復を、区分線形の素子の共通の仕組みにする、(3) 新しい素子の見た目を確かめるための開発用の関数を足す。**今の 10 面の結果は変えない。**

## 読むもの
- `docs/architecture.md` の 3・6・8(開発用の `window.__cp`)・10(「第 3 回の拡張」の節)
- `src/sim/transient.ts`、`src/sim/stamps.ts`、`src/sim/types.ts`、`src/stages/types.ts`、`src/stages/validate.ts`、`src/stages/evaluate.ts`、`src/stages/target.ts`、`src/ui/devHooks.ts`、`src/main.ts`(`__cp` を出している所)

## 作るもの
- **面ごとの時間刻み**
  - `StageDef.dtS?: number`。`validateStage` は 1e-3・5e-4・2e-4・1e-4 のどれかだけを許す。`evaluateBoard` と `getTarget` は `simulate(netlist, { duration, dt: stage.dtS })` に渡す。ほかに `simulate` を呼んでいる所があれば合わせる。
  - グラフ・判定・診断は今も 200 点に間引いた値と `sim.times` を使っているはずなので、Δt に依らず動くことをテストで確かめる(例: 面 6 を dtS = 1e-4 に書き換えた複製で、想定解の 1.5 s の値が式の値に今より近づく)。
- **状態を持つ素子の共通の仕組み**(`src/sim/devices.ts`)
  - 「状態ごとに線形な素子」を表す形を作る。例:
    ```ts
    interface StatefulModel<E extends ElementSpec, S extends string> {
      initial: S;
      stamp(sys: System, el: E, state: S): void;
      next(el: E, state: S, v: (node: NodeId) => number): S; // 矛盾していれば新しい状態、なければ同じ状態
      flip: 'all' | 'one';  // 1 回の反復で、矛盾した素子をいっせいに切り替えるか、1 個だけ切り替えるか
    }
    ```
    形は自由に決めてよい(architecture.md の 3 に書く)。T47 のトランジスタは `'one'`(遮断への切り替えを優先)、T48 のオペアンプは「1 ステップの中で同じ飽和に 2 回目に入るなら線形」という規則を持つので、**それぞれが自分の規則を書ける余地**を残すこと(例: `next` に、そのステップで通った状態の履歴を渡す)。
  - ダイオードをこの仕組みに移す。振る舞いは今と同じ(`'all'`、初期はオフ、矛盾の判定も同じ)。
  - 反復の上限を 40 回にする(`MAX_DEVICE_ITERATIONS`)。収束しないときは今と同じく最後の状態で進み、`warnings` に 1 件記録する。
  - `stamps.ts` に電圧制御電流源 `stampVccs(sys, from, to, p, q, gm)`(電流 gm·(v_p − v_q) を節点 from から出して to へ流し込む。行列が非対称になる。`solveLinear` は部分ピボット付きのガウス消去なのでそのまま解ける)を足し、テストする。
- **開発用の部品置き**
  - `window.__cp.place(type, x, y, rot = 0, value?)`: 面の上限・手持ちを無視して、今の盤に部品を 1 個足す(履歴に 1 件)。置けない位置なら console に理由を出して何もしない。新しい素子のチケットが、見た目を確かめるのに使う。開発時だけ(`import.meta.env.DEV`)。
- **速さの記録**
  - 面 10 の想定解を dt = 1e-3 と 1e-4 で `evaluateBoard` したときの時間を測り、実装メモに書く(1e-4 の 1 秒で 150 ms を超えるなら、その数字も)。速くする工夫はこのチケットではしない。
- architecture.md の 3(3.1 の時間刻み、3.3 の反復の説明)・6(`dtS`)・8(`__cp.place`)を更新する。

## 受け入れ基準
- [ ] 既存のテスト(全面の想定解の合格・抜け道・e2e)が、数値を変えずにすべて通る
- [ ] ダイオードを移したあとも、面 8〜10 の目標波形が移す前と同じ(200 点が 1e-12 以内で一致する、のようなテストを移す前の値で書いておく)
- [ ] `stampVccs` のテスト: 電圧制御電流源と抵抗だけの小さな回路で、手計算の値になる
- [ ] `dtS` に 3e-4 のような値を書くと `validateStage` がエラーにする
- [ ] プレビューで `__cp.place('resistor', 3, 3, 0, 1000)` が盤に抵抗を置く
- [ ] `npm run check` と `npm run build` が成功する

## 対象外
- 新しい素子(T43〜T48)
- 台形則など、積分法を変えること(後退オイラーのまま)

## 実装メモ
- 反復は `sim/devices.ts` の `StatefulModel` + `DeviceBank`。`'one'` はモデルごとに 1 個(`priority` が小さい順、同じなら並び順)、`next` にそのステップの状態の履歴を渡す。新しい素子は `DeviceKind` と `MODELS` に足す。テストでは `new DeviceBank(elements, models)` で差し替えられる。
- 収束しないときの警告文を `diode did not converge` から `devices did not converge at t=…` に変えた(文面を見ているコードはない)。
- 移す前の全 10 面の目標波形(200 点)を `src/stages/targetBaseline.json` に記録し、`targetBaseline.test.ts` で 1e-12 以内の一致を確かめている。素子を足しても 10 面の結果は変わらないはずなので、このテストは残す。
- 速さ(Node・Vitest、面 10 の想定解の `evaluateBoard`、1 秒): dt = 1e-3 で約 1.4 ms、dt = 1e-4 で約 7.9 ms(中央値)。150 ms には遠い。
- `__cp.place` は `ui/devPlace.ts`(純粋な `devPlaceBoard` とテストあり)。値は `valueKind` のある部品だけに付け、交流電源には仮の params 5 V・10 Hz を付ける(T43 で信号源の params が広がったら合わせる)。
