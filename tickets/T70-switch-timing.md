# T70: スイッチのタイミングを決める

## 目的
今はスイッチ・切替スイッチの開け閉めの時刻が面ごとに決まっていて、盤のすべてのスイッチに同じ時刻が入る(`stage.switchEvents`)。**部品ごとに「最初の状態」と「切り替える時刻」を持たせ、決められる面ではプレイヤーが設定できる**ようにする。グラフから時刻を読み取って合わせる、という新しい試行錯誤が生まれる(面は T77 で足す)。

## 読むもの
- `docs/architecture.md` の 3.2(スイッチの状態の約束)・3.4(`SwitchEvent` `SpdtEvent`)・5.2・5.4(`boardToNetlist` の `switchEvents`)・6(`switchEvents`)・7(セーブの盤面の検証)・8.3・8.6(調整のポップアップ・`valueSlider` の長押し)・8.8(`switchMarks`)・8.9(ツールバー)
- `src/board/model.ts`、`src/board/netlist.ts`、`src/stages/types.ts`、`src/stages/validate.ts`、`src/game/save.ts`、`src/ui/graph.ts`(`switchMarks`)、`src/ui/board/selection.ts`、`src/ui/board/toolbar.ts`、`src/ui/board/adjustPopover.ts`、`src/ui/popover.ts`、`src/ui/placement.ts`(`placeCheck`)

## 作るもの
- **型**(`model.ts`)
  - `SwitchTiming { start: 0 | 1; flips: number[] }`。
    - start: スイッチは 0 = 開・1 = 閉、切替スイッチは 0 = a(上側)・1 = b(下側)。
    - flips: 切り替える時刻(秒)。強い昇順で、各値は `TIMING_STEP_S` = 0.1 の倍数(誤差 1e-9)、0 より大きい。最大 `MAX_FLIPS` = 4 個。
  - `PlacedPart.timing?: SwitchTiming`。switch・spdt だけが持てる。
  - `setPartTiming(board, id, timing): BoardState`(固定部品・switch/spdt でない部品・同じ値なら元の盤面)。
  - 交換・移動・回転では残す。
  - `validateBoard` は timing の形を調べる。`BoardConstraints.durationS?` があれば、flips < durationS も調べる(`constraintsOf` が渡す)。
- **面の側**
  - `stage.switchEvents` を持つ面(今の面 5・6・7・14・16・17・18)は「**時刻が決まっている面**」。部品の timing は使わず、今までどおり `switchEvents` をすべてのスイッチに付ける。置いたスイッチに timing は付けない。
  - `switchEvents` を持たない面は「**時刻を決められる面**」。スイッチを置くと、既定の timing `{ start: 0, flips: [d] }` を付ける。d = 観測時間の 1/3 を 0.1 秒に丸めたもの(最小 0.1)。
  - `isTimingLocked(stage): boolean` を `types.ts` に置く。
  - `validateStage`: `reference` の部品の timing を同じ規則で調べる。時刻が決まっている面の `reference` が timing を持てば拒否する。
- **ネットリスト**(`netlist.ts`)
  - 時刻を決められる面では、部品の timing からイベントを作る。switch は start 1 なら `{ t: 0, closed: true }` から始め、flips ごとに反転。spdt は start 1 なら `{ t: 0, to: 'b' }` から。timing がない部品はイベントなし(開・a のまま。前の版のセーブの盤面と同じ振る舞い)。
  - 純粋な `partSwitchEvents(part, ctx): SwitchEvent[] | SpdtEvent[]` を export する(T71 の見た目も使う)。
  - `NetlistContext` に `timingLocked: boolean` を足すか、`switchEvents` の有無で決める(どちらにしたか実装メモに書く)。
