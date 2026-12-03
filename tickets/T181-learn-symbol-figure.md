# T181: 回路記号の図(`symbol`)と、初登場の素子の記号カード

## 目的
フェーズ 3.28(学ぶの記号と言い換え)。ゲート 33 の確認でユーザーから:
- 「学ぶ」で初めて出る素子は、その単元の最初の方で**回路記号**を説明してほしい。
- 抵抗は、このゲームのギザギザの記号のほかに**四角の記号**があることも書いてほしい。
- 言い換えのある言葉(方形波 = 矩形波、SR ラッチ = RS フリップフロップ など)は初出に注釈を。

言い換えの注釈は管理者(Opus)が `chapterN.json` に済ませた。記号のカードは、新しい図の種類 `symbol` を使うので、管理者が **`src/learn/data/next/chapterN.json`**(今の章のデータに記号のカードを差し込んだもの。1〜7・9・10 章)に用意した。このチケットで `symbol` の図を作り、next/ の章のデータに差し替える。

差し込んだカード(すべて `kind: 'text'`。題と場所):

| 単元 | 題 | 場所 |
| --- | --- | --- |
| 1-1 | 電池と GND の記号 | 「0 V の床 = GND」のあと |
| 1-2 | 抵抗と電流計の記号(ギザギザと四角) | 「回路で見ると」の前 |
| 2-1 | スイッチの記号(開いている・閉じている) | 「スイッチは道の開け閉め」のあと |
| 2-2 | コンデンサの記号 | 「電気をためる部品」のあと |
| 2-4 | 切替スイッチの記号 | 「切替スイッチ」のあと |
| 3-1 | 交流電源の記号(電池と並べる) | 「行ったり来たりする電気」のあと |
| 3-2 | ダイオードの記号(アノード・カソード) | 「一方通行の弁」のあと |
| 4-1 | 可変抵抗の記号 / 可変コンデンサの記号(2 枚) | 「つまみで変わる抵抗」・「容量を回す部品も」のあと |
| 4-2 | 信号源の記号 | 「信号源」のあと |
| 5-1 | コイルの記号 | 「ぐるぐる巻いた線」のあと |
| 6-1 | LED の記号 | 「光るダイオード」のあと |
| 6-2 | ツェナーダイオードの記号 | 「あふれ口のダイオード」のあと |
| 6-3 | トランジスタの記号 | 「3 本足の部品」のあと |
| 7-1 | オペアンプの記号 | 「三角の部品」のあと |
| 9-6 | NPN と PNP の記号 | 「PNP は裏返し」のあと |
| 10-4 | FET の記号 | 「FET は電圧で開く」のあと |
| 10-5 | 四角のゲートの記号(JIS/IEC) | 「XOR(ちがうときに 1)」のあと |

## 読むもの
- `src/learn/data/next/chapter1.json` の「抵抗と電流計の記号」と、chapter10 の「四角のゲートの記号」(図の書き方の例。ほかのカードは差し替えたあと画面で見ればよい)
- `src/learn/types.ts`(`LessonFigure`・`TableFigure`)・`src/learn/validate.ts`(図の `kind` の分岐。275 行)
- `src/ui/screens/learnFigure.ts`(`figureEl`)・`src/ui/learnTable.ts`(小さな図の作りの例)
- `src/ui/board/symbols.ts`(`symbolShapes(type, params, rot, state)`・`SYMBOL_LETTER`)・`src/ui/traySymbol.ts`(`symbolIcon`。記号を小さな svg にする例)
- `src/ui/board/render.ts` の `renderRail`(接地記号の線)
- `src/board/catalog.ts`(部品の端子の名前と位置)
- `src/ui/styles/learn.css` の `.learn-figure`
- 単元のカードの数のテスト: `src/learn/learn.test.ts`・`chapter5.test.ts`〜`chapter10.test.ts` の `cards.length`

## 作るもの
### 図の型 `symbol`(`types.ts`・`validate.ts`)
```ts
export interface SymbolItem {
  part?: PartType;      // 盤と同じ記号
  ground?: true;        // 接地記号(GND)
  alt?: 'resistor-box' | 'gate-and-box' | 'gate-or-box' | 'gate-not-box' | 'gate-xor-box'; // このゲームでは使わない書き方
  label: string;        // 記号の下の名前(12 文字くらいまで)
  wave?: 'sine' | 'square'; // part が acSource のときの丸の中の波
  closed?: true;        // part が switch のとき、閉じた形
  pins?: true;          // 端子の名前を出す
}
export interface SymbolFigure { kind: 'symbol'; items: SymbolItem[] /* 1〜4 個 */; caption?: string }
```
- `part`・`ground`・`alt` は**ちょうど 1 つ**。`wave` は acSource だけ、`closed` は switch だけ。`items` は 1〜4 個。ちがえば今の図と同じ形の日本語のエラー。
- `LessonFigure` に足す。`format.test.ts`(文のカードに図が要る)などが通ること。

