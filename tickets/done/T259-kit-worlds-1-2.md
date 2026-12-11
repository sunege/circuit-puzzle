# T259: 部品セット 1(ワールド 1〜2)

## 目的
フェーズ 3.50(`docs/spec.md` の「部品セットの面(フェーズ 3.50)」)。T258 で作った部品セット(`StageDef.kit`)を、ワールド 1「直流と時間」・ワールド 2「波の形を変える」の 20 面(面 1〜20)に入れる。置き場所の印をやめ、答えの一部の固定部品を部品セットへ移す。

## 決めたこと(管理者が試作で確かめた)
- 20 面すべてで、面の JSON から `limits`・`allowedValues`・`slots` を消し、下の表の `kit` を入れる(`debut`・`fixedWires`・`practice` は今のまま)。
- おまけの数: ワールドの最初の 2 面(id 1・31・11・12)と練習の面(id 31・32・33)は 1 個、ボス(id 10)は 3 個、ほかは 2 個。
- 試作の結果: 20 面とも想定解が部品セットで合格し、想定解の値のある部品を部品セットの同じ種類の**残りのある**別の値に替えた 47 通りはすべて不合格(例外なし)。

### 部品セット(面の並び順。キーは `parseItemKey` の形)

| 面 | id | 題 | kit |
| --- | --- | --- | --- |
| 1 | 1 | 電池をつなぐ | `battery:1.5` 1, `battery:9` 1 |
| 2 | 31 | 電圧を半分に(練習) | `resistor:10000` 2, `resistor:4700` 1 |
| 3 | 2 | 電圧を分ける | `resistor:20000` 1, `resistor:10000` 1, `resistor:4700` 1, `resistor:47000` 1 |
| 4 | 32 | 電流を流す(練習) | `resistor:1000` 1, `resistor:10000` 1 |
| 5 | 3 | 電流を決める | `resistor:1800` 2, `resistor:470` 1, `resistor:4700` 1 |
| 6 | 4 | 2つの電圧 | `resistor:2000` 2, `resistor:1000` 2, `resistor:4700` 1, `resistor:470` 1 |
| 7 | 5 | スイッチで切り替える | `switch` 1, `resistor:20000` 1, `resistor:10000` 1, `resistor:4700` 1, `resistor:47000` 1 |
| 8 | 38 | スイッチ 2 つで階段 | `switch` 2, `resistor:20000` 2, `resistor:10000` 1, `resistor:4700` 1, `resistor:100000` 1 |
| 9 | 6 | ゆっくり上がる | `switch` 1, `resistor:10000` 1, `capacitor:0.0001` 1, `capacitor:0.00001` 1, `capacitor:0.001` 1 |
| 10 | 7 | 山を作る | `spdt` 1, `resistor:10000` 1, `capacitor:0.0001` 1, `resistor:4700` 1, `capacitor:0.00001` 1 |
| 11 | 39 | 充電と放電をくり返す | `spdt` 1, `resistor:10000` 1, `capacitor:0.0001` 1, `resistor:47000` 1, `capacitor:0.001` 1 |
| 12 | 8 | 半分だけ通す | `diode` 1, `capacitor:0.0001` 1, `resistor:10000` 1 |
| 13 | 9 | なめらかにする | `diode` 2, `capacitor:0.001` 1, `capacitor:0.0001` 1 |
| 14 | 33 | 負の半分も使う(練習) | `diode` 4, `capacitor:0.0001` 1 |
| 15 | 10 | ボス: きれいな直流 | `diode` 5, `capacitor:0.001` 1, `capacitor:0.00033` 1, `capacitor:0.0001` 1, `resistor:10000` 1 |
| 16 | 11 | ちょうど 3.7 V | `pot:10000` 1, `resistor:10000` 1 |
| 17 | 12 | 角を丸める | `resistor:20000` 1, `capacitor:0.00001` 1, `capacitor:0.0001` 1 |
| 18 | 13 | とげを作る | `capacitor:0.00001` 1, `resistor:10000` 1, `resistor:100000` 1, `capacitor:0.0001` 1 |
| 19 | 14 | 時定数を合わせる | `varcap:0.0001` 1, `varcap:0.00001` 1, `varcap:0.001` 1 |
| 20 | 15 | 小さく丸く | `resistor:20000` 1, `resistor:10000` 1, `capacitor:0.00001` 1, `resistor:4700` 1, `capacitor:0.0001` 1 |

