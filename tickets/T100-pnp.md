# T100: PNP トランジスタ

## 目的
増幅の面(プッシュプル)と、上側のスイッチのために、NPN と向きが逆の PNP トランジスタを足す。

## 読むもの
- `docs/architecture.md` の 3.3(`npnModel`・状態を持つ素子の反復)・3.4・5.1〜5.3・7(値段・初登場)・10「第 3 回の拡張」の「トランジスタ」・10「第 6 回の拡張」の「PNP」
- `src/sim/types.ts`・`src/sim/devices.ts`・`src/sim/transient.ts`・`src/sim/stamps.ts`、`src/sim/transistor.test.ts`、`src/board/catalog.ts`・`src/board/model.ts`(`PartType`)・`src/board/netlist.ts`、`src/game/economy.ts`、`src/ui/board/symbols.ts`、`src/ui/partCards.ts`(部品カード)、`src/board/wireFlow.ts`(素子の電流の受け渡し)

## 作るもの
- **シミュレータ**: `ElementSpec` に `{ kind: 'pnp'; id; base; collector; emitter }`、`DeviceKind` と `MODELS` に `pnp`。`pnpModel`(NPN の向きを全部逆に):
  - 状態 `'cutoff' | 'active' | 'saturation'`、初期 cutoff、`flip: 'one'`、`priority` は遮断へが 0・それ以外 1(NPN と同じ)。NPN とは別のモデルのオブジェクトにする。
  - スタンプ: 能動・飽和とも E–B に `stampDrop(sys, emitter, base, 0.7, 10)`。能動は `stampVccs(sys, emitter, collector, emitter, base, β/10)` と `stampCurrent(sys, collector, emitter, (β/10)·0.7)`(E → C に β·(v_EB − 0.7)/10)。飽和は `stampDrop(sys, emitter, collector, 0.2, 1)`。
  - 切り替え: 遮断で v_EB > 0.7 → 能動。能動で I_B < 0 → 遮断、v_EC < 0.2 → 飽和。飽和で I_B < 0 → 遮断、I_C > β·I_B → 能動。ここの I_B・I_C は端子から**流れ出る**向き(I_B = (v_EB − 0.7)/10、I_C は能動で β·I_B・飽和で (v_EC − 0.2)/1)。
  - 記録: `<id>:c`・`<id>:b` はコレクタ・ベースへ**流れ込む**電流(NPN と同じ向きの約束なので、PNP では負)。
  - `transient.ts` の端子の一覧と `switch` に足す。
- **部品**: `PartType` に `pnp`。`CATALOG.pnp`: 表示名「トランジスタ(PNP)」、端子 base (0,0)・emitter (2,−1)・collector (2,1)、本体は NPN と同じ。値なし(品物のキー `pnp`)。値段 50、`PART_DEBUT_STAGE.pnp = 55`(面 55 は T112 で作る。それまでは実験室の授業モード・全開放でだけ出る)。NPN の表示名は「トランジスタ」のままでよいが、トレイ・カードで並ぶと紛らわしければ「トランジスタ(NPN)」にしてよい(実装メモに書く)。
- **記号**: NPN と同じ形で、エミッタの矢印がベースへ向く(内向き)。
- **部品カード**: 「NPN の逆。ベースをエミッタより 0.7 V 低くすると、エミッタからコレクタへ流れる」の趣旨と、小さな波形(上側のスイッチ)。
- 配線ごとの電流(`wireFlow.ts`)・電位の色・電流の札が PNP の 3 端子を扱えるようにする(NPN の扱いを広げる)。
- architecture.md の 3.3・3.4・5.1〜5.3・7 を書き換え、10 の T100 を「実装済み」にする。

## テスト(数値は Opus の試作の実測)
- 上側のスイッチ: 5 V、方形波 0/5 V・1 Hz → 10 kΩ → ベース、エミッタ = 5 V、コレクタ → 1 kΩ → GND。入力が高い t = 0.25 s でコレクタ 0.000 V、低い t = 0.75 s で 4.795 V(±0.01)。警告なし。
- エミッタフォロワ: 9 V、ベースに 2.5 ± 1 V・2 Hz、エミッタ → 1 kΩ → 9 V、コレクタ = GND。エミッタの最小 2.201 V・最大 4.200 V(±0.01)。
- プッシュプル(バイアスなし): ±9 V、NPN と PNP のベースに ±3 V・2 Hz、両方のエミッタ → 100 Ω → GND。出力は ±2.298 V(±0.01)、入力が 0.5 V の瞬間に 0 V(クロスオーバー)。
- `<id>:c` が能動で負。

## 受け入れ基準
- [x] 上のテストが通り、既存の NPN のテストが変わらない
- [x] プレビューの実験室(授業モード)で PNP を置け、上側のスイッチで LED が光る
- [x] `npm run check` が成功する

## 対象外
- 面 55 などの面(T112)

## 実装メモ
- pnpModel は devices.ts が 340 行なので `src/sim/pnp.ts` に分けた(pnp.ts は devices.ts から型だけ import、devices.ts の MODELS が pnpModel を使う)。記録は `[0 - ic, 0 - ib]` で遮断時に -0 にしない。テストは `src/sim/pnp.test.ts`(仕様の実測値どおり通った)。
- 部品 `pnp` は端子の並び base・emitter・collector(terminalPositions もこの順)。wireFlow・potential・netlist は NPN の case に並べただけ(記録の向きが同じなので式も同じ)。
- 切替スイッチ・NPN・PNP の同じ形の判定は `ui/board/geometry.ts` の `isForkShaped(type)` にまとめた(traySymbol・selectionFrame・labels.ts。labels.ts は 399 行のまま)。
- NPN の表示名は「トランジスタ」のまま。トレイで「トランジスタ」「トランジスタ(PNP)」と並んでも区別できたので変えていない。
- 部品カードのデモは上側のスイッチ(コレクタ 0 V / 4.795 V)。T112 の面 55 で PART_DEBUT_STAGE.pnp = 55 が初登場の面として効く。
