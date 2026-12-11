# T262: 部品セット 4(ワールド 8〜10)

## 目的
フェーズ 3.50(`docs/spec.md` の「部品セットの面(フェーズ 3.50)」)。T264 の形の部品セット(`StageDef.kit`)を、ワールド 8「論理」・9「電源アダプタ」・10「オーディオアンプ」の 26 面(面 57〜82)に入れる。

## 決めたこと(管理者が試作で確かめた)
- 26 面すべてで、面の JSON から `limits`・`allowedValues`・`slots` を消し(ある面だけ)、下の表の `kit` を入れる(`debut`・`fixedWires` は今のまま)。
- はじめから置いてある部品(信号源・電池・負荷の 100 kΩ / 1 kΩ / スピーカー・入力のスイッチと抵抗・電源アダプタの「前の面の回路」・アンプの「前の面の回路」)は今のまま固定。答えの一部の固定部品はこの 26 面にはない。
- おまけの数: ワールドの最初の 2 面(id 60・61・72・73・80・81)は 1 個、ボス(id 79・85)は 3 個、ほかは 2 個(ワールド 8 にボスはない)。
- 試作の結果: 26 面とも想定解が部品セットで合格し、想定解の値のある部品を部品セットの同じ種類の別の値に 1 つ替えた 43 通りのうち、合格するのは下の「例外」の 6 通りだけ。
- 変圧器・ツェナー・可変抵抗は値の離し方の決まりの外。

### 部品セット(面の並び順)

| 面 | id | 題 | kit |
| --- | --- | --- | --- |
| 57 | 60 | どちらかで 1 | diode 2, resistor 1 [10000] |
| 58 | 61 | 両方で 1 | diode 2, resistor 2 [10000, 100000] |
| 59 | 62 | 逆にする | npn 1, resistor 2 [1000, 10000], led 1, diode 1 |
| 60 | 63 | どちらも 0 のときだけ 1 | npn 2, resistor 4 [1000, 10000, 100000] |
| 61 | 64 | 両方 1 のときだけ 0 | npn 2, resistor 3 [1000, 10000], led 1, diode 1 |
| 62 | 65 | 電圧で開け閉め | nmos 2, resistor 1 [10000] |
| 63 | 66 | 抵抗のいらない NOT | pmos 2, nmos 2 |
| 64 | 67 | CMOS の NAND | pmos 2, nmos 3, resistor 1 [10000] |
| 65 | 68 | NAND だけで XOR | gateNand 5, npn 1 |
| 66 | 69 | 覚える回路 | gateNand 3, npn 1 |
| 67 | 70 | 1 けたの足し算 | gateXor 2, gateNand 3 |
| 68 | 71 | 3 つを足す | gateXor 3, gateNand 4 |
| 69 | 72 | 電圧を下げる | transformer 2 [10, 20] |
| 70 | 73 | 変わる時だけ伝わる | transformer 2 [1, 10] |
| 71 | 74 | 2 つの電圧 | transformer 3 [5, 10, 20], diode 1 |
| 72 | 75 | 両方の山を上へ | transformer 2 [10, 20], diode 5 |
| 73 | 76 | でこぼこをならす | capacitor 3 [0.00001, 0.0001, 0.001] |
| 74 | 77 | 5 V にそろえる | resistor 2 [470, 4700], zener 2 [3.3, 5.1] |
| 75 | 78 | 重くなっても下がらない | resistor 2 [1000, 10000], zener 1 [5.1], npn 1, pnp 1 |
| 76 | 79 | ボス: 5 V の AC アダプタ | transformer 2 [10, 20], diode 5, capacitor 2 [0.00001, 0.001], resistor 2 [1000, 10000], zener 1 [5.1], npn 1 |
| 77 | 80 | 高い音を鳴らす | resistor 1 [100] |
| 78 | 81 | 小さな声を大きく | opamp 1, resistor 3 [1000, 4700, 20000] |
| 79 | 82 | スピーカーを鳴らす力 | npn 1, pnp 1, diode 2, resistor 4 [220, 2200, 10000] |
| 80 | 83 | ダイオードなしでひずみを取る | npn 1, pnp 1, diode 1, resistor 1 [2200] |
| 81 | 84 | 音量つまみ | pot 1 [10000], resistor 2 [1000, 10000] |
| 82 | 85 | ボス: 雑音の乗ったマイク | opamp 1, npn 1, pnp 1, resistor 5 [1000, 10000, 20000], diode 2 |

