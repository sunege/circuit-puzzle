# T138: 信号源の「雑音」の波

## 目的
実験室に FFT(T130)が付いたので、雑音を入れて、フィルタで落とす・スペクトルで見る、ができるようにします。信号源の波の形に「雑音」を足します。

雑音は時刻 t と種(seed)だけで決まる関数にします。乱数の状態は持ちません。そのため、次のどれでも同じ波が出ます。
- 同じ回路で何度出力しても
- 拡大した区間を細かく計算し直しても(T129)
- 共有の URL で渡しても

## 読むもの
- `docs/architecture.md` の信号源(`SourceParams`・`sourceEmf`・`readSourceParams`)の項、実験室(6 章)の信号源のシート、10「第 8 回の改善」
- `src/sim/types.ts`(`Wave`・`SourceParams`)、`src/sim/source.ts`
- `src/ui/format.ts`(`WAVE_NAMES`・`formatSource`)、`src/ui/board/symbols.ts`(`wavePath`)
- `src/ui/screens/labMode.ts`(`WAVE_CHOICES`・`openLabSource`。T133 で「足す波」の行が入っている)
- `src/stages/lab.ts`(`labDtFor`)、`src/stages/labSweep.ts`(`sweepNetlist`)

## 作るもの

### `src/sim/noise.ts`(新規。純粋)
試作と同じ数値にするため、次のとおりに書きます(定数・式を変えない)。
```ts
/** 32 ビットの整数を混ぜる(murmur3 の最後の混ぜ方)。 */
export function mix32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** 列 stream の k 番目(k ≥ 0 の整数)の標準正規乱数(Box–Muller)。同じ引数なら必ず同じ値。 */
export function noiseGauss(stream: number, k: number): number {
  const a = mix32(stream ^ mix32(2 * k + 1));
  const b = mix32(mix32(stream + 0x9e3779b9) ^ mix32(2 * k + 2));
  const u1 = (a + 1) / 4294967297;
  const u2 = b / 4294967296;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** 雑音の点の間隔は 1 / (NOISE_POINTS_PER_HZ · hz)。 */
export const NOISE_POINTS_PER_HZ = 4;

/**
 * 帯域の雑音(時刻 t の値)。間隔 h = 1/(4·hz) の正規乱数の点を直線でつなぐ。
 * 実効値が amplitude / 3 になるようにそろえる(ほとんど(約 99.7%)が ±amplitude に入る)。
 */
export function bandNoise(seed: number, amplitude: number, hz: number, t: number): number {
  const x = t * NOISE_POINTS_PER_HZ * hz;
  const k = Math.floor(x);
  const u = x - k;
  const s = mix32(seed);
  const g = (1 - u) * noiseGauss(s, k) + u * noiseGauss(s, k + 1);
  return (amplitude / 3) * Math.sqrt(1.5) * g;
}
```
- 直線でつなぐと分散が平均 2/3 になるので、√1.5 を掛けて戻しています。
- 成分は、おおよそ 2·hz までに入ります(試作: パワーの 67% が hz 以下、95% が 2·hz 以下)。

### 型と計算
- `Wave` に `'noise'` を足す。周期のある波だけを表す `PeriodicWave = Exclude<Wave, 'noise'>` を作り、`waveShape` の引数はこれにする。
- `SourceParams` に `seed?: number` を足す。0〜2147483647 の整数で、省略は 1。意味を持つのは `wave: 'noise'` のときだけ。
- `sourceEmf`: `wave === 'noise'` なら、`amplitude · waveShape(…)` の代わりに `bandNoise(p.seed ?? 1, p.amplitude, p.hz, t)` を使う。`offset` と `extra`(足す正弦波)は、ほかの波と同じく足す。
- `WAVES` に `'noise'` を足す。`readSourceParams` で `seed` を読む(整数で 0〜2147483647。違えば fail)。省略なら結果に入れない。
  - 面のデータ・自作の問題・回路ファイル・共有でも、雑音の信号源が使える。種で決まるので、目標の計算と判定は同じ値になる。
- `labDtFor` は `hz` から刻みを決めるので、変えない(1 周期 40 点 = 雑音の点の間に 10 点)。
- 周波数特性(`sweepNetlist`)は、入力に選んだ信号源を正弦波にする(今のまま)。ほかの信号源の雑音は残る。

