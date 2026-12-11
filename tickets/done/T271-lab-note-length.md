# T271: 音響モードの発音時間と余韻

シンセの面では、スイッチの時刻を鍵盤の代わりに使う。たとえば「0.05 s で閉じ、0.35 s で開く」で、閉じている間が鍵盤を押している時間になる。

音響モード(T269)の設定で、このスイッチの時刻を **「発音時間」と「余韻」** の 2 つで決められるようにする。観測時間は「押す時刻 + 発音時間 + 余韻」で自動で決まる。押す長さを変えても、離したあとの減衰まで収まる(2026-12-09 の要望)。

## 読むもの

- `tickets/done/T269-lab-audio-mode.md`(音響モード・`LAB_AUDIO_MAX_S`)
- `docs/arch/ui-lab-learn.md` の 8.14「設定・盤の大きさ・回路のシート」
- `src/board/model.ts` の `SwitchTiming`・`TIMING_VALID_STEP_S`・`MAX_FLIPS`・timing の検査(`validateBoard` の切り替えの時刻)
- `src/stages/labExample.ts`(面の `switchEvents` → 部品の `timing`)
- `src/ui/screens/labSettingsSheet.ts`(`applyLabSettings`・`applyLabResize`。盤と設定を一緒に保存して入り直す形)
- `src/game/progress.ts` の `saveLabBoard`・`saveLabSettings`

## 作るもの

### 1. 純粋な関数(新しく `src/stages/labNote.ts`)

```ts
export interface NoteTiming {
  pressS: number;        // 押す時刻(最初の切り替え)
  noteS: number | null;  // 発音時間(離す時刻 − 押す時刻)。null は離さない
  tailS: number;         // 余韻(観測時間 − 離す時刻)。離さないときは 観測時間 − 押す時刻
}
export const LAB_NOTE_LENGTHS: readonly number[] = [0.1, 0.2, 0.3, 0.5, 1, 2];
export const LAB_TAIL_LENGTHS: readonly number[] = [0.1, 0.25, 0.5, 1];
export function noteTimingOf(board: BoardState, durationS: number): NoteTiming | null;
export function withNoteTiming(board: BoardState, settings: LabSettings, noteS: number | null, tailS: number): { board: BoardState; settings: LabSettings } | { error: string };
```

- **`noteTimingOf`**: 盤の `timing` を持つ部品(switch・spdt)が 1 つ以上あり、次をすべて満たすときだけ値を返す。満たさなければ null。
  - どれも `start: 0`。
  - どれも `flips` が 1 つか 2 つ。
  - どの部品も同じ時刻。
- **`noteTimingOf` の値の丸め**: `noteS`・`tailS` は 1e-9 で丸める(例: 0.6 − 0.35 → 0.25)。
- **`withNoteTiming`**: `timing` を持つ部品すべての `flips` を、`[pressS, pressS + noteS]` か `[pressS]`(離さない)にする。
  - 新しい観測時間は `(離す時刻 または 押す時刻) + tailS` にする。1e-9 で丸め、設定の `dtS` は外す。
  - 新しい観測時間が `LAB_AUDIO_MAX_S` を超えるときは、何も変えず `{ error: '観測時間が 4 秒を超えます' }` を返す。
  - `pressS` は今の値のまま変えない。
  - `pressS + noteS` は `TIMING_VALID_STEP_S` の倍数になる(候補はどれも 0.05 の倍数)。最後に `validateBoard` の timing の検査を通ることをテストで確かめる。

### 2. 設定のシート

**表示する条件**: 音響モードで、`noteTimingOf(盤, durationS)` が値を返すとき。
- このとき、観測時間の行の代わりに、次の 3 つを出す。
  - 文の行: 「観測時間 0.6 s(押すまで 0.05 s + 発音時間 0.3 s + 余韻 0.25 s)」。離さないときは「押すまで + 押したあと」の形にする。
  - **発音時間**の行: `LAB_NOTE_LENGTHS` に `withCurrentValue` を通した値と、最後に「離さない」。
  - **2 つ目の行**: 名前は、離すときは「余韻」、離さないときは「押したあと」。値は `LAB_TAIL_LENGTHS` に `withCurrentValue` を通したもの。
