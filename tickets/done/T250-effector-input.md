# T250: エフェクターの面で入力の音を聞き、入力の波形をグラフに出す

## 目的
エフェクターの面(ワールド 14、id 105〜111 = 画面の面 102〜108)で、音がどう変わったかを比べられるようにする。固定の信号源(はじいた音)そのものの音を「🔊 入力」で聞け、グラフにも入力の波形を出し隠しできるようにする(ユーザーの要望)。

## 読むもの
- `docs/arch/stages.md`(`StageDef` の `sound`・`soundScaleV` とエフェクターの行)、`docs/arch/ui-*.md` のうちグラフ・音のボタンの節(`grep -n "ampSound\|graphLegend\|onToggleLive" docs/arch/*.md`)
- `src/ui/screens/ampSoundButtons.ts`(「🔊 目標」「🔊 出力」)と、それを作る `src/ui/screens/play.ts`
- `src/ui/graph.ts`(393 行。足すなら分ける)・`src/ui/graphLegend.ts`(`standardLegendItems`、項目だけのトグル `own` = 「いまの回路」の例)・`src/ui/graphEnvelope.ts`
- `src/sim/source.ts`(`sourceEmf`)、`src/stages/types.ts`・`validate.ts`・`validateCheck.ts`
- `src/ui/styles/graph.css` の `.graph-amp-sounds`

## 作るもの
- **面の印**: `StageDef` に `inputSource?: string`(固定の `acSource` の id)。`sound: true` の面だけに置ける。検証: その id の固定部品があり、型が `acSource` であること。id 105〜111 の JSON に `"inputSource": "f1"` を足す。
- **入力の波**: 固定の信号源の `params` を `sourceEmf` で、面の刻み(`dtS`)ごとに 0〜`durationS` で計算する(シミュレーションも測定もいらない)。純粋な関数にして `src/stages` か `src/ui` の小さなファイルに置く。
- **🔊 入力**: 音の面のボタンの行の先頭に「🔊 入力」(aria-label「入力の音を聞く」)。測定の前から押せる。鳴らし方は「🔊 目標」と同じ(押すと ■、もう一度で止める、ほかのボタンを押すと切りかえ)。最大の音量にする電圧は `max(soundScaleV, 入力の |値| の最大)`。目標・出力と同じ物差しで大きさを比べられ(ブースターでは入力が小さく聞こえる)、入力が割れることはない。`inputSource` のない面にはボタンを出さない。
- **グラフの入力の線**: `inputSource` のある面の凡例に「入力」(短い表記も「入力」)を足し、押すと出し隠しする(「いまの回路」と同じ項目だけのトグル)。初めは隠す(凡例の項目は薄く残る)。出しているあいだは、目標・出力・直前・試しと見分けられる色の細い線(または薄い帯)で入力を描き、縦の範囲に入力も含める(ファズでは入力 ±1.6 V が出力 ±0.78 V より大きい)。描き方は目標の包絡線の描き方(`graphEnvelope.ts`)に合わせてよい。出し隠しの状態は面を開いているあいだだけ覚える(セーブしない)。
- スマホ幅(375)でも、ボタン 3 つが見出し行に収まる(入らなければ短い表記にするなど)。
- `docs/arch/stages.md`(`inputSource`)と、グラフ・音のボタンの節を今の状態で書き換える。

## テスト
- 検証: `inputSource` が存在しない id・`acSource` 以外・`sound` のない面で拒まれる。id 105〜111 は通る。
- 入力の波: id 105 で t = 0.0005 の値が 0.976923(T246 の `pluck` の値)、点の数が `durationS / dtS + 1`。
- 音の物差し: id 105 は 5、id 106 は約 1.6178、id 111 は約 1.6178。
- 凡例: `inputSource` のある面で「入力」の項目が出て、ない面では出ない。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] プレビューで面 102(id 105)と面 103(id 106)を開き、測定の前に「🔊 入力」が押せる。凡例の「入力」で入力の線が出て、ファズでは入力が出力より大きく、縦の範囲に収まる。もう一度押すと消える(スクショ 2 枚、うち 1 枚はスマホ幅で見出し行のボタン 3 つ)
- [ ] ほかの音の面(例: 面 99 = id 102)には「🔊 入力」も凡例の「入力」も出ない
- [ ] 全面の想定解と通しのテストの数字が変わらない

## 対象外
- ワールド 12・13 の面への `inputSource`(付けられる形にはしておく)、実験室、学ぶの単元

## 実装メモ
- `inputSource` は `StageDef`・検証(sound 必須・固定の acSource)・id 105〜111 の JSON。入力の波は `stages/inputWave.ts`、グラフの線は `ui/graphInput.ts`(`graph.ts` は 400 行ちょうどなので、足すときは分ける)。
- 入力の線は紫(`--out-3`)の 1.4 px の実線。凡例は `standardLegendItems` の `inputToggle`、状態は `measureController` の `inputHidden`。
- 「🔊 入力」は `ampSoundButtons.ts` の `kind: 'input'`。物差しは `ampSoundScaleV`(id 105 = 5、106・111 = 1.6178)。見出し行のボタン 3 つは幅 375 で収まった。
- 想定解・通しのテストの数字は変わらない(全 2264 件)。`measureController.ts` も 400 行ちょうど。
