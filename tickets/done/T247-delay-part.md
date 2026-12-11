# T247: 遅延の IC の部品と、はじいた音の信号源(盤・記号・在庫・部品カード・実験室)

## 目的
T246 の遅延の IC を盤に置ける 2 端子の部品にし、実験室の信号源で「はじいた音」を選べるようにする。実験室で、はじいた音を遅延に通して元の音と混ぜ、エコーを聞けるようにする。仕様は `docs/spec.md` の「エフェクターの面(フェーズ 3.48)」。

## 読むもの
- `docs/spec.md` の「エフェクターの面(フェーズ 3.48)」
- `docs/arch/sim.md` の 3.3(T246 で足した `delay` と `pluck`)、`docs/arch/board.md`、`docs/architecture.md` の 10 節
- `tickets/done/T246-delay-sim.md`・`tickets/done/T231-multiplier-part.md`・`tickets/done/T116-logic-gate-parts.md` の実装メモ(新しい部品を足したときに触った所)
- 乗算器を扱っているファイル(`grep -rl "multiplier" src | grep -v test | grep -v sim/` で出る): `src/board/catalog.ts`・`items.ts`・`model.ts`・`netlist.ts`・`partLeads.ts`・`potential.ts`・`wireFlow.ts`、`src/game/economy.ts`・`stock.ts`、`src/stages/burn.ts`、`src/ui/board/geometry.ts`・`symbols.ts`・`labels.ts`、`src/ui/partCards.ts`・`partSpecs.ts`・`learnSymbolLayout.ts`、`src/ui/format.ts`
- NOT ゲート(`gateNot`。入力 1・出力 1 の 2 端子の箱)の定義: `src/board/catalog.ts` の `gateNot`
- 実験室の信号源の設定: `src/ui/screens/labMode.ts`(波の形の一覧と雑音の扱い)、`src/stages/lab.ts`

## 作るもの
- **部品の種類**: `PartType` に `delay`、表示名「遅延」。値は遅れの長さ(新しい `ValueKind` `'seconds'`)。候補 `DELAY_VALUES` = 0.002・0.005・0.01・0.02・0.03・0.04・0.05・0.1・0.2・0.3・0.5 s。表示はすべて ms(「2 ms」「300 ms」「500 ms」)。品物のキーは `delay:0.3` の形。まとまり(`PART_FAMILIES`)には入れない。
- **端子と本体**: NOT ゲートと同じ形(IN (0,0)・OUT (3,0)、本体の点も同じ)。端子の並びは inp・out。
- **ネットリスト**: `{ kind: 'delay', id, inp, out, seconds: value }`。
- **配線ごとの電流**(`partTerminalCurrents`): IN は 0、OUT は `<id>:out`(乗算器の出力と同じ向き)。
- **電位の色**(`definedNodes`): OUT は GND に対して決まる。入力と出力はつながない。
- **記号**: NOT ゲートと同じ大きさの四角い箱に、時計か「τ」の印(オペアンプ・ゲート・乗算器と見分けられる形)。部品の文字は値(「300 ms」)。4 方向の回転で崩れないこと。
- **焼ける**: 出力の電流(`<id>:out`)が 50 mA を超えたら焼ける(乗算器と同じ規則。`Burn.kind` に `'delay'`、文は「遅延の出力に 50 mA を超える電流」のように)。
- **経済と在庫**: `PRICES.delay = 80`(コストの星の部品代)、`PART_DEBUT_STAGE.delay = 109`(T249 の「エコー」の予定。面ができるまでは実験室・全開放でだけ出る)。在庫のキーは `DELAY_VALUES` の全部。
- **部品カード**: 「入ってきた電圧を、決めた時間だけ遅らせて出す IC(OUT = 少し前の IN)。元の音と混ぜるとエコー、出力を少し戻すとくり返すエコー、長さの違う遅延をいくつも戻すと響き(リバーブ)になる。本物ではバケツリレーのように電荷を順に送る IC(BBD)を使う」と小さな波形(はじいた音と、遅れて出る同じ形)。
- **データシート**(`partSpecs.ts`): OUT = IN(t − τ)、τ より前は 0 V、出力 ±9 V まで、出力抵抗 1 Ω、入力に電流は流れない、電源は内蔵、「遅れは計算の刻みの整数倍に丸める」。
- **はじいた音の信号源**: 実験室の信号源の設定の波の形に「はじいた音」(`pluck`)を足す。振れ幅と高さ(Hz)は今の一覧から選ぶ。t = 0 に 1 回はじいて消えることを設定の補足に一言。面の固定の信号源(`params.wave: 'pluck'`)も読み書きできること(`readSourceParams` は T246 で対応済み)。信号源の名前札は「はじいた音 1 V・440 Hz」のように。
- **学ぶの記号**(`learnSymbolLayout.ts` など): 型の網羅のために要る分だけ。
- セーブ・回路ファイル・共有の URL・自作の問題・回路例で、遅延を含む盤面とはじいた音の信号源が読み書きできること。
- `docs/arch/board.md`(部品の表・端子・値)と、部品を足すときに触る節を書き換える。