- **選んだとき**: `withNoteTiming` を呼ぶ。
  - error なら `.lab-error` に出し、何も変えない。
  - 成功なら、盤と設定を `saveLabSettings(saveLabBoard(save, board), settings)` で一緒に保存して、入り直す(`applyLabResize` と同じ形。元に戻すの履歴は初期化)。
- **観測時間が変わるとき**: 回路例の札が外れるのは、今の決まりのまま。
- **時刻のスイッチがあっても `noteTimingOf` が null のとき**(形が違う・時刻がそろっていない): 音響モードでは、観測時間の行を今のまま出す。その下に「スイッチの時刻は、スイッチを選んで ⏱ タイミング で決めます」と出す。
- **時刻のスイッチがないとき**: 今のまま、観測時間の行を出す。エフェクターの回路例などがこれに当たる。

### 3. 文書

`docs/arch/ui-lab-learn.md` の 8.14「設定」に、発音時間・余韻の行と `labNote.ts` を書き足す。

## テスト

`stages/labNote.test.ts` に書く。回路例の盤は `stageExampleFile(getStage(id))` で作る。

- **`noteTimingOf`**:
  - id 101(画面の面 98)の回路例の盤と 0.6 → `{ pressS: 0.05, noteS: 0.3, tailS: 0.25 }`
  - id 103(画面の面 100)の盤と 0.3 → `{ pressS: 0.05, noteS: null, tailS: 0.25 }`
  - id 104(画面の面 101)の盤と 0.6 → `tailS: 0.55`
  - 時刻のスイッチがない盤(id 108 の回路例)→ null
  - `flips` が 3 つ、または `start: 1` のスイッチ → null
- **`withNoteTiming`**:
  - id 101 の盤で発音時間 1・余韻 0.25 → `flips: [0.05, 1.05]`・観測時間 1.3・`dtS` なし。盤の timing の検査で問題なし。
  - 発音時間 2・余韻 1 → 観測時間 3.05。
  - 押す時刻を 3 s にした盤で発音時間 1 → error で、盤・設定は元のまま。
  - 離さない・余韻 0.5 → `flips: [0.05]`・観測時間 0.55。
- **解ける**: id 101 の回路例を、発音時間 2・余韻 1(観測時間 3.05 s)・音響モードの設定の `labStageFor` で `evaluateBoard` すると、issues なしで解ける。
  - 管理者の試作では 76251 ステップ・約 0.14 s。

## 受け入れ基準

- `npm run check` が通る。
- プレビューで確かめる。
  - **画面の面 98(id 101)**: 回路例を開いて設定を見る。発音時間 0.3 s・余韻 0.25 s・観測時間 0.6 s の文が出る。
    - 発音時間を 1 s にすると、観測時間 1.3 s になる。「▶ 発音」を押すと、グラフの持続の部分が長くなり、1.3 秒の音を 1 回鳴らす(時刻の線も 1.3 秒かけて右端に着く)。
  - **画面の面 100(id 103)**: 「離さない」と「押したあと 0.25 s」が出る。
  - **エフェクター(画面の面 104 = id 107 など)**: 発音時間の行は出ず、観測時間の行が出る。

## 対象外

- 押す時刻を選べるようにすること(今の値のまま)。
- 2 回以上押す(フレーズを弾く)こと。

## 実装メモ

- `stages/labNote.ts`(純粋)・`screens/labNoteRows.ts`(行と `applyLabNote`)を追加。設定のシートは観測時間の行を `durationRow` に切り出して差し替える形。
- テストの「解ける」は、実験室の stage に合否がないため `issues` なし・`sim` ありで確かめた(id 101・発音時間 2・余韻 1)。
- プレビュー: 画面の面 98 の回路例で文・発音時間 1 s → 観測時間 1.3 s・flips [0.05, 1.05] を確認(観測時間が変わるので回路例の札は外れる)。
