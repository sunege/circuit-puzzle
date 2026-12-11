# T284: 弾いたその場で鳴らす仕組み(Web Worker と AudioWorklet)

## 目的
盤の回路を、T281 の `Stepper` で音の刻み(1/サンプリング周波数)ごとに計算し続け、鍵を押した瞬間に音が変わるように鳴らす仕組みを作る。画面(鍵盤のパネル)は T285 で、ここでは呼び出し口と、プレビューで確かめるための仮のボタンまで。仕様は `docs/spec.md` の「シンセのキット(フェーズ 3.58)」。

## 読むもの
- `docs/spec.md` の「シンセのキット(フェーズ 3.58)」(試作の数値・鍵盤のパネルの項目)
- `docs/arch/sim.md` の `createStepper` の節と 3.3 の `keyboard`
- `docs/arch/ui-lab-learn.md` の 8.14 の「音」(今の `labSoundPlayer` と `speakerSeries`)
- `tickets/done/T281-sim-stepper.md`・`T282-keyboard-sim.md`・`T283-keyboard-part.md` の実装メモ
- `src/ui/screens/labSoundPlayer.ts`・`src/ui/speakerSound.ts`(スピーカーの 2 端子の節点の求め方)・`src/board/netlist.ts` の `boardToNetlist`

## 決めたこと
- **計算は Web Worker**(画面の描画で音が途切れないように)。Vite の `new Worker(new URL('./liveWorker.ts', import.meta.url), { type: 'module' })` で作る。依存パッケージは足さない。
- **鳴らすのは AudioWorklet**。中身は数十行の輪のバッファの再生だけで、シミュレータを読み込まない。文字列から Blob の URL を作って `audioWorklet.addModule` する。
- Worker と AudioWorklet は `MessageChannel` で直接つなぐ(画面のスレッドを通さない)。AudioWorklet は 1024 フレームごとに「再生したフレーム数」を Worker へ送り、Worker は先読みが `LIVE_LEAD_FRAMES` = 2048 フレーム(48 kHz で約 43 ms)になるまで 256 フレームずつ計算して送る。
- 刻みは `dt = 1 / sampleRate`(1 刻み = 1 サンプル。間引き・補間なし)。
- 音にする電圧: スピーカーの 2 端子の差、なければ測定点 1 の電圧。値 → サンプルは、10 Hz の 1 次のハイパス(直流を除く)のあと `v / fullScaleV × 0.8` を ±1 で切る。`fullScaleV` はスピーカーなら `AMP_FULL_SCALE_V`(2.5 V。音の面と同じ物差し)、測定点 1 なら `LIVE_PROBE_FULL_SCALE_V` = 5 V(鍵盤の音 ±5 V がそのまま 0.8)。自動で音量をそろえることはしない(弾いている間に音量が勝手に変わらないように)。音量(0〜1、初め 0.3)は AudioWorklet の後ろの GainNode。

## 作るもの
- `src/ui/live/liveEngine.ts`(純粋。DOM・Web Audio に触れない。vitest で試せる):
  - `liveTap(board, evaluation?)` か同等の関数: 盤から「音にする 2 つの節点と物差し」`{ a; b; fullScaleV }` を求める(スピーカー → 測定点 1 → なければ null)。
  - `createLiveEngine({ netlist, tap, sampleRate }): LiveEngine` = `{ render(frames): Float32Array; key(id, hz | null); update(netlist, tap): 'kept' | 'restarted'; scope(): Float32Array; underruns }`。`render` は Stepper を frames 回進めてハイパス・物差しを通したサンプルを返す。`update` は `stepper.update` が true なら状態を保って 'kept'、false なら作り直して 'restarted'(ハイパスの状態も初めから)。`scope()` は直近 20 ms のサンプル(表示用に 1 ms あたり 8 点に間引く)。
  - 鍵の高さ: `noteHz(midi)` = 440·2^((midi − 69)/12)。単音・後から押した鍵が優先で、離すと押したままの鍵へ戻る `createNoteStack()`(`press(midi)`・`release(midi)`・`current(): number | null`)。
- `src/ui/live/liveWorker.ts`(Worker。薄く): メッセージ `start { netlist, tap, sampleRate, port }`・`update { netlist, tap }`・`key { id, hz }`・`pause`・`resume`・`stop`。計算が先読みに追いつかない(AudioWorklet が空のバッファを鳴らした)回数を数えて画面へ送る。画面へ 50 ms ごとに `scope()` を送る。
- `src/ui/live/livePlayer.ts`(画面のスレッド): `createLivePlayer(): LivePlayer` = `{ start(board, evaluation?): Promise<'ok' | 'noTap'>; update(board); key(id, hz | null); setVolume(v); pause(); resume(); stop(); onStatus(cb: (s: { underruns; scope }) => void) }`。`start` は最初の操作の中で呼ぶ前提で `AudioContext` を作る(作れなければ例外の文を返す)。`boardToNetlist` で netlist を作るのはここ(Worker には netlist を渡す)。
- **仮のボタン**(プレビューで確かめる用。T285 で消す): 実験室で、盤に鍵盤があり `?debug` のとき、グラフの見出し行に「🎹 試し」。押している間 A4(押した瞬間に `start`、離すと `key(id, null)`)。
- `docs/arch/ui-lab-learn.md` の 8.14 に「その場で鳴らす」の節を足す(今の状態だけを短い箇条書きで)。

