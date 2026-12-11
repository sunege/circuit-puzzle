# T83: 出力の再生(一時停止とシークバー)

## 目的
「出力」の演出は 1.2 秒で流れて終わるだけで、止めたり戻したりできない。動画のように**再生・一時停止・シークバーで時刻を動かす**ようにし、盤の上の時刻で変わる表示(電流の流れ・スイッチの記号・LED の光)をその時刻に合わせる。後続の T85(電位の色)・T86(電流の数値)はこの時刻を使う。

## 読むもの
- `docs/architecture.md` の 8.5(`measureController`・`scope.ts`・`.powered`)・8.5b(`flowLayer`・`flowModel`)・8.10(テスター)・T71 のスイッチの記号(`onSwitchTime`)・T46 の LED の光(`ledGlow.ts`)
- `src/ui/screens/measureController.ts`、`src/ui/scope.ts`、`src/ui/board/flowLayer.ts`、`src/ui/board/flowModel.ts`、`src/board/wireFlow.ts`(`sampleIndex`・`wireFlows`)、`src/ui/board/ledGlow.ts`、`src/ui/screens/playBoardTools.ts`(盤の道具の行)、`src/ui/screens/play.ts`、`src/ui/graph.ts`

## 作るもの
- **再生の計算**(純粋。`src/ui/playback.ts`)
  - `PLAY_SPEEDS = [0.5, 1, 2]`、既定 1。`PLAY_MIN_S = 2`。
  - `playLengthS(durationS, speed)` = max(durationS, PLAY_MIN_S) / speed(×1 で 1 秒の面は 2 秒、5 秒の面は 5 秒で流れる)。
  - `advance(t, dtMs, durationS, speed)` = min(durationS, t + durationS × (dtMs / 1000) / playLengthS(durationS, speed))。
  - `stepSize(durationS, big)` = durationS / 200(big なら / 20)。`seekClamp(t, durationS)`。
  - 状態 `PlayPhase = 'first' | 'playing' | 'paused' | 'ended'`。`first` は「出力」直後の 1 回目の再生(グラフの線を左から描いていく今の演出)。
- **再生の時計**(DOM。`src/ui/playbackClock.ts`): `createPlaybackClock({ durationS, onTime(t), onEnd() }): { play(); pause(); toggle(); seek(t); setSpeed(s); time(); playing(); destroy() }`。requestAnimationFrame で `advance` を回し、最後に着いたら止めて `onEnd`。
- **グラフの掃引を時刻で描く**(`scope.ts`): 今の `playScope`(自分で時間を測る)を、`createScope(svg, geometry): { draw(f: number); clear() }`(f = 0〜1 まで描く)に変える。輝点・熱い線(`HOT_FRACTION`)の見た目は今のまま。1 回目の再生は時計の時刻で `draw(t / durationS)` を呼ぶ。
- **グラフの時刻の線**: 1 回目の再生が終わったあとは、出力の線を全部描いたうえに、時刻 t の縦線 `.g-cursor` と、プローブごとの線の上の点 `.g-cursor-dot`、縦線の上端に時刻の札(「2.31 s」)を重ねる(`graph.ts` の座標の変換を使う。`renderGraph` の作り直しなしで動かせるよう、層を分けて位置だけ変える)。
- **再生の操作の行**(`src/ui/screens/transport.ts`)
  - 「出力」で測定した盤面が今の盤面と同じ間(`measureStatus` が `'fresh'`)は、盤の道具の行(−・＋・全体・テスター・範囲・消す)の**代わりに**再生の行を出す。行の高さは変えない(盤の大きさが変わらないように)。
  - 並び: ⏯(再生/一時停止、44 px)・シークバー(`input[type=range]`、残りの幅。0〜durationS、step は `stepSize`)・速さ(「×1」を押すたびに ×0.5 → ×1 → ×2 → ×0.5)・テスター(今のボタンを移す)・✕(「編集に戻る」。再生の行を閉じて道具の行に戻す。測定の結果は残る)。
  - 盤を編集する(部品を置く・動かす・消す・配線・値の変更・元に戻す)と、今までどおり測定が古くなり(stale)、再生の行は道具の行に戻る。再生の行を出している間も、盤の編集はできる。