## テスト
- 端子の位置・本体の点・回転(4 方向)、`placementConflict`、置けるどの位置・向きからでも回せる(`placement.test.ts`)。
- `boardToNetlist` が inp・out・seconds を渡す: 盤に電池 5 V を IN に、OUT に 1 kΩ と測定点を置き、値 0.01 s・刻み 1e-3・0.02 s で OUT がステップ 9 まで 0、ステップ 10 から 4.9950 V(T246 のテスト 1 と同じ)。
- `partTerminalCurrents` と `definedNodes`(OUT が決まる、入力だけつないだ節点はつながない)。
- 焼ける: 電池 9 V → 遅延 0.01 s → 10 Ω → GND で `burnedParts` に `kind: 'delay'` が出る。1 kΩ では出ない。
- 品物のキー(`delay:0.3`)・名前(「遅延 300 ms」)・値段・`formatValue`(2 ms・50 ms・500 ms)。
- はじいた音の信号源を含む実験室の回路ファイルの書き出し・読み込み。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室(観測 1 s)で、信号源をはじいた音 1 V・500 Hz にし、信号源 → 10 kΩ → 点 A、信号源 → 遅延 300 ms → 10 kΩ → 点 A、A に測定点とスピーカー(またはOUT1)を置くと、グラフで 0 s と 0.3 s に同じ形の山が 2 つ出る(スクショ 1 枚)
- [ ] 記号・文字が 4 方向の回転で崩れない(スマホ幅のスクショで確かめる)
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- ワールド 14 の面(T248・T249)と学ぶの単元
- 実験室の観測時間の一覧に 1.2 s を足すこと(回路例から開けば 1.2 s・刻み 4e-5 で開く。T242 の `dtS`)

## 実装メモ
- 遅延は `ValuedType`/`ValueKind 'seconds'`(`DELAY_VALUES`)で、NOT と同じ端子・本体(inp・out)。記号は箱 + 時計(針は回し戻す)。`catalog.ts` の `gate()` は 400 行対策で `catalogGate.ts` へ、遅延のカードは `ui/partCardDelay.ts` へ分けた。
- 遅延の名前札は箱が高いので `labelCands.ts` で距離を 46 に(他の部品は変更なし)。はじいた音の名前札は `formatSource` で「はじいた音 1 V・440 Hz」(± なし)。
- 実験室の信号源の設定に「はじいた音」(選ぶと mod を外し、補足の一文を出す)。プレビュー(観測 1 s・500 Hz・10 kΩ 2 本・遅延 300 ms)で 0 s と 0.3 s に同じ形の山が 2 つ出ること、スマホ幅で 4 方向の記号・文字が崩れないことを確かめた。
- 初登場 109 の面は T249 まではなく、全開放・実験室でだけ出る。`PART_DEBUT_STAGE.delay = 109`。
