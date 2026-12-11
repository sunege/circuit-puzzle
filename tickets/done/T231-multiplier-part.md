# T231: 乗算器の部品(盤・記号・ショップ・部品カード)

## 目的
T230 の乗算器を、盤に置ける 3 端子の部品にする。実験室で 2 つの信号源を掛けて、リングモジュレーターの音・エンベロープの VCA を試せるようにする。仕様は `docs/spec.md` の「シンセサイザーの面(フェーズ 3.39〜)」の「乗算器」。

## 読むもの
- `docs/spec.md` の「シンセサイザーの面(フェーズ 3.39〜)」の「乗算器」
- `docs/arch/sim.md` の 3.3(T230 で足した `multiplier`)、`docs/arch/board.md`、`docs/architecture.md` の 10 節
- `tickets/done/T230-multiplier-sim.md`・`tickets/done/T116-logic-gate-parts.md`・`tickets/done/T189-transformer-part.md` の実装メモ(新しい部品を足したときに触った所)
- 論理ゲートを扱っているファイル(`grep -rl "'nand'" src | grep -v test` で出る): `src/board/catalog.ts`・`items.ts`・`model.ts`・`netlist.ts`・`partLeads.ts`・`potential.ts`・`wireFlow.ts`、`src/game/economy.ts`、`src/stages/burn.ts`、`src/ui/board/geometry.ts`・`symbols.ts`・`labels.ts`、`src/ui/partCards.ts`・`partSpecs.ts`・`learnSymbolLayout.ts`、`src/ui/format.ts`

## 作るもの
- **部品の種類**: `PartType` に `multiplier`、表示名「乗算器」。値なし(`valueKind: null`)。まとまり(`PART_FAMILIES`)には入れない。
- **端子と本体**: 論理ゲート(`gate()`)と同じ形。X (0,−1)・Y (0,1)・OUT (3,0)、本体の点も同じ。端子の並びは x・y・out。
- **ネットリスト**: `{ kind: 'multiplier', id, x, y, out }`。
- **配線ごとの電流**(`partTerminalCurrents`): X・Y は 0、OUT は `<id>:out`(オペアンプの出力と同じ向き)。
- **電位の色**(`definedNodes`): OUT は GND に対して決まる(オペアンプ・ゲートの出力と同じ)。入力と出力はつながない。
- **記号**: 論理ゲートと同じ大きさの四角い箱に「×」(丸で囲むなど、オペアンプ・ゲートと見分けられる形)。入力の横に小さく「X」「Y」。部品の文字は「X×Y÷10」(長ければ「×」だけでもよい)。4 方向の回転で崩れないこと。
- **焼ける**: 出力の電流(`<id>:out`、0.1 秒の移動平均の絶対値)が 50 mA を超えたら焼ける(オペアンプと同じ規則)。`Burn.kind` に `'multiplier'` を足し、文は「乗算器の出力に 50 mA を超える電流」のように。
- **経済**: `PRICES.multiplier = 80`、`PART_DEBUT_STAGE.multiplier = 99`(ワールド 13 の「ポーンと鳴らす」の予定。面ができるまでは実験室・全開放でだけ出る。T101 と同じ)。
- **部品カード**: 「2 つの電圧を掛けて 10 で割った電圧を出す IC(OUT = X × Y ÷ 10 V)。片方にゆっくり変わる電圧(エンベロープ)をつなぐと音量つまみ(VCA)、両方に音をつなぐと鐘のような音(リングモジュレーター)になる」と小さな波形(例: 三角波 X と、上がって下がる Y と、その積)。
- **データシート**(`partSpecs.ts`): 式 X × Y ÷ 10 V、出力 ±9 V まで、出力抵抗 1 Ω、入力に電流は流れない、電源は内蔵、「計算は 1 ステップ前の入力で決まる」。
- **学ぶの記号**(`learnSymbolLayout.ts` など): 型の網羅のために要る分だけ。
- セーブ・回路ファイル・共有の URL・自作の問題で、乗算器を含む盤面が読み書きできること。
- `docs/arch/board.md`(部品の表・端子・値)と、部品を足すときに触る節を書き換える。

## テスト
- 端子の位置・本体の点・回転(4 方向)、`placementConflict`、置けるどの位置・向きからでも回せる(`placement.test.ts`)。
- `boardToNetlist` が x・y・out を渡す: 盤に電池 9 V と 5 V を X・Y に、OUT に 1 kΩ と測定点を置き、刻み 1e-3・0.003 s で OUT が 4.4955 V(T230 のテスト 1 と同じ)。
- `partTerminalCurrents` と `definedNodes`(OUT が決まる、入力だけつないだ節点はつながない)。
- 焼ける: OUT を 10 Ω で GND へ、X = 9 V・Y = 9 V(OUT 8.1 V、約 0.74 A)で `burnedParts` に `kind: 'multiplier'` が出る。1 kΩ では出ない。
- 品物のキー(`multiplier`)・名前・値段。

## 受け入れ基準
- [ ] 上のテストが通る
- [ ] プレビューの実験室で乗算器を置き、信号源 9 V・440 Hz を X、信号源 9 V・620 Hz を Y、OUT に測定点とスピーカーをつなぐ(実験室の刻みは自動)と、グラフにうなりのような波(山の高さ約 8 V)が出て、🔊 で鐘のような音が鳴る(スクショ 1 枚)
- [ ] 記号・文字が 4 方向の回転で崩れない(スマホ幅のスクショで確かめる)
- [ ] 全面の想定解と通しのテストの数字が変わらない
- [ ] `npm run check` が成功し、触ったファイルが 400 行以下

## 対象外
- ワールド 13 の面と学ぶの単元
- 鍵盤で弾ける画面

## 実装メモ
- 論理ゲートと同じ形の部品として `multiplier`(端子 x・y・out、値なし、`isTriangleShaped` に含む)を足した。焼ける限度はオペアンプの `opampOutA` を共用。テストは `src/board/multiplierPart.test.ts` と `placement.test.ts` の回転。
- 部品の文字(X×Y÷10)は出していない(記号の ×・X・Y の印だけ。仕様の「長ければ × だけでもよい」)。ラベルの置き場は箱の外に作らなかった。
- プレビューで、実験室の 9 V・440 Hz × 9 V・620 Hz → 1 kΩ(OUT)がうなりの波(山 約 8 V)、4 方向の回転の記号(スマホ幅)を確認。🔊 の音は聞いていない(ボタンはスピーカー部品用で、乗算器の出力は 8 Ω を直接つなぐと焼けるため 1 kΩ にした)。

