# T86: 止めた時刻の電流の矢印と数値・テスターの時刻

## 目的
再生を一時停止しているとき、導線の近くに**電流の向きの矢印と大きさの数値**を出す。テスターも止めた時刻の電圧を読むようにする。「この瞬間、どこにどれだけ流れているか」を読めるようにする。

## 読むもの
- `docs/architecture.md` の 5.5(`wireFlows`・`SegmentFlow`)・8.5(T83・T84 の再生)・8.5b・8.10(テスター・`placeCallout`)
- `src/board/wireFlow.ts`、`src/board/layout.ts`(`pointInfo`)、`src/ui/board/flowLayer.ts`・`flowModel.ts`(`minFlow`)、`src/ui/board/labels.ts`(`placeCallout`・`labelSize`)、`src/ui/tester.ts`、`src/ui/board/testerMode.ts`、`src/ui/format.ts`、`src/ui/screens/measureController.ts`(または `playbackController.ts`)

## 作るもの
- **電流の書式**(`format.ts`): `formatCurrent(amps)` = 絶対値を有効数字 3 桁で、1 A 以上は「1.20 A」、1 mA 以上は「4.50 mA」、それ未満は「120 µA」(1 µA 未満は「< 1 µA」)。符号は付けない(向きは矢印で見せる)。
- **ひと続きの道**(純粋。`src/board/currentPaths.ts`): `currentPaths(flows: SegmentFlow[], board, markers): CurrentPath[]`、`CurrentPath { segments: SegmentFlow[]; amps: number }`。
  - 区間どうしが、ちょうど 2 つの区間だけが集まり、端子・マーカーがない点でつながるとき、同じ道にまとめる(そこでは電流が分かれないので、どの区間も同じ大きさ)。向きは道の最初の区間の from → to にそろえ、`amps` はその向きの正負で持つ。
  - GND レールの区間(`wireId = 'rail'`)は道にしない(数値を出さない)。
- **矢印と数値の層**(`src/ui/board/currentLabels.ts`)
  - 一時停止(`paused`)の間だけ、時刻 t の `wireFlows` から `currentPaths` を作り、|amps| が `minFlow(I_max)`(I_max は測定全体の最大。T66 と同じ)以上の道ごとに 1 つ、札を出す。
  - 札は道の中で最も長い区間の中ほどに、電流の向きの小さな矢印(▶ を区間の向きに回す)と `formatCurrent` の文字。配線と同じ太さの白い縁取りで読めるように。
  - 置き場所は `placeCallout` で、配線・部品・値の文字・他の札と重ならない位置を選ぶ(離れたら引き出し線)。重ならない位置がない札は出さない(数値の大きい順に置く)。
  - 再生(`playing`)・`ended`・再生の行を閉じたときは消す。止めたまま時刻を動かすと出し直す(同じ時刻なら作り直さない)。
- **テスターの時刻**(`tester.ts`・`testerMode.ts`): 再生の行が出ていて `paused` のとき、テスターの吹き出しは時刻 t の電圧(`formatVolts`)と「(2.31 s)」を出し、ミニ波形に t の縦線を引く。「2 点の差」も t の値で出す。それ以外は今までどおり(最後の値と最小〜最大)。
- テスト: `formatCurrent` の境目(0.9995 A・1 mA・999 µA・0.5 µA)。`currentPaths` — 直列の 3 区間が 1 本の道になる、分かれ道で道が分かれる、端子がある点では分ける、向きのそろえ方、レールを除く。
- architecture.md の 5.5・8.5・8.10 に書き足し、10「第 5 回の改善」の T86 を「実装済み」にする。

## 受け入れ基準
- [ ] 面 4「電流を流す」(id 32)の想定解を再生して止めると、電池から出る道に矢印と数値の札が出て、その値が固定の電流計の読み(グラフの値)と合う(値は実装メモに書く)
- [ ] 面 13「なめらかにする」(id 9)で止める時刻を変えると札の数値が変わり、ダイオードが止めている時刻には、ダイオードを通る道の札が消えて、コンデンサから抵抗へ放電する向きの札が出る
- [ ] 375×812 で札が部品や値の文字と重ならない
- [ ] テスターでピンを立てて止めると、その時刻の電圧と時刻が出る。再生すると元の表示に戻る
- [ ] `npm run check` が成功する

## 対象外
- 部品の中を流れる電流の札(配線の札だけ)
- 再生中に数値を出し続けること

## 実装メモ
- 面 4 の想定解を止めると 3 本の道(電池の上・電流計の上・抵抗の下)に札が出て、どれも「9.00 mA」(電流計の 9 mA と一致)。面 13 は 0.8 s などで値が変わる(3.5〜57 mA)。
- 置き場所は `placeCalloutScored`(`placeCallout` に `free` を足したもの)。重ならない位置がなければ札を出さない(狭い配線は札が出ないことがある)。ついでに、値の文字だけでなく鍵の印も避けるようにした(テスターの吹き出しにも効く)。
- `potentialController` が札も持つ(`begin(m, source)`・`setView(view)`。旧 `setTime`)。play.ts は `onPlayback` に `interaction.setPlayback(v)` を足しただけ(399 行のまま)。
- テスターは `InteractionCtx.pausedAt` で止めた時刻を知り、電流の札の外接枠を避ける。引き出し線はほぼ常に引く(`LEADER_MIN` = 8)。
