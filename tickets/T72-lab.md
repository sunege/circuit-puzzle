# T72: 実験室(自由に組んで波形を見る)

## 目的
面の中では目標があり、部品も面の上限に縛られる。目標なしで「この部品をこうつないだらどうなる?」を試せる場所がほしい。ワールド 1 のボス(面 10)をクリアすると開く**実験室**を作る。手持ちの部品で自由に組み、OUT1・OUT2 の波形を見られる。判定・報酬はない。

## 読むもの
- `docs/architecture.md` の 6(`StageDef`・自由な面)・7(SaveData・`parseSave`)・8.1(画面と遷移)・8.5(グラフ)・8.6(結果・ヒント)・8.11(面の一覧)・T67 の試し表示
- `src/stages/types.ts`、`src/stages/index.ts`(`getStage`)、`src/stages/validate.ts`、`src/stages/target.ts`、`src/game/progress.ts`、`src/game/save.ts`、`src/ui/state.ts`(`gotoStage`)、`src/ui/screens/play.ts`、`src/ui/screens/stageSelect.ts`、`src/ui/graph.ts`、`src/ui/costLine.ts`、`src/sim/source.ts`

## 作るもの
- **実験室の定義** `src/stages/lab.ts`: `LAB_STAGE_ID` = 900、`LAB_STAGE: StageDef`(`validateStage` を通す)。`StageDef.lab?: true` を足す。
  - 盤は 15×13、GND は y = 12。マーカーは OUT1 (12,3)・OUT2 (12,8)。プローブは OUT1・OUT2 の電圧。
  - 固定部品は電池 9 V(id `b1`、(0,8) rot 90)と信号源(id `v1`、(3,10) rot 90、既定 `{ wave: 'sine', amplitude: 5, hz: 1 }`)。
  - `limits` なし(自由な面)。観測時間 2 秒、`dtS` 2e-4。
  - judge は waveform 0.05(使わない)、`reference` は空。hints は 1 個、`circuitName` は「実験室」。
  - `allStages()` には入れない(面の数・星・全面クリアに数えない)。`getStage(LAB_STAGE_ID)` は返す。
- **進行**
  - `canPlayLab(save)` = 面 10 をクリア済み。
  - `SaveData` に省略できる `lab?: { board?: BoardState; source?: SourceParams }` を足す。version は上げない。`parseSave` で検証し、不正ならその項目だけ捨てる。
  - 実験室の盤面はここに保存する(`stages` には入れない)。
- **画面**(`play.ts` を `stage.lab` で分ける。400 行を超えるなら、実験室の差分を `screens/labMode.ts` などに分ける)
  - ヘッダーは「実験室」。ヒントのボタンの代わりに「信号源」ボタン。
  - グラフは目標・帯・判定区間を描かない。「出力」で OUT1・OUT2 の線を描き(T67 の試し表示も効く)、見出し行に各点の最小〜最大を出す。
  - 合格・結果シート・星・コイン・コストの目安(`costLine`)は出さない。
  - 「信号源」ボタン(と、固定の信号源のタップ)でポップアップを開き、信号源を選ぶ。
    - 波の形: 正弦・方形・三角。
    - 大きさ: 1・2・5・9 V。
    - 速さ: 0.5・1・2・5・10・20 Hz。
    - 選ぶと `save.lab.source` を書き換え、固定の `v1` の `params` に反映して評価し直す。
  - 電池は固定の 9 V だけ(自由な面と同じく、手持ちの電池は置けない)。
- **入口**: 面の一覧の先頭(ワールドの見出しの上)に「🔬 実験室」のカード。面 10 未クリアなら薄くして「面 10 をクリアすると開く」(T73 のあとは表示の番号で)。
- テスト: `LAB_STAGE` が `validateStage` を通る、`allStages()` に入らない、`canPlayLab`、`lab` 付きのセーブの往復と不正な `lab` の捨て方。
- architecture.md の 6・7・8 に書き足す。

## 受け入れ基準
- [ ] 面 10 をクリアしたセーブで、一覧の先頭から実験室に入れる。未クリアでは入れない
- [ ] 手持ちの抵抗・コンデンサで RC を組み、信号源を「方形・5 V・2 Hz」にして出力すると、OUT1 に丸まった方形波が出る
- [ ] 一覧の星の合計・全面クリアの判定・e2e が実験室の影響を受けない
- [ ] 実験室を出て入り直すと、盤面と信号源の設定が残っている
- [ ] 375×812 と 1280×800 で崩れない
- [ ] `npm run check` が成功する

## 対象外
- 実験室の回路の共有・書き出し
- 電流計・信号源を手持ちから置くこと

## 実装メモ
- `LAB_STAGE` は `validateStage` に生の定義を通して作る(`lab: true` を `validate.ts` が受ける)。`getStage(900)` だけが返し、`allStages()` には入れない。
- 盤面は `save.lab.board`、信号源は `save.lab.source`。`saveLabBoard` が盤面の `v1` の params も `source` に写すので、信号源の変更を元に戻しても保存と食い違わない。変更は `setLabSource`(履歴に積む)。
- グラフ・見出し・手がかり・合格は `stage.lab` で分岐(`graph.ts` `labParts.ts` `measure.ts` `measureController.ts`)。400 行対策で `playHistory.ts`(元に戻す・やり直す・全消去)を `play.ts` から分けた。
- 確認: 方形 5 V・2 Hz の RC(10 kΩ・10 µF)で OUT1 が丸まった方形波、375×812 と 1280×800 で崩れなし。面 10 未クリアでは薄く押せない。後続(T73): 一覧のカードの文言「面 10」は表示の番号に替える(`LAB_UNLOCK_STAGE` と `stageSelect.ts` の `labCard`)。
