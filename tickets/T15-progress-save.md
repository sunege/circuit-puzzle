# T15: 進行データとセーブ

## 目的
コイン・手持ち・星・面の解放・初登場の支給・購入と売却を扱う純粋なロジックと、localStorage への保存を作る。UI はつながない。

## 読むもの
- `docs/spec.md` の「ゲームループと経済」「素子仕様」
- `docs/architecture.md` の 7(進行と経済)
- `src/game/economy.ts`、`src/stages/types.ts`、`src/board/model.ts`(型だけ)

## 作るもの
- `src/game/economy.ts` に追加: `PART_DEBUT_STAGE`(battery 1、resistor 2、switch 5、capacitor 6、spdt 7、diode 8)。素子がショップで買えるのは、この面をクリアした後
- `src/game/progress.ts`(すべて純粋関数。SaveData を受け取り新しい SaveData を返す)
  - `createInitialSave()`: coins 0、inventory = INITIAL_INVENTORY
  - `canPlay(save, stageId)`: 面 1、または前の面がクリア済み
  - `enterStage(save, stage)`: `stage.debut` があり、まだ支給していなければ手持ちに足して `debutsGranted` に記録。支給した内容も返す(UI で「〇〇をもらった」と出すため): `{ save, granted }`
  - `applyClear(save, stageId, stars, board)`: 初回クリアなら REWARD_FIRST_CLEAR。これまでなかった星 1 つごとに REWARD_PER_STAR。星はそれまでとの論理和で保存。`lastBoard` を保存。`{ save, coinsEarned }` を返す
  - `isPurchasable(save, type)`: PART_DEBUT_STAGE の面がクリア済み、かつ PRICES にある
  - `buy(save, type)` / `sell(save, type)`: 足りない・持っていない・買えない種類なら `Error`。売値 = PRICES × SELL_RATE
  - `placeableCount(save, stage, type, placedCount)`: min(面の上限, 手持ち) − placedCount(0 未満にしない)
  - `saveStageBoard(save, stageId, board)`: クリアしていなくても途中の盤面を `lastBoard` に保存
- `src/game/save.ts`
  - `interface KeyValueStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }`
  - `loadSave(storage)`: キー `circuit-puzzle:save:v1`。ない・JSON が壊れている・形が違うときは `createInitialSave()`(例外を投げない)
  - `writeSave(storage, save)`
  - `exportSave(save): string` / `importSave(text): SaveData`(検証して不正なら `Error`)
  - `parseSave(raw: unknown): SaveData | null` を内部で共有する
- テスト: `progress.test.ts`、`save.test.ts`(storage はメモリ上の偽物を使う)

## 受け入れ基準(すべてテストにする)
- [ ] 初期データ: coins 0、電池 1、抵抗 2。面 1 だけ遊べる
- [ ] 面 1 を星 1 つでクリア → 25 コイン。同じ面を星 3 つで再クリア → +10(初回報酬は二度もらえない)。星 1 つに戻ってもコインは減らない
- [ ] 面 5 に初めて入るとスイッチ 1 個が支給され、2 回目は支給されない
- [ ] 抵抗は面 2 クリア前は買えず、クリア後は 5 コインで買える。コイン不足で買うと Error。売ると 5 コイン戻る
- [ ] `placeableCount`: 面 4(抵抗の上限 4)で手持ち 2・盤面 1 → 1
- [ ] 詰み防止: 面 1〜9 を星 1 つずつで初回クリアしたときのコインの合計(225)が、面 4 と面 10 に必要な追加購入(抵抗 1 個 5 + ダイオード 3 個 120 + コンデンサ 1 個 30 = 155)以上
- [ ] セーブ: 書いて読むと同じデータ。壊れた JSON・別の形のデータは初期データになる。`importSave` は不正な文字列で Error
- [ ] `npm run check` が成功する

## 対象外
- ショップ画面・トレイとの連携(T16)

## 実装メモ
- `SaveData` / `StageStars` / `StageProgress` は `progress.ts` に置いた(save.ts が import)。`PART_DEBUT_STAGE` は economy.ts。
- 売れる・買える種類は PRICES にあるものだけ(acSource・ammeter は Error)。売値は `floor(PRICES × SELL_RATE)`。
- `parseSave` は inventory・stages・lastBoard の中身まで検証する(部品の種類・回転・座標など)。壊れた一部だけを直さず、全体を拒否して初期データに戻す。
- `enterStage` は支給がないとき同じ `save` オブジェクトを返す。T16 以降は面に入るたびに呼べばよい。
- UI・ショップとの連携は未着手(T16)。localStorage の実体はまだどこからも渡していない。
