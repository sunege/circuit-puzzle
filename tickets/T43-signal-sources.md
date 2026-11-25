# T43: 信号源(方形波・三角波・混ざった波)

## 目的
面の入力が直流の電池か正弦波の交流電源しかない。**方形波・三角波・2 つの周波数が混ざった波**を面の固定部品として置けるようにし、「入力の波を目標の形に変える」面を作れるようにする。

## 読むもの
- `docs/architecture.md` の 3.3・3.4・5.2・6・10(「第 3 回の拡張」の節)
- `src/sim/types.ts`、`src/sim/transient.ts`(`emf`)、`src/board/model.ts`(`PlacedPart.params`)、`src/board/netlist.ts`、`src/board/catalog.ts`、`src/stages/validate.ts`、`src/ui/board/symbols.ts`、`src/ui/board/labels.ts`(部品の文字)

## 作るもの
- **型**
  - `PlacedPart.params` と `ElementSpec` の `acSource` を `SourceParams` に広げる:
    ```ts
    interface SourceParams {
      amplitude: number;            // V
      hz: number;
      wave?: 'sine' | 'square' | 'triangle'; // 省略は sine
      offset?: number;              // V。省略は 0
      extra?: { amplitude: number; hz: number }; // 2 つ目の正弦波を足す(混ざった波)
    }
    ```
  - 起電力: `offset + amplitude·w(hz·t) + extra.amplitude·sin(2π·extra.hz·t)`。`w` は sine = sin(2πx)、square = x の小数部が 0.5 未満なら +1・それ以外 −1(t = 0 で +1。小数部は浮動小数の誤差で境目がぶれないよう `x + 1e-9` で求める)、triangle = 0 で 0 から上がり、1/4 周期で +1、3/4 周期で −1 の三角波。
  - `validateStage` は固定部品の `acSource` の params を検証する(数が有限、hz > 0、wave が 3 つのどれか、extra があれば同じく)。
- **見た目**
  - 記号の丸の中の印を波の形で変える(~・⊓⊔・∧∨)。extra がある波は ~ を 2 つ重ねた印など、混ざっていると分かるもの。
  - 部品の文字は「方形波 0〜5 V・1 Hz」「三角波 ±1 V・2 Hz」「交流 5 V・10 Hz」「混ざった波」のように、種類と大きさが分かるもの(長くなるなら 2 行)。表の書き方は自由に決めてよい。
  - トレイ・ショップには出ない(今の交流電源と同じく `placeable: false`)。
- テスト: 3 つの波の起電力の値(t = 0、1/4 周期、1/2 周期の直後など)、offset と extra、方形波を RC に入れたときの立ち上がりが式に合うこと。
- architecture.md の 3.2・3.3・3.4・5.2 を更新する。

## 受け入れ基準
- [x] 上のテストが通り、今の面 8〜10(sine、params に wave なし)の目標波形が変わらない
- [x] 開発用に面 8 の固定の交流電源を方形波に書き換えた複製で、プレビューの記号と文字が方形波になる(確かめたら元に戻す)
- [x] `npm run check` と `npm run build` が成功する

## 対象外
- プレイヤーが置ける信号源・自由制作(売らない)
- 信号源を使う面(T51 以降)

## 実装メモ
- 波の式とパラメータの検証は `src/sim/source.ts` にまとめ、`validateStage` とセーブの読み込み(`game/save.ts`)の両方が `readSourceParams` を使う。`ElementSpec` の acSource は `SourceParams` を平たく含む形(今までの `amplitude`・`hz` の書き方のまま読める)。
- 文字は「交流 ±5 V・10 Hz」「方形波 0〜5 V・1 Hz」の 1 行(offset 0 は ±、それ以外は 下〜上)。extra があれば 2 行目「＋ ±1 V・200 Hz」で、元が正弦波なら 1 行目を「混ざった波」にした。これまで文字のなかった面 8〜10 の交流電源にも文字が付く。
- 波の印は部品を回しても横向きに見えるよう回し戻す(面 8〜10 の ~ も縦から横に変わった)。丸い記号の文字は記号から少し離す(横 24 px・上下 28 px)。文字の幅は全角を 13 px で数えるようにした(半角だけの今の値の文字は変わらない)。
- 方形波を RC に入れたテストは、後退オイラーが t = 0 から 1 ステップ先に進むぶん(Δt/τ = 1% で 1% 強)を見込んで相対誤差 2% で比べた。
