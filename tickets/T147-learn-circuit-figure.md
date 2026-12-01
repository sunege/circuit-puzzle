# T147: 回路の図に数値・色・流れ・吹き出し

## 目的
単元の回路の図を、見て分かる図にします。図を大きく読みやすくし、計算した数値の札・電位の色・電流の流れ・部品の強調・問いの吹き出し(「? mA」など)を重ねられるようにします。どれも遊ぶ画面にある仕組み(T66 の流れ・T85 の電位の色・T86 の電流の札・吹き出しの置き場所の探し方)を、操作できない図でも使えるようにしたものです。

## 読むもの
- `docs/architecture.md` の 10「第 10 回: 学ぶの図とメリハリ」(`CircuitFigure`・`FigureCallout`)、8.5b、8.15
- `src/learn/figure.ts`(T146 の `figureBoard`)・`tweak.ts`(`currentText`・`voltageText`・`tweakReadings`)
- `src/ui/staticBoard.ts`、`src/ui/screens/learnFigure.ts`(T146)、`src/ui/screens/reference.ts`(`createReferenceSvg`。見た目を変えない)
- `src/ui/board/potentialLayer.ts`・`flowLayer.ts`・`flowModel.ts`(`flowSource`)・`currentLabels.ts`、`src/board/potential.ts`(`potentialRange`)
- `src/ui/board/labels.ts` の `placeCalloutScored`・`labelSize`(**labels.ts は 399 行。書き足さず、使うだけ**)、`src/ui/board/geometry.ts`(`contentBounds`・`CELL`)
- `src/stages/evaluate.ts`(`evaluateBoard`)、`src/sim/probe.ts`(`readProbe`)

## 作るもの

### 純粋な部分(`src/learn/figure.ts` に足す)
- `figureEvaluation(stage, fig)`: `figureBoard` の盤を `evaluateBoard` に通した結果(図ごとにメモ化してよい)。
- `figureReadings(stage, board, evaluation): { label: string; text: string; anchor: { part: string } | { marker: string } }[]`: 面の `probes` の最後の時刻の値。電流は `fixedPartId` の部品、電圧は `marker` の印に付ける。文字は「電流 9.00 mA」「OUT 6.00 V」(`currentText`・`voltageText`。`tweakReadings` もこれを使うように寄せてよい)。

### 図の描き方(`src/ui/learnCircuit.ts` を新しく作る。`staticBoard.ts` は想定解の図のまま小さく保つ)
- `circuitFigureEl(fig: CircuitFigure): HTMLElement`: `figure.learn-figure` の中に図の SVG と、`caption` があれば `figcaption`。`learnFigure.ts` の `circuit` はこれを呼ぶ。
- **大きさ**: 図は横の中央に置く。表示の範囲は回路の範囲(`contentBounds`)に、吹き出し・札が入るぶんを足したもの。スマホ幅(375 px)で、部品の値の文字・印・札・吹き出しの文字が実寸 12 px 以上に見えること(方法は任せる。図の高さの上限を上げる、図の中だけ文字を大きくする、など。最大の高さの目安はスマホ 300 px・PC 360 px)。
- **`readings`**: `figureReadings` の各行を、付け先のそばに札(`.fig-reading`。角丸の四角に文字。背景 `var(--surface)`、枠 `var(--border)`、文字は等幅の数字)で出す。置き場所は `placeCalloutScored` で部品・配線・値の文字・ほかの札に重ならない所。離れたら引き出し線。
- **`currents`**: 遊ぶ画面の一時停止と同じ電流の札(`createCurrentLabels`)を、最後の時刻で出す。
- **`potential`**: 遊ぶ画面と同じ電位の色(`createPotentialLayer`)を、最後の時刻で塗る。図の下に小さな凡例「赤 = 高い・青 = 低い」(`caption` があれば、その前に)。
- **`flow`**: 遊ぶ画面と同じ流れの破線(`createFlowLayer`。最後の時刻)。`prefers-reduced-motion` では今の層と同じく止まった矢印。カードから外れたら(要素が DOM から外れたら)止める・捨てること(漏らさない)。
- **`highlight`**: その部品の後ろに、`var(--accent)` の太い半透明の縁取り(`.fig-hl`)。
- **`callouts`**: 吹き出し(`.fig-callout`。背景 `var(--accent)`、文字 `var(--accent-text)`、太字、角丸)を、付け先(部品の真ん中・印の点・格子の点)から引き出し線で出す。置き場所の探し方は札と同じで、札と吹き出しどうしも重ならないようにする。吹き出しは札より先に置く(問いの方が大事)。
- 置き場所が見つからない札・吹き出しは、図の外の下に文字の行で出す(消さない。問いの「?」が消えると問いにならない)。
- 数値を重ねる図(`readings`・`currents`・`potential`・`flow`)で `evaluateBoard` に issues があれば Error にする(データのテストで起きないことを守る)。