## テスト(`src/ui/live/liveEngine.test.ts`)
- 鍵盤(方形波・`hz: 1000`)→ 1 kΩ → 接地の盤、音の節点に測定点 1(tap の物差し 5 V)、`sampleRate: 48000`。`render(4800)` の後半(ハイパスが落ち着いた後)のサンプルの最大が 0.8 × 4.9995/5 × 1.0157 の ±1 % 以内(1.0157 は 10 Hz のハイパスで方形波の頭が持ち上がる分 = 2/(1 + e^(−0.0005·2π·10)))、符号が 24 サンプルごとに変わる(1000 Hz の半周期 = 24 サンプル)。
- `key(id, 880)` の後の `render` で、符号の変わる間隔が約 27.3 サンプル(±1)。
- ゲート → 10 kΩ → 1 µF(接地)を tap にし、`key(id, 440)` から 480 サンプル(0.01 s)で、ハイパスの前の電圧が 9 × (1 − e^(−0.01/0.0101)) = 5.656 V の ±1 % 以内(ゲートの内部抵抗 100 Ω を足した τ = 10.1 ms)。(ハイパスの前の値を見る口がなければ、テスト用に `tapVoltage()` を足してよい)
- `update`: 抵抗の値だけを変えた盤は 'kept'、配線を 1 本足した盤は 'restarted'。
- `createNoteStack`: C を押す → E を押す → current は E、E を離す → C、C を離す → null。押していない鍵を離しても変わらない。
- `noteHz(69)` = 440、`noteHz(60)` = 261.63(`toBeCloseTo(…, 2)`)。
- 速さの目安: 面 101(ADSR)の想定解の部品をそのまま `createLiveEngine` に渡し(鍵盤の代わりに固定の信号源・スイッチのままでよい)、`render(48000)`(1 秒分)が 500 ms 以内(実装メモに実測を書く。試作では 1 刻み 1.2 µs ≒ 60 ms)。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(`?debug`)で、鍵盤の音 → 22 Ω → スピーカー → ⏚ を組み(スピーカーの電圧は約 1.3 V・電力 0.22 W で焼けない)、「🎹 試し」を押している間だけ A4 が鳴り、離すとすぐ止まる。押してから鳴るまでの遅れが気にならない(100 ms 未満の目安。`AudioContext.baseLatency`・`outputLatency` と先読みの和を実装メモに書く)
- [ ] 鳴らしている間に 22 Ω を 47 Ω に替えると、音が途切れずに小さくなる
- [ ] コンソールにエラーがない。`npm run build` で Worker と AudioWorklet が本番の形でも動く(`npm run preview` かビルドしたものをプレビューで開いて確かめる)
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- 鍵盤のパネル・つまみ・パソコンのキー・30 秒で休む・計算が追いつかない知らせの画面(T285)
- キットの品物・回路例(T286)
- 和音・録音

## 実装メモ
- 分け方: 純粋な計算は `liveEngine.ts`、盤 → 音の取り出し口は `liveTap.ts`・`liveBuild.ts`、Worker の中身は `liveRunner.ts`(`liveWorker.ts` は配線だけ)、AudioWorklet は文字列 `liveWorklet.ts`。`LivePlayer.start` は `(board, stage)` を受け(netlist に面の情報が要る)、結果に `'invalid'` と `{ error }` を足した。ボタンは `createLabHeadButtons` の `extra` 引数で足し、ストアの変更は `createLabGraphTools` の `subscribe` で受ける。
- 実測: 面 101 の想定解 1 秒分は 58 ms。遅れ(この環境)は baseLatency 5.3 + outputLatency 24 + 先読み 42.7 = 約 72 ms。プレビュー(開発・`npm run preview` の本番ビルドの両方)で、22 Ω → 43 Ω と替えても出力 0.43 → 0.25 と途切れず小さくなり、追いつかなかった回数は 0(Worker は別チャンク 18 kB)。耳での確かめはゲート 62。
- 仕様との食い違い: 受け入れ基準の「離すとすぐ止まる」は、鍵盤の音が押していない間も鳴り続ける仕様(spec)と合わず、鍵盤 → 22 Ω → スピーカーの回路では離しても A4 は鳴り続ける(`key(id, null)` は効いている。止まるのはゲートで音量を決める回路だけ)。ここでは spec を優先した。
- テストの注意: ハイパスの τ = 16 ms のため、方形波の振幅は 4800 サンプルの後半でもまだ 4 % ずれる。末尾 480 サンプル(100 ms 後)で見ると ±1 % に入る。