- **セーブ**: `save.ts` の盤面の検証で timing を受け入れる(形が不正ならその盤面を含むセーブは不正。7 の規則と同じ扱い)。SaveData の version は上げない(省略できる項目なので、古いセーブはそのまま読める)。
- **UI**
  - ツールバーに「⏱ タイミング」(`data-action="timing"`。switch・spdt だけ。固定のスイッチにも出す)。押すとポップアップ(`board/timingPopover.ts`、`.popover.timing-popover`、見出し「スイッチのタイミング」)。
  - 中身の上段: 観測時間ぶんの帯(`.timing-strip`。開/閉、a/b の区間を色で塗り、目盛りは 0.5 秒か 1 秒ごと)。
  - 「最初: [開|閉]」(spdt は「[上|下]」)の切り替え。
  - 切り替えの時刻の一覧。1 行が「1.0 秒 [−][＋] ✕」で、0.1 秒ずつ動き、前後の時刻を越えない。
  - 「＋ 切り替えを足す」は、最後の時刻 + 0.5 秒(観測時間を越えるなら越えない最大の位置。置けなければ押せない)。
  - 1 回の変更で履歴に 1 件。−/＋ の長押しは調整のスライダと同じ(動かしている間は override で描き、離したら 1 件)。
  - 時刻が決まっている面・固定のスイッチでは、同じ帯を読み取り専用で出し、「この面では時刻が決まっています」と添える。
- **グラフの縦の点線**(`switchMarks`): 時刻を決められる面では、盤のスイッチ・切替スイッチの timing から作る(「S1 閉」「S1 開」「切替 → 下」など。部品が 2 つ以上なら S1・S2 で区別。番号は盤の部品の並び順)。決まっている面は今のまま。
- T62 のスイッチ・切替スイッチのカードの points を「閉じる時刻は面で決まっているか、『タイミング』で決める」に直す。
- テスト: `setPartTiming`、`validateBoard` の timing の検査、`partSwitchEvents` の変換(switch/spdt × start 0/1)、時刻を決められる面での netlist、セーブの往復。
- architecture.md の 3.4・5.2・5.4・6・7・8.8・8.9 を書き換える。

## 受け入れ基準
- [ ] 自由な面(例: 面 12)でスイッチを置き、タイミングで「最初: 開、1.0 秒で閉」にして出力すると、グラフの 1.0 秒に縦の点線が出て、そこから波形が変わる
- [ ] 面 5 では「⏱ タイミング」が読み取り専用で、1 秒で閉じる帯が見える。結果は今と同じ
- [ ] 面 1〜30 の想定解の判定結果が変わらない(既存のテストが通る)
- [ ] timing を持つ盤面を保存して入り直すと、同じ timing で戻る
- [ ] `npm run check` が成功する

## 対象外
- スイッチの記号の開け閉めの見た目(T71)
- タイミングを使う新しい面(T77)

## 実装メモ
- 時刻が決まっている面かは `NetlistContext.switchEvents` の有無で決めた(`timingLocked` は足していない)。`partSwitchEvents` は `board/netlist.ts`、`isTimingLocked` は `stages/types.ts`。
- `placeCheck` が時刻を決められる面でスイッチ類に `defaultTiming` を付ける(`StageLike` に `switchEvents?` `durationS?` を足した。`devPlace` は timing を付けない)。
- 固定部品は選択できないため、固定のスイッチ(面 14・16〜18)の「⏱ タイミング」はツールバーから開けない(帯は `readOnly` でコードだけ対応)。面 5・6・7 のプレイヤーのスイッチでは読み取り専用で開く。
- `switchMarks(stage, board?)`(`ui/graphMarks.ts`、graph.ts から再 export)と `GraphInput.board`。400 行対策で `selection.ts` から `selectionPop.ts` `selectionKeys.ts` を分けた。
- 面 12 で「最初 開・1.0 秒で閉」を設定し、グラフ 1.0 秒に点線と波形の変化を確認。出力が開放のとき開いたスイッチの先は電源に追従する(モデルの仕様どおり)。
