# T110: 自作の問題を遊ぶ・共有する

## 目的
作った問題やもらった問題を一覧から遊べるようにし、URL とファイルで配れるようにする(授業で課題を配る)。

## 読むもの
- `docs/architecture.md` の 7・8.6(結果)・8.11・8.14・10「第 6 回の拡張」の「自作の問題」「URL で共有」「授業モード」
- `tickets/done/T108`・`T109` の実装メモ、`tickets/done/T96-lab-share-url-classroom.md` の実装メモ
- `src/game/stageFile.ts`、`src/game/progress.ts`(`CustomEntry`)、`src/stages/dynamic.ts`、`src/ui/screens/stageSelect.ts`・`src/ui/thumb.ts`、`src/ui/screens/result.ts`、`src/ui/screens/measureController.ts`、`src/ui/app.ts`(`#lab=` を読む所)、`src/ui/state.ts`

## 作るもの
- **一覧**: 面の一覧の実験室のカードの下に「自作の問題」の欄(問題が 1 つ以上あるか、実験室が開いているか、授業モードのときに出す)。カードは題・目標の波形のサムネイル・クリア済みの印。カードの「⋯」で「URL をコピー」「ファイルに書き出す」「消す」(確認あり)。欄の先頭に「ファイルから読む」。自作の問題は鍵をかけない。
- **遊ぶ**: カードを押すと `customStageId(index)` で `setDynamicStage` して `gotoStage`。盤面は保存しない(遊ぶたびに空から)でよい。結果シートは報酬・コインの行を出さず、星は見せる。クリアしたら `recordCustomResult`。「次へ」は出さず「一覧へ」。
- **URL**: `#stage=<encoded>`。起動時と `hashchange` で読み、成功なら `addCustomStage`(同じ key は増えない)してその問題を開く。進み具合・授業モードに関係なく開ける。読んだら URL から消す。失敗は一覧のバナーに理由。
- **ファイル**: `<題>.stage.json` の書き出しと、読み込み(`parseStageFile`)。
- architecture.md の 7・8.11・8.14 を書き換え、10 の T110 を「実装済み」にする。

## テスト
- 一覧の欄を出す条件(純粋な関数)。
- `#stage=` の文字列を読む関数(`#lab=` と共通にしてよい): 種類と中身を返し、壊れていれば理由。
- `recordCustomResult` が星の最高を残す。

## 受け入れ基準
- [ ] プレビューで T109 で作った問題を一覧から遊べ、クリアの印が付く
- [ ] 問題の URL を別のタブ(新しいセーブ)で開くと、その問題がすぐ遊べ、一覧にも入る
- [ ] ファイルの書き出し・読み込みができる
- [ ] `npm run check` が成功する

## 対象外
- 問題の並べ替え・フォルダ分け

## 実装メモ
- 純粋: `game/shareHash.ts`(`shareHashOf`・`decodeShareHash`。`#lab=`/`#stage=` 共通)、`customSectionVisible`・`customKeyAt`(customStages.ts)、`customIndexOf`(stages/custom.ts)。テストは `shareHash.test.ts`。UI は `screens/customList.ts`・`customPlay.ts`・`styles/customList.css`。`watchLabShare` が両方を読む(名前は据え置き)。
- T108・T109 の持ち越しを直した: 信号源の「設定」を custom に、ショップの戻る文言(「問題に戻る」)、結果シートは custom でコイン行・「ショップへ」・「次は」を出さない(試しの面も同じ)、ヘッダーは「面 N」なし。stageSelect のサムネ・星は `stageCardParts.ts` に切り出し。
- プレビューで確認: 一覧から遊ぶ→想定解を置いてクリア(`__cp.loadReference(1000)`)→カードにクリアの印、`#stage=` を新しいセーブで開くと即遊べ一覧にも入る、壊れた URL の帯、消す(確認)、ファイル読み込み(成功・失敗)。URL コピーはクリップボードの許可がなく手でコピーの表示になる点まで。ファイルの書き出しボタンはクリックしていない。
- 気になった点: 自作の問題が 0 件で実験室が閉じていると欄ごと消える(仕様どおり)。コスト行「想定解 N コイン」は自作でも出る。