### 面ごとの手直し
- **id 31「電圧を半分に」**: 固定の `r1`(10 kΩ, x 10, y 4, rot 90)を `fixedParts` から消し、想定解に `{ "id": "p2", "type": "resistor", "x": 10, "y": 4, "rot": 90, "value": 10000 }` を足す。
  - goal: `9 V の電池から OUT に 4.5 V を作る`
  - hints: `["9 V を 2 本の抵抗で分けます。電池の + → 抵抗 → OUT → 抵抗 → GND の一列にします。", "OUT = 9 V × 下の抵抗 ÷ (上 + 下)。下をつながないと、OUT は 9 V のままです。", "同じ 10 kΩ を上と下に 1 本ずつ使うと、ちょうど半分の 4.5 V。"]`
- **id 32「電流を流す」**: hints の 2 つ目を `抵抗を 1 本置き、電池からの線と電流計の間につなぎます。電池 → 抵抗 → 電流計 → GND の一列になります。` にする。
- **id 33「負の半分も使う」**: 固定の `d1`(x 2, y 10, rot 270)・`d2`(x 4, y 12, rot 270)を `fixedParts` から消し、想定解に `p3`(diode, x 2, y 10, rot 270)・`p4`(diode, x 4, y 12, rot 270)を足す(想定解は 4 個のブリッジ。`fixedWires` は残す)。
  - goal: `交流の負の半分も折り返して、山が 1 秒に 20 個並ぶ波(高さ約 5 V)を OUT に出す`
  - hints: `["ダイオードは ▶ の向きにだけ流します。交流電源の左右の端子のそれぞれに、OUT へ向かうダイオードと、GND から入ってくるダイオードを置きます(4 個)。", "片方の端子 → ダイオード → OUT → 負荷 → GND → ダイオード → もう片方の端子と流れます。交流の向きが変わると左右が入れかわり、どちらのときも OUT に同じ向きで届きます。", "交流電源の左右の端子の上と下に、4 個とも上向きにダイオードを置きます。上の 2 個の上の端を OUT へ、下の 2 個の下の端を GND へつなぎます。"]`
- **id 4「2つの電圧」**: 想定解の 3 kΩ を 2 kΩ + 1 kΩ の直列にする(2 kΩ と 3 kΩ は比が 1.5 で、値の離し方の決まりに合わないため)。想定解は次のとおり(目標の波形は変わらない)。
  - parts: `p2` resistor 2000 (10, 2, rot 90)・`p3` resistor 1000 (10, 4, rot 90)・`p4` resistor 2000 (10, 8, rot 90)・`p5` resistor 1000 (10, 10, rot 90)
  - wires: `w1` (6,8)→(6,2)・`w2` (6,2)→(10,2)・`w3` (6,10)→(6,12)・`w4` (10,6)→(10,8)(今の `w5` (10,10)→(10,12) は消す)
  - hints: `["抵抗を一列につなぐと、つなぎ目ごとに電圧が分かれます。上のつなぎ目を OUT1、その下を OUT2 にします。", "9 V を上から 3 V・1.5 V・4.5 V ずつに分けると、OUT1 が 6 V、OUT2 が 4.5 V になります。", "抵抗の比を上から 2 : 1 : 3 にします。3 は 2 kΩ と 1 kΩ を一列にすると作れます。"]`