(「resistor 2 [1000, 10000]」は `"resistor": { "count": 2, "values": [1000, 10000] }`。値のない種類は `{ "count": n }`。面 id 80 は想定解に部品がない(配線だけ)が、おまけの 100 Ω を渡す。)

### 例外(`KIT_SWAP_EXCEPTIONS` に足す)
論理の面は出力を 0 / 1 の高さで判定するので、トランジスタが飽和すればベース・コレクタの抵抗は広く選べる(面 29 = id 23 と同じ、筋の通った別解)。
- id 62: `['p1:resistor:1000', 'p3:resistor:10000']`
- id 63: `['p3:resistor:10000']`
- id 64: `['p1:resistor:10000', 'p2:resistor:1000', 'p3:resistor:1000']`

### テスト
- `kitSwap.test.ts`: 上の例外を足す。面の数のテストは「78 面以上」にする。
- 26 面が部品セットの面で `slots` がないことのテストを足す(T259〜T261 で足した形に合わせる)。
- 既存の面・UI のテストが上の 26 面の `limits`・`allowedValues`・「上限なし」を素材にしている所(`logicStages.test.ts`・`gateStages.test.ts`・`cmosStages.test.ts`・`adapterStages.test.ts`・`adapterRegulatorStages.test.ts`・`transformerStages.test.ts`・`ampStages*.test.ts`・`speakerBurn.test.ts` など)は、テストの意図を保つよう素材を作り直す(`kitFixture.ts` の `withoutKit`・`legacyLimitStage`)。テストを消すときは実装メモに書く。

## 読むもの
- `docs/spec.md` の「部品セットの面(フェーズ 3.50)」
- `docs/arch/stages.md` の 6 節(`kit`・部品セットの面の決まり)
- `tickets/done/T261-kit-worlds-6-7.md` の「実装メモ」
- `src/stages/kit.ts`、`src/stages/kitSwap.test.ts`、`src/stages/kitFixture.ts`
- `src/stages/data/` の上の 26 面の JSON(面 21〜56 の JSON が書き方の手本)

## 作るもの
- 上の 26 面の JSON の手直し、`kitSwap.test.ts` の例外、テストの素材の作り直し。
- JSON は python などで 1 面ずつ書き換え、ほかの面のファイルが変わっていないことを `git diff --stat` で確かめる(macOS の `sed -i` は使わない)。

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] 26 面すべてに `kit` があり、`limits`・`allowedValues`・`slots` がない
- [ ] `kitSwap.test.ts` が上の例外だけで通る
- [ ] `git diff --stat` で変わった面の JSON が上の 26 面だけ
- [ ] プレビューで確かめる(保存の `lastBoard` に注意。確かめたら保存を戻す): 面 76(id 79)のトレイに変圧器 10 : 1・20 : 1 が出て、「詳細」に部品の一覧が出る。面 81(id 84)で可変抵抗を置いてつまみを合わせられる。スマホ幅(375 px)で 1 枚

## 対象外
- ワールド 11 以降の面(T263)
- 部品セットの中身の変更(合わない所があれば実装メモに書いて止まる)

## 実装メモ
- 26 面(id 60〜85)を `kit` に(JSON は python で書き換え、`limits`・`allowedValues` の位置に `kit`)。`kitSwap.test.ts` に例外(id 62〜64)を足し 78 面以上に。`kitWorlds8to10.test.ts` を足した。
- テスト素材: 論理・CMOS・ゲートの `isFreeStage` の確認は `kit` の有無に、トランス・アダプタの `limits` の確認は `kit` に。部品セットにない値(5:1・470 Ω・1 kΩ・22 kΩ など)は `withoutKit(stage)` で確かめるよう直した(消したテストなし)。
- プレビュー(375 px): id 79 のトレイは抵抗 2・コンデンサ 2・ダイオード 5・ツェナー 1・トランジスタ 1・トランス 2、「詳細」に部品の一覧(トランス 10:1・20:1)。id 84 のトレイに可変抵抗 0/1。つまみ操作は ampStages3 のテストで確認。セーブは戻した。
