# T101: FET(N チャネル・P チャネル)

## 目的
論理の面の CMOS と、電圧で開け閉めするスイッチのために、FET を足す。ゲートに電流が流れないのが NPN との違い。

## 読むもの
- `docs/architecture.md` の 3.3・3.4・5.1〜5.3・7・10「第 6 回の拡張」の「FET」
- `tickets/done/T100-pnp.md` の実装メモ(3 端子の素子を足したときに触った所)
- `src/sim/types.ts`・`src/sim/devices.ts`・`src/sim/transient.ts`・`src/sim/stamps.ts`、`src/board/catalog.ts`・`src/board/model.ts`・`src/board/netlist.ts`・`src/board/wireFlow.ts`、`src/game/economy.ts`、`src/ui/board/symbols.ts`、`src/ui/partCards.ts`

## 作るもの
- **シミュレータ**: `ElementSpec` に `{ kind: 'nmos' | 'pmos'; id; gate; drain; source }`(2 つの kind)、`DeviceKind`・`MODELS` に `nmos`・`pmos`。定数 `MOS_VTH = 2`・`MOS_GM = 1`(stamps.ts)。
  - **1 つのモデルのオブジェクト `mosModel` を両方の kind に使う**(`flip: 'one'` は同じモデルでまとめて 1 個なので、CMOS の N と P が同じ反復で同時に切り替わらない。試作はこの形で収束を確かめた)。`MODELS` の型が合わなければ、`ModelTable` の nmos・pmos の型を `MosSpec` で揃えるなど小さく直してよい。
  - 状態 `'off' | 'sat' | 'lin'`、初期 off、`priority` は off へが 0・それ以外 1。
  - s = N なら +1、P なら −1。v_GS = s·(v_G − v_S)、v_DS = s·(v_D − v_S)、v_ov = v_GS − 2。
  - スタンプ: off は何も書かない。lin はドレイン–ソースに 1/gm(1 Ω)のコンダクタンス。sat は N なら `stampVccs(sys, drain, source, gate, source, gm)` と `stampCurrent(sys, source, drain, gm·2)`、P なら `stampVccs(sys, source, drain, source, gate, gm)` と `stampCurrent(sys, drain, source, gm·2)`。
  - 切り替え: v_ov ≤ 0 → off。それ以外は、off からは v_DS > v_ov なら sat・それ以外 lin。sat で v_DS < v_ov → lin。lin で v_DS > v_ov → sat。
  - 記録: `<id>:d` = ドレインへ流れ込む電流(off 0、sat s·gm·v_ov、lin s·gm·v_DS)。
- **部品**: `PartType` に `nmos`・`pmos`。表示名「FET(N)」「FET(P)」。端子 gate (0,0)、N は drain (2,−1)・source (2,1)、P は source (2,−1)・drain (2,1)。本体は NPN と同じ。値なし。値段どちらも 50、`PART_DEBUT_STAGE.nmos = 65`・`pmos = 66`(面は T115。それまでは授業モード・全開放でだけ出る)。
- **記号**: MOSFET の記号(ゲートの線が離れていて、チャネルの線と、N は内向き・P は外向きの矢印)。
- **部品カード**: 「ゲートの電圧で開け閉めするスイッチ。ゲートには電流が流れない」と小さな波形。
- 配線ごとの電流・電位の色・電流の札が FET を扱えるようにする。
- architecture.md の 3.3・3.4・5.1〜5.3・7 を書き換え、10 の T101 を「実装済み」にする。

## テスト(数値は Opus の試作の実測。入力 A・B は 0/5 V の方形波、A 0.5 Hz・B 1 Hz、観測 2 s、t = 0.25・0.75・1.25・1.75 s で AB = 11・10・01・00)
- N の下側のスイッチ: 9 V → 330 Ω → LED → ドレイン、ゲート = 方形波 0/5 V・1 Hz、ソース = GND。入力が高い t = 0.25 s でドレイン 0.021 V・LED 20.52 mA(±1%)。
- CMOS の NOT(5 V): AB の A だけを入力に。出力 0.00・0.00・5.00・5.00 V(±0.01)。
- CMOS の NAND(P 2 個を並列、N 2 個を直列): 0.00・5.00・5.00・5.00 V。
- CMOS の NOR(P 2 個を直列、N 2 個を並列): 0.00・0.00・0.00・5.00 V。
- どれも警告なし。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(授業モード)で FET(N)・FET(P)を置いて CMOS の NOT を組める
- [ ] `npm run check` が成功する

## 対象外
- JFET・デプレッション形(作らない)
- 面 65〜67(T115)

## 実装メモ
- モデルは `src/sim/mos.ts` の `mosModel`(`MODELS.nmos`・`MODELS.pmos` が同じオブジェクト。`ModelTable` の型はそのまま通った)。`mosDrainCurrent(el, state, v)` が `<id>:d` の式。仕様の実測値(0.021 V・20.52 mA、NOT・NAND・NOR)はそのまま通り、警告なし。テストは `src/sim/mos.test.ts`。
- 部品の端子の並びは位置の順(nmos: gate・drain・source、pmos: gate・source・drain)。wireFlow は gate 0・drain `<id>:d`・source −`<id>:d`。potential の辺はドレイン–ソースだけ(ゲートは FET を通しては定まらない)。
- 記号は NPN と同じ丸・同じ枠(`isForkShaped` に nmos・pmos を足した)。ゲートの線 x=30、3 つに切れたチャネルの線 x=40、基板の線はソースへつなぎ矢印は N 内向き・P 外向き。
- 部品カードのデモは N = 下側のスイッチ(5 V・1 kΩ)、P = 上側のスイッチ(1 kΩ を GND へ)。
- 下側のスイッチで入力が 0 V の間、LED は gmin で 7 pA ほど「オン」のまま残る(既存の LED モデルの振る舞い。表示上は 0)。T102 の焼けの判定には影響しない量。