### テスト
- `src/stages/kitSwap.test.ts`(新規): 部品セットの面ごとに、想定解の値のある固定でない部品を、部品セットの同じ種類の別の値(部品セットの個数 > 想定解で使う個数、つまり残りのある値だけ)に 1 つ替えた盤を `evaluateBoard` に通し、`judge.passed` が false になることを確かめる(例外の一覧 `KIT_SWAP_EXCEPTIONS: Record<number, string[]>` を置き、今は空)。盤は `allStages.test.ts` と同じく `withFixedParts(stage.fixedParts, 替えた想定解, stage.fixedWires)`。全面を回す(T260〜T263 で面が増えても足すだけ)。
- `stages.test.ts` などに、20 面が部品セットの面で、`slots` がないことのテストを足す。
- 既存の UI・面のテストが面 1〜20 の `limits`・`allowedValues`・`slots` を素材にしている所(例: `placement.test.ts` の `getStage(3)`、`trayItems.test.ts` の面 3、`trayModel.test.ts` の `stage4`、id 31〜33 の置き場所の印のテスト)は、テストの意図を保つよう素材を作り直す(複製に `limits`・`allowedValues`・`slots` を足すなど)。テストを消すときは実装メモに書く。

## 読むもの
- `docs/spec.md` の「部品セットの面(フェーズ 3.50)」
- `docs/arch/stages.md` の 6 節(`kit`・部品セットの面の決まり)
- `tickets/done/T258-stage-kit.md` の「実装メモ」、`src/stages/kit.ts`(`kitSpacingProblem`・`kitRemaining` など)
- `src/stages/data/` の上の 20 面の JSON、`src/stages/allStages.test.ts`

## 作るもの
- 上の 20 面の JSON の手直し、`kitSwap.test.ts`、テストの素材の作り直し。
- `docs/spec.md` の「ステージ設計」の表で、面 4(id 4)の行の「抵抗 4(最少3)」を「抵抗 4」に、学びはそのまま。

## 受け入れ基準
- [ ] `npm run check` が通る(`allStages.test.ts` の想定解の合格・`kitSpacingProblem` のテストも)
- [ ] 20 面すべてに `kit` があり、`limits`・`allowedValues`・`slots` がない
- [ ] `kitSwap.test.ts` が上の 20 面で例外なしに通る
- [ ] プレビューで確かめる(保存の `lastBoard` に注意): 面 2(id 31)・面 14(id 33)を開くと、はじめに置いてあるのは電池・電流計・交流電源・負荷と固定の線だけで、点線の置き場所がない。面 5(id 3)でトレイの抵抗に 1.8 kΩ・470 Ω・4.7 kΩ だけが出て、「詳細」に部品の一覧が出る。スマホ幅(375 px)で 1 枚

## 対象外
- ワールド 3 以降の面(T260〜T263)
- 部品セットの中身の変更(合わない所があれば実装メモに書いて止まる)

## 実装メモ
- 面 1〜20 を `kit` に(JSON は `limits`・`allowedValues`・`slots` なし)。面 id 4・31・33 は決めたとおり想定解・固定部品・goal・hints を直した。`kitSwap.test.ts` は例外なしで全部品セットの面が通る。
- テスト素材: `kitFixture.ts` に `withoutKit`・`legacyLimitStage` を足し、UI・在庫・診断のテストは T259 の前の上限の面(または部品セットなしの面)で動かした。消したテストはなし(id 31〜33 の「置き場所の印」は `slots` がないことの確認に変えた)。
- 面 4 の想定解を 2 kΩ + 1 kΩ にしたので `targetBaseline.test.ts` は面 4 だけ許容を 1e-8 に(丸めの差 5e-10)。`fixtures.movable.test.ts` は id 31 の OUT と id 33 の電源が動かせるようになった(固定のダイオード・抵抗を外したため)ので一覧から外した。
- プレビュー(375 px): 面 2(id 31)は電池だけ、面 14(id 33)は負荷と交流電源だけで置き場所の点線なし。面 5(id 3)の「目標」の詳細に 470 Ω ×1・1.8 kΩ ×2・4.7 kΩ ×1。セーブは戻した。

