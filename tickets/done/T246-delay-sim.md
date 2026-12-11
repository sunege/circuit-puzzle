# T246: 遅延の IC とはじいた音(シミュレータ)

## 目的
ワールド 14「エフェクター」の土台として、入力を τ 秒遅らせて出す素子(遅延の IC)と、ギターをはじいたような音の波(`pluck`)をシミュレータに足す。エコー・くり返すエコー・リバーブ(響き)は乗算器では作れない(過去を覚えない)ので、この素子で作る。仕様は `docs/spec.md` の「エフェクターの面(フェーズ 3.48)」。

## 読むもの
- `docs/spec.md` の「エフェクターの面(フェーズ 3.48)」
- `docs/arch/sim.md` の 3.1〜3.5
- `src/sim/types.ts`・`src/sim/transient.ts`・`src/sim/stamps.ts`(`stampMultiplier`・`multiplierEmf`)・`src/sim/source.ts`(`WAVES`・`sourceEmf`・`readSourceParams`)
- 陽に解く素子の例: `tickets/done/T230-multiplier-sim.md`(作るものと実装メモ)
- テストの書き方の例: `src/sim/multiplier.test.ts`・`src/sim/source.test.ts`

## 作るもの
- **型**: `ElementSpec` に `{ kind: 'delay'; id: string; inp: NodeId; out: NodeId; seconds: number }`。出力は GND に対して出す(乗算器と同じ)。
- **モデル**(陽に解く。`DeviceBank` には入れない):
  - 遅れのステップ数 D = max(1, round(seconds / dt))。長さ D の輪のバッファ(初めは 0)を素子ごとに持つ。
  - ステップ n の起電力 e_n = clamp(buf[n mod D], −9, +9)(= ステップ n − D の v_inp。n < D は 0 V)。上限は乗算器と同じ `OPAMP_VSAT`。
  - スタンプは乗算器と同じ(out–GND に 1 S と、GND → out に e_n A。`stampMultiplier` を使ってよい)。inp には何も書かない(入力に電流は流れない)。
  - 解いたあと buf[n mod D] = v_inp(n)。
  - 記録: `<id>:out` = out へ流れ出る電流 (e_n − v_out) / 1 Ω(乗算器と同じ)。
- `terminals()` に 2 端子を足す。型の網羅で要る所(`board/potential.ts` の `edgesOf` など)は、乗算器の出力と同じ扱い(出力は GND に対して決まる。入力と出力はつながない)。
- **はじいた音**: `Wave` に `'pluck'` を足す(`WAVES` にも。`PeriodicWave` には入れない)。起電力は
  `offset + amplitude × Σ_{k=1..6} (1/k)·e^(−t·√k / 0.1)·sin(2π·k·hz·t)`(t < 0 は 0)。定数は `PLUCK_HARMONICS = 6`・`PLUCK_DECAY_S = 0.1`。t = 0 に 1 回はじくだけ(くり返さない)。`extra` はほかの波と同じく足す。`mod` は雑音と同じく付けられない(`readSourceParams` で拒む)。
- `docs/arch/sim.md` の 3.3 の表に `delay` の行、3.4 の型、3.5(陽に解く・輪のバッファ・τ が刻みで割り切れないときの丸め)、信号源の波に `pluck` を書き足す。

## テスト(`src/sim/delay.test.ts` と `source.test.ts`。数値は管理者の試作の実測。許容は ±0.1%(1e-3 未満の値は ±1e-6))
1. **直流**: 電池 5 V(節点 1)→ 遅延 10 ms(inp = 1、out = 2)、2 → 1 kΩ → GND。刻み 1e-3・0.02 s。OUT はステップ 0〜9 が 0、ステップ 10〜20 が 4.9950 V。`d:out` はステップ 10 で 0.004995 A。
2. **丸め**: 電池 5 V → 遅延 2.6 ms(負荷なし)。刻み 1e-3・0.006 s。OUT はステップ 0〜2 が 0、ステップ 3〜6 が 5.0000(D = 3)。
3. **上限**: 信号源 正弦波 20 V・50 Hz → 遅延 5 ms(負荷なし)。刻み 1e-4・0.04 s。OUT の最大 9.0000・最小 −9.0000、ステップ 49 は 0、ステップ 51 は 0.6282、ステップ 60 は 6.1803(50 ステップ前の入力)。
4. **はじいた音**: `sourceEmf({ amplitude: 1, hz: 440, wave: 'pluck' }, t)` が t = 0 で 0、0.0005 で 0.976923、0.0013 で −0.210106、0.0371 で 0.380172、0.2003 で 0.131233。`{ amplitude: 2, hz: 220 }` の t = 0.0013 で 1.220247。刻み 4e-5 で 0〜1.2 s の |値| の最大は 1.6178。
5. **くり返すエコー**: 信号源 はじいた音 1 V・440 Hz(節点 1)、1 → 10 kΩ → 節点 3、遅延 200 ms(inp = 3、out = 2)、2 → 10 kΩ → 3。刻み 4e-5・1.2 s(30001 点)。`envelopeBins(times, 節点 3, 1.2, 200).hi` の区間 0 が 0.8089、1 が 0.7205、10 が 0.3279、33 が 0.4533、34 が 0.4241、40 が 0.2503、67 が 0.2243、100 が 0.1163、167 が 0.0282(±0.5%)。警告なし。
6. **読み込み**: `readSourceParams` が `wave: 'pluck'` を読み、`pluck` に `mod` があると拒む。
- 既存のテストの数値が変わらない(遅延・はじいた音のない回路の解き方は変えない)。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 盤の部品・記号・在庫・実験室の信号源の設定(T247)、面(T248・T249)
- 遅れの長さを電圧で変えること(コーラス・フランジャー)

## 実装メモ
- 試作の数値はすべて本物の実装で通った(値の変更なし)。遅延は `transient.ts` の `delayBuf`(Map)で持ち、起電力は `stamps.ts` の `delayEmf`、はじいた音は `source.ts` の `pluckShape`。
- 型の網羅のため `board/potential.ts`(`edgesOf` に delay = 出力は GND への辺)、`ui/format.ts`(波の名前「はじいた音」)、`ui/board/symbols.ts`(信号源の丸の中の仮の印 `wavePath`)を最小限だけ触った。盤の部品・記号・設定の UI は T247。
- 遅延のネットリスト化(`board/netlist.ts`)は未対応(T247)。

