# T371: ワールドの絵・目次・見出しと飾りの棚

## 目的
ワールドに飾りと同じ画風の絵を付けて見分けやすくし、棚と見出しの線をなくす。

## 読むもの
- `docs/spec/3.73-home-look.md` の 5・6 節
- `docs/spec/3.73-mock/mock.ts` の `W`・`worldIcon`、`mock.css` の `.worlds`〜`.lb`・`.shelf`・`.orn`・`.strip`
- `src/ui/sectionNav.ts` の `SectionNavItem`、`screens/sectionNavView.ts`、`worldNav.ts`、`styles/sectionNav.css`
- `stageSelect.ts` の `worldSection` と `mountStageSelect`、`screens/desk.ts` の組み立て、`styles/desk.css`
- `docs/arch/ui-tools.md` の目次の段落、`docs/arch/ui-shop.md` の「作業机の飾り」

## 作るもの
- `src/ui/worldIcons.ts`: `worldIcon(id): SVGSVGElement`(15 個。12 はシンセのキットの絵を使う)とテスト(全ワールドに絵がある)
- 目次: 項目に絵(省ける)。パズルの一覧だけが渡し、学ぶの章と回路例は番号だけ。棒(`.section-nav-bar`)はホームの見た目では出さない。🔒 は T369 の錠前の SVG
- 見出し: 絵・番号・題・星・「学ぶ」。`.stage-world-range` は外す。まだ開いていないワールドの「ステージ N をクリアで開く」は残す
- 棚: PC は飾りごとの棚板。1320 px 未満は一覧のスクロールの箱の先頭へ移す。**セーブが変わって一覧を描き直しても、棚の横スクロールの位置と飾りの動きが途切れない**ように、カードだけを描き直す入れ物を分ける

## 受け入れ基準
- [ ] `npm run check` が通る
- [ ] プレビュー(PC 幅 1400・ダーク): 目次に 15 の絵が並び、スクロールに合わせて選んでいる項目が動く。押すとその見出しが一覧の一番上に来る(スクショ 1 枚)
- [ ] 375 と 1000: 棚が一覧と一緒に流れ、目次は残る。目次から飛ぶ位置・面から戻ったときの位置が棚の高さぶんずれない
- [ ] 飾りの動き・音の ON/OFF・吹き出し・連鎖・テニス・テスターで測る・キットの入口が、PC の棚と狭い棚の両方で前と同じに動く
- [ ] 飾りが 1 つもないときの案内の札が両方の幅で読める

## 対象外
- 飾りの絵の描き直し・遊びの追加、学ぶの章に絵を付けること

## 実装メモ