### 見せ方
- `format.ts`: `WAVE_NAMES` に `noise: '雑音'`。`formatSource` は今の書き方のまま。例: 「雑音 ±5 V・1 kHz」。
- `symbols.ts`: `wavePath` に雑音の形を足す。幅 28〜52 の間を、決まった形のぎざぎざの折れ線にする。例: `M28 ${cy} l3 ${-a} l3 ${1.6 * a} l3 ${-1.2 * a} l3 ${0.8 * a} l3 ${-1.4 * a} l3 ${1.8 * a} l3 ${-1.1 * a} l3 ${0.5 * a}`。
- 実験室の信号源のシート(`labMode.ts`):
  - 「波の形」に「雑音」を足す。
  - 雑音を選んだとき、`seed` がなければ新しい種を入れる(UI で `Math.floor(Math.random() * 2147483647)`)。2 つの信号源が同じ雑音にならないようにするため。
  - 雑音のときだけ、「雑音の種」の行に「別の雑音にする」ボタンを出す(押すと新しい種)。
  - 雑音のときだけ、「大きさ」の下に説明を 1 行出す: 「雑音はほとんどが ±大きさ に入ります(実効値はその 1/3)。速さは含まれる成分の上限の目安です」。
  - 雑音からほかの波に替えたら、`seed` を消す(プロパティを持たない形にする。`sameParams` で差が出ないように)。

### 記録
- architecture.md の信号源の項に `'noise'`・`seed`・`noise.ts` の関数を書き足す。10「第 8 回の改善」の T138 を「実装済み」にする。

## テスト(数値は Opus の試作の実測)
`src/sim/noise.test.ts`:
- `noiseGauss(mix32(1), k)`(k = 0, 1, 2)→ −1.829319、−1.067156、1.230293(`toBeCloseTo(…, 5)`)。
- `noiseGauss(mix32(1), k)` を k = 0〜99999 で取る: 平均 ≈ 0.0072(|平均| < 0.02)、実効値 ≈ 0.9975(0.98〜1.02)、|g| ≤ 3 の割合 ≈ 0.99741(0.996〜0.999)。
- `bandNoise(1, 5, 1000, t)`(t = 0、1e-4、2.5e-4、0.0123)→ −3.734081、−3.111778、−2.178324、0.300165(`toBeCloseTo(…, 5)`)。
- 実効値: `bandNoise(7, A, hz, i·dt)` を i = 0〜N−1 で取る。
  - (A 5, hz 1000, dt 1/40000, N 8000)→ 1.6639
  - (A 9, hz 10, dt 1/400, N 8000)→ 2.9951
  - どちらも A/3 との相対誤差 3% 以内。|x| > A の割合は 0.0035(< 0.01)。
- 同じ引数なら同じ値。t が点の上(k/(4·hz))では、その点の値 × (A/3)·√1.5 になる。

`src/sim/source.test.ts` に足す:
- 雑音の信号源 `{ wave: 'noise', amplitude: 5, hz: 1000, seed: 1 }` → 1 kΩ → 1 µF → GND を、`simulate(…, { duration: 0.2, dt: 1/40000 })` で計算する。0.02 秒以降の実効値は、入力 ≈ 1.6696・出力 ≈ 0.6639(相対誤差 2%)。
- `readSourceParams`: `seed: 3` を読める。`seed: 1.5`・`-1`・`2147483648` は fail。`wave: 'noise'` を読める。

## 受け入れ基準(プレビューで確かめる)
- [x] 実験室の信号源のシートで「雑音」を選べる。盤の記号がぎざぎざになり、札が「雑音 ±5 V・1 kHz」のようになる
- [x] 観測時間 0.2 秒、雑音 5 V・1 kHz を OUT1 に直接つなぐと、波形が ±5 V ほどの雑音になる。自動測定(T128)の実効値が約 1.67 V
- [x] 1 kΩ と 1 µF の RC を通した OUT2 は、実効値が約 0.66 V に下がる。スペクトル(FFT)で、OUT2 の高い周波数が下がっているのが見える
- [x] 何度出力しても同じ波になる。「別の雑音にする」で形が変わる
- [x] 拡大して「この区間を細かく計算」(T129)をしても、波の形が変わらない
- [ ] 音(T99)で鳴らすと「サー」と聞こえる(耳で確かめられなければ、実装メモにそう書く)
- [x] 雑音から正弦に戻すと、保存データの params に `seed` が残らない
- [x] `npm run check` が成功する

## 対象外
- 抵抗の熱雑音(T139)
- 雑音を使う新しい面

## 実装メモ
- `src/sim/noise.ts` を新規(チケットの式どおり)。`SEED_MAX`(source.ts)・`PeriodicWave`(types.ts)・`sameParams` に seed を追加。
- 信号源のシート: 雑音を選ぶと seed がなければ乱数で入れ、ほかの波に替えると seed を消す。「雑音の種」の行と説明 `.lab-note`(labCursor.css)は雑音のときだけ出す。
- プレビューで 5 V・1 kHz・0.2 秒: 実効値 OUT1 1.69 V・OUT2 0.669 V(種が違うので試作の値と少し違う)。音(T99)は耳で確かめていない。
- 画面で追加確認(T139 の前): 2 回出力して同じ波(折れ線の座標が完全一致)・「別の雑音にする」で変わる・FFT で OUT2 が約 160 Hz から下がる・200 µs/div で細かく計算(刻み 0.5 µs)しても形は同じ(座標の差は最大 1.6 px ≈ 0.1 V。粗い線が点の間を直線でつなぐ分)。音(T99)の「サー」は耳で確かめられないので未確認。