- **測定の流れ**(`measureController.ts`。400 行を超えるなら再生まわりを `playbackController.ts` に分ける)
  - 「出力」: 今と同じく測定し、`first` で t = 0 から再生する(盤の編集・ヘッダーは今の演出と同じく止める)。グラフのタップは今までどおり「最後まで飛ばす」。
  - 最後に着いたら(または飛ばしたら)、今の合格の光・「一致!」・結果シートへの流れに進み、`ended`(t = durationS)になる。以後は再生の行で自由に動かせる。
  - `ended` で ⏯ を押すと t = 0 から `playing`。`playing` で押すと `paused`。シークバーを動かすと `paused` になり、その時刻へ移る。`paused` から ⏯ で続きを再生、最後に着けば `ended`。
  - `prefers-reduced-motion` では `first` を飛ばし(今と同じ)、⏯ を押しても再生しない(ボタンを出さない)。シークバーと速さは使える。
- **時刻に合わせる盤の表示**: 時刻 t が変わるたびに次を呼ぶ。
  - 電流の流れ: `flow.setTime(t)`。今の 60 時刻の前計算(`FLOW_STEPS`)をやめ、`sampleIndex(sim, t)` の時刻の `wireFlows` をその場で求める(同じ添字は使い回す)。
  - スイッチの記号: `onSwitchTime(t)`。
  - LED の光: 時刻 t の前後 (durationS × 0.05) の平均の電流で `ledBrightness`(`ledGlow.ts` に `meanAround(times, values, t, half)` を足す)。再生の行を閉じたあと・測定前は今の「最後の 20%」のまま。
  - `paused` の間は電流の破線を止める(`flowLayer` に `freeze(on)` を足す)。`ended` と `playing` の間は動かす。
- テスター(8.10): 今は「テスターをオンにすると流れを止める」が、再生の行の中のテスターは流れを止めない。テスターの読みは今のまま(時刻 t の値は T86)。
- テスト: `playLengthS`(0.3 秒の面は ×1 で 2 秒、5 秒の面は 5 秒、×2 で半分)、`advance` が durationS で止まる、`stepSize`、`meanAround` の端の扱い。
- architecture.md の 8.5・8.5b・8.10 を書き換え、10「第 5 回の改善」の T83 を「実装済み」にする。

## 受け入れ基準
- [ ] 面 10「山を作る」(id 7、5 秒)の想定解で「出力」すると、およそ 5 秒かけて線が描かれ、結果シートが出る。グラフのタップで飛ばせる
- [ ] 結果シートを閉じたあと、再生の行で ⏯ を押すと 0 秒から再生され、途中で止められる。シークバーを 2.5 秒に動かすと、回路図の切替スイッチが下側に倒れ、グラフの縦線が 2.5 秒にある
- [ ] 部品を 1 つ動かすと、再生の行が道具の行に戻る。✕ でも戻る
- [ ] 面 12「半分だけ通す」(id 8。10 Hz)の想定解で、一時停止すると破線が止まる。シークバーを 0.025 秒(正の半周期)にするとダイオードから抵抗への配線の破線が濃く、0.075 秒(負の半周期)にすると薄い(`.flow-seg.idle`)
- [ ] 375×812 で、再生の行と道具の行が入れ替わっても盤の高さが変わらない
- [ ] `npm run check` が成功する

## 対象外
- グラフを直接ドラッグして時刻を動かすこと・キーボード・結果シートを自動でたたむこと(T84)
- 電位の色(T85)・電流の数値と時刻 t のテスター(T86)

## 実装メモ
- 再生は `screens/playbackController.ts`(段階・時計・時刻の線・再生の行)に分け、`measureController` は測定と合否だけ。後続の入口は `MeasureController.playback(): PlaybackView | null`(`{ phase, t }`)と option の `onPlayback(view | null)`(時刻・段階が変わるたび。再生の行を閉じた・古くなったら null)。
- 流れの速さの基準 iMax は前計算をやめたので、配線の電流の最大ではなく部品の端子の電流の |最大|(`terminalCurrentMax`)にした。見た目の速さは前とほぼ同じ。
- 速さは画面の中だけ保ち、1 回目の再生もその速さで流す。測定が古くなって道具の行に戻ったあと、元に戻して同じ盤面になっても再生の行は次の「出力」まで出さない。
- 盤を描き直すと流れの層が外れるので、play.ts の `draw` が `measure.reattach()` を呼ぶ(再生の行のテスターの切り替えで外れていた)。シークバーは step(durationS/200)に丸まる(0.025 → 0.0255)。
- reduced-motion の動き(⏯ を出さない)はプレビューで切り替えられず、コードでだけ確かめた。
