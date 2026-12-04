# T218: 信号源の新しい波「AM」(変調)

## 目的
ワールド 11「AM ラジオ」の準備。信号源に振れ幅の変調(AM)を付け、アンテナの電波(1〜2 つの局)を作れるようにする。仕様は `docs/spec.md` の「AM ラジオの面(フェーズ 3.38)」。

## 読むもの
- `docs/spec.md` の「AM ラジオの面(フェーズ 3.38)」の「アンテナ」「局」
- `docs/arch/sim.md` の `SourceParams`・`sourceEmf`・`readSourceParams`
- `src/sim/types.ts`(`SourceParams`)、`src/sim/source.ts`
- `src/ui/format.ts`(信号源の文字。「混ざった波」の出し方)、`src/ui/board/symbols.ts`(信号源の記号。`params.extra` で形を変える所)
- `src/ui/screens/sourceSheet.ts`・`src/ui/screens/labMode.ts`(実験室の信号源の設定。「足す波」の行)
- `src/stages/lab.ts` の `labSourceHzMax`・`labDtFor`(実験室の刻み)
- 保存・共有の URL・回路ファイルで信号源の params を読む所(`grep -rn "readSourceParams" src`)

## 作るもの
- **型**: `SourceParams.mod?: { depth: number; hz: number }`(主の波の振れ幅を変調する)と、`extra.mod?`(足す波も同じ)。
  - 起電力 = offset + amplitude·w(hz·t)·(1 + mod.depth·sin(2π·mod.hz·t)) + extra.amplitude·(1 + extra.mod.depth·sin(2π·extra.mod.hz·t))·sin(2π·extra.hz·t)。mod がなければ今と同じ値(既存の全面の数字は変わらない)。
  - `readSourceParams`: depth は 0 以上 1 以下、hz は正。省略は結果に入れない。不正なら fail。雑音(`wave: 'noise'`)に mod は付けない(付いていたら fail)。
- **盤の文字**(`format.ts`): mod があれば 1 行目を「AM ±6 V・5 kHz」、その下に「声 100 Hz」。足す波に mod があれば 2 行目以降に「＋ AM ±6 V・8 kHz・声 150 Hz」のように(行の数と長さは今の札に収まるよう調整してよい)。mod のない信号源は今のまま。
- **記号**(`symbols.ts`): mod があるとき、丸の中の波を「包絡線のある波」(ふくらんだりしぼんだりする正弦波)にする。2 局のときも同じ印でよい。
- **実験室の信号源**: 設定に「AM」の行(なし / 声 100 Hz / 150 Hz / 200 Hz など。深さは 0.5 固定)を足す。足す波にも同じ行(足す波があるときだけ出す)。実験室の刻み(`labDtFor`)はキャリアの Hz で決まるので変えなくてよい(1 周期 40 点。ラジオの選択度は低いが、波の形を見るには足りる)。
- 保存・共有の URL・回路ファイル・自作の問題で mod 付きの信号源が読み書きできる。
- `docs/arch/sim.md`(型と式)、`docs/arch/board.md` の信号源の文字、`docs/arch/ui-lab-learn.md` の信号源の設定を書き換える。

## テスト
- `sourceEmf`: amplitude 6・hz 5000・mod {0.5, 100} で、t = 0.00255(キャリアの山・声の山の近く)は 6 × (1 + 0.5·sin(2π·0.255)) ≈ 9.00 V、t = 0.00755(声の谷の近く)は ≈ 3.00 V(式どおりに計算した値と `toBeCloseTo`)。mod なしは今と同じ値。
- extra.mod: amplitude 6・hz 5000・mod {0.5,100}・extra {6, 8000, mod {0.5,150}} で式どおり。
- `readSourceParams`: depth −0.1・1.5、hz 0、noise に mod を拒む。正しい mod を読む。
- 文字: mod ありの 1 局・2 局の `format.ts` の文字。
- シミュレーション(`simulate`): 上のアンテナ(A 局 ±6 V・5 kHz・声 100 Hz と B 局 ±6 V・8 kHz・声 150 Hz)→ 4.7 kΩ → 2.2 mH と 0.47 µF の並列 → GND、刻み 1e-6・0.03 s で、タンクの振れ幅(10 ms 以降の最大)が 2.0〜2.7 V(試作 2.46 V、A 局だけのとき)。
- 全面と単元の面の想定解の数字が変わらない。

## 受け入れ基準
- [ ] `npm run check` が通り、触ったファイルが 400 行以下
- [ ] プレビューの実験室で信号源を「AM・声 100 Hz」(振れ幅 1 V・500 Hz・観測 0.05 s)にすると、グラフにふくらんだりしぼんだりする波が出て、盤の信号源の記号と文字が AM になる(スクショ 1 枚)

## 対象外
- 高い周波数の面の判定・グラフ(T219)、面(T220〜T222)
- 深さを実験室で選ぶこと(0.5 固定)

## 実装メモ
- 型 `AmMod { depth, hz }`・`SourceParams.mod`・`extra.mod`。式は `source.ts` の `envelope`、読み込みは `readSourceParams`(depth 0〜1・hz 正・noise に mod 不可)。mod なしの数値は変わらない(全テスト 1948 件通過)。
- チケットのテストの「t = 0.00255 は +9.00 V」は符号違い: キャリアの位相は 12.75 周期で谷なので式どおりは −9.0 V(大きさは 9.0)。テストは式どおりの値で比べた。タンクの最大は 2.0〜2.7 V に収まった。
- `board/model.ts` の `sameParams` に mod の比較を足した(これがないと設定シートの変更が盤に入らない)。実験室は `LAB_MOD_HZS`・`LAB_MOD_DEPTH`・`withMod`・`withExtraMod`(`stages/lab.ts`)。雑音を選ぶと mod を外す。`labSweep` の掃引は mod も外す。
- 文字は mod ありで 1 行目「AM ±6 V・5 kHz」、次の行「声 100 Hz」、足す波は「＋ AM ±6 V・8 kHz・声 150 Hz」。記号は `amPath()`(包絡線のある波)。
- 後続: 実験室の刻みは変えていない(キャリア 500 Hz でグラフは最小〜最大の帯になる)。
