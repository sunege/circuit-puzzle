# T63: はじめの案内(面 1)

## 目的
面 1 では「盤面をタップして置く」の案内は出るが、**端子から指でなぞって配線を引く**ことと、**「出力」を押して測る**ことは自分で見つけるしかない。初めての人が面 1 で迷わないよう、操作を順に見せる。

## 読むもの
- `docs/architecture.md` の 8.4(配線の操作)・8.5(「出力」)・8.9(`.board-banner` と `onHint`)
- `src/ui/screens/play.ts`、`src/ui/screens/boardBanner.ts`、`src/ui/board/interaction.ts`(`onHint`)、`src/ui/wiring.ts`(`planWire`)、`src/ui/board/render.ts`、`src/stages/types.ts`、`src/stages/validate.ts`、`src/stages/data/stage01.json`

## 作るもの
- `StageDef.coach?: true`(`validateStage` は省略か true だけ受け付ける)。面 1 だけに付ける。
- 案内の段階を盤面から求める純粋な関数 `coachStep(stage, board, markers): 'place' | 'wire' | 'run' | null`(`src/ui/coach.ts`)。
  - `'place'`: 電池がまだ盤にない。
  - `'wire'`: 電池はあるが、+ が OUT に、− が GND に、まだつながっていない。つながりは `boardToNetlist` の節点で判定してよい。
  - `'run'`: つながったが、まだ一度も「出力」していない。
  - `null`: 出力した、または面 1 をクリア済み。
- 見せ方(`coach` の面で、面 1 をクリアしていないときだけ)。
  - `'place'`: バナーに「下のトレイから電池を選んで、盤をタップして置こう」。
  - `'wire'`: 盤の上に、電池の + の端子から OUT までの L 字の点線(`planWire`)と、それをなぞって動く指の印(`.coach-finger`、1.4 秒でくり返す。`prefers-reduced-motion` では動かさず、線と矢印だけ)。バナーに「端子から指でなぞって、線を引こう」。+ が OUT につながったら、− から GND レールへの線に切り替える。
  - `'run'`: 「▶ 出力」ボタンをゆっくり光らせ(`.graph-run.coach`)、バナーに「▶ 出力 を押して、測ってみよう」。
  - 案内の層(`.coach-layer`)は盤の svg の末尾に描き、`pointer-events: none`。部品を選んでいる間・配線中・測定の演出中は隠す。
- 案内のバナーは、置けない理由などの一時的な知らせより弱い(知らせが消えたら戻る)。
- テスト: `coachStep` の各段階(面 1 の盤面を順に作って確かめる)。
- architecture.md の 6・8 に書き足す。

## 受け入れ基準
- [ ] 初期のセーブで面 1 に入ると、置く → 線を引く(指の印が + から OUT へ動く)→ 出力 の順に案内が出て、出力すると消える
- [ ] 電池の向きを逆に置いても、+ の端子から OUT への線が示される
- [ ] 面 1 をクリアしたセーブでは、案内が出ない
- [ ] 375×812 と 1280×800 で、案内が部品・ボタンを隠さない
- [ ] `npm run check` が成功する

## 対象外
- 面 1 以外の操作の案内(新しい素子の説明は T62 のカード)

## 実装メモ
- `coachStep` は第 4 引数 `ran`(出力済みか)を足した。クリア済みの判定は呼ぶ側(`createCoach` の `enabled`)。「出力した」は画面の中だけ覚える(再入場で忘れる)。
- 点線の L 字は `coachPlan` が部品の本体を通らない向きを選ぶ(電池が横置きだと、上へ出てから横へ)。指の印は SMIL の `animateMotion`、reduced-motion では始点に止める。
- 変更: `StageDef.coach`、`InteractionOptions.onRendered`、`MeasureController.onChange/hasRun`、`BoardBanner.setCoach`。play.ts は 397 行。
- 確認: 実ドラッグのツールでは配線が始まらなかったため、配線だけ PointerEvent を JS で送って確かめた。
- 補足(管理者): PC ではトレイが右の列にあるため、place の文言を「下のトレイから」→「トレイから」に変えた。実ドラッグでの配線は後で確認済み。