### 描く(新しいファイル `src/ui/learnSymbol.ts`。`figureEl` の分岐に足す)
- 記号ごとに 1 つのタイル(記号の svg + 下に `label`)を横に並べる。スマホ幅(375)で 4 つが 1 行か 2×2 に収まり、はみ出さない。PC 幅でも大きくなりすぎない(タイルの記号は 80〜120 px 幅くらい)。
- `part` は盤と**同じ** `symbolShapes`(acSource は `wave` を `params` に、switch は `closed` を `state` に)と `SYMBOL_LETTER`(電流計の A)で描く。線の太さ・色は盤の記号と同じ見た目で、**ダークでも見える**(盤の CSS の色の変数を使う)。
- `ground`: `renderRail` と同じ形の接地記号(縦線 + 3 本の横線)。
- `alt`(新しく描く。盤では使わない):
  - `resistor-box`: 横長の長方形(ギザギザの抵抗と同じ幅・端子の位置)。
  - `gate-*-box`: 正方形に近い長方形の中に印(AND は `&`、OR は `≥1`、NOT は `1`、XOR は `=1`)。NOT は出力に小さな丸。入力は AND・OR・XOR が 2 本、NOT が 1 本、出力は 1 本。
- `pins`: 端子のそばに名前を小さく(12 px 以上に見える)出す。名前:
  - battery: `+`・`−`(記号にすでに + があるなら − だけ足す)
  - diode・led・zener: アノード・カソード
  - npn・pnp: ベース・コレクタ・エミッタ
  - nmos・pmos: ゲート・ドレイン・ソース
  - opamp: −入力・+入力・出力
  - pot: a・b・w
  - spdt: 共通・a・b(catalog の端子の名前に合わせる)
  - 端子の位置は `catalog.ts` の端子の座標から取る(回転なし)。名前どうし・線と重ならない。
- 記号を `role="img"`、`aria-label` に名前(「抵抗」「抵抗(四角)」…)。`caption` は今の図と同じ出し方。
- 図の中のすべての文字は、スマホ幅で **12 px 以上**に見える。

### データを差し替える
- `src/learn/data/next/chapterN.json` で `src/learn/data/chapterN.json` を上書きし、`next/` を消す(**文や図の中身は変えない**)。
- カードの数が変わった単元のテスト(`cards.length` の配列)を新しい数に直す。題で探すテスト(`figsOf` など)はそのまま通るはず。
- セーブは単元の id だけを覚えるので(カードの番号は覚えない)、セーブの移行は要らない。

## テスト
- `validate`: `symbol` の図を読める。`part`・`ground`・`alt` が 0 個・2 個、`wave` が acSource 以外、`items` が 0 個・5 個はエラー。
- 全章のデータに `symbol` の図が 18 枚あり、全部 `parseChapter` を通る。
- 描く部分の純粋な所(端子の名前の位置を決める関数など)を分けたら、そのテスト(名前どうしの箱が重ならない)。
- 既存のテストがすべて通る。

## 受け入れ基準(プレビューで確かめる。スマホ幅 375 と PC 幅 1100)
- [ ] 1-2 の「抵抗と電流計の記号」で、ギザギザの抵抗・四角の抵抗・電流計(A)が並び、名前が読める
- [ ] 6-3「トランジスタの記号」・7-1「オペアンプの記号」・10-4「FET の記号」で、端子の名前が線や互いに重ならず読める
- [ ] 10-5「四角のゲートの記号」で、4 つの四角に &・≥1・1・=1 が読め、NOT の丸が見える
- [ ] 2-1「スイッチの記号」で、開いた形と閉じた形が見分けられる。4-2「信号源の記号」で方形波と正弦波が見分けられる
- [ ] 差し込んだ 18 枚の全部を開き、はみ出し・重なり・小さすぎる文字がない(一時スクリプトで、記号の図の `text` の見た目の px を測って実装メモに最小値を書く)
- [ ] ダークでも記号の線と文字が見える
- [ ] 記号の盤の記号と同じ形である(1-2 のあとの回路の図と見比べる)
- [ ] `npm run check` が成功する

## 対象外
- カードの文・題・差し込む場所の変更(おかしいと思ったら実装メモに書いて止める)。
- 遊ぶ盤・実験室に四角の記号を出す切り替え。
- 第 8 章(新しい素子が出ない)。

## 実装メモ