### 記録
- architecture.md の 8.15 に `circuitFigureEl`・`figureReadings`・クラス名を書き足す。10「第 10 回」に「T147 実装済み」と書く。

## テスト
- `figureReadings`: 1-4 の「色で見る高さ」の図で「電流 3.00 mA」「真ん中 6.00 V」、1-8 の「抵抗ごとに下がる」で「電流 3.00 mA」「OUT1 6.00 V」「OUT2 3.00 V」、1-7 の「何が起きた?」(100 Ω)で「電流 89.9 mA」。
- データ: 第 1 章の回路の図(選択肢の図も)のうち、数値を重ねるものはすべて `evaluateBoard` の issues が空。
- 置き場所の計算を純粋な関数に分けたなら、そのテスト(札と吹き出しが重ならない)。

## 受け入れ基準(プレビューで確かめる。スマホ幅と PC 幅、ライトとダーク)
- [x] どの回路の図も横の中央にあり、部品の値の文字(「1 kΩ」「9 V」)がスマホ幅で無理なく読める
- [x] 1-2 の「回路で見ると」で電流の破線が動く。カードを進めても動きが残らない(次のカードで流れの層が残っていない)
- [x] 1-2 の「電流計は道の途中に」で電流計が強調され、そばに「電流 9.00 mA」の札
- [x] 1-3 の「電流を求める」で、電流計のそばに「? mA」の吹き出し。「抵抗を求める」で、抵抗のない所に「? Ω」、電流計に「10 mA にしたい」
- [x] 1-4 の「色で見る高さ」で、電位の色・凡例・「電流 3.00 mA」「真ん中 6.00 V」の札が重ならずに出る
- [x] 1-6 の「札で確かめる」で、道ごとに 9.00 mA、合わさって 18.0 mA の札
- [x] 1-8 の「切れていると?」で、抵抗のない所に「切れた所の差は?」
- [x] 面の結果の「想定解を見る」の図が今までどおり
- [x] `npm run check` が成功する

## 対象外
- 高さの図・挿し絵(T148)、選択肢の図の並べ方(T149。ただし `circuitFigureEl` は選択肢の中でも使える小ささで描けるようにしておく)
- 遊ぶ画面の見た目は変えない

## 実装メモ
- `figureReadings` の `text` は値だけ(「9.00 mA」)で、札は `${label} ${text}`(tweakReadings と同じ形に合わせた)。電流の札は `createCurrentLabels` を使わず、`labelPaths` から同じ見た目の `.cur-label` を自前の置き場所の計算(`learnCircuitPlace.ts`)で置く(図の中は値の文字を大きくするので、13 px 前提の配置だと重なるため)。
- 12 px 以上にするため: 範囲は `contentBounds` の余白を 0.6 マスに縮め(`pad`・`minCells` の省略可能な引数を足した。遊ぶ画面は既定のまま)、文字は `figureFont`(スマホ幅の縮尺から 16〜22 px)で、印は点を中心に拡大。高さの上限はスマホ 300・PC 360 px のまま。PC では 1-1 の横長の図の文字が 23 px ほどと大きめ。
- 1-8「切れていると?」は、切れた所のまわりに 19 px の吹き出しが入る空きがなく、電池側の配線をまたぐ引き出し線(破線)で左に出る(どこにも置けないときだけ図の下の行 `.fig-rest`)。
- 「動かす」カードの図も `lessonBoardSvg` で同じ大きさ・文字にした。選択肢の図(T149)は `circuitFigureEl` をそのまま使える。flow は svg が DOM から外れた次のフレームで止めて捨てる。
