import { terminalPositions } from './model';
import type { BoardState, GridPoint, Marker } from './model';
import type { SegmentFlow } from './wireFlow';

// 分かれ道のないひと続きの配線(T86)。純粋な計算で、DOM には触れない。

export interface CurrentPath {
  /** 道をたどる向きにそろえた区間(各区間の from → to がつながって並ぶ。amps は道の amps と同じ) */
  segments: SegmentFlow[];
  /** 道の向き(最初の区間の from → to)に流れる電流 [A]。逆向きなら負 */
  amps: number;
}

const key = (p: GridPoint): string => `${p.x},${p.y}`;

/**
 * 区間どうしが、ちょうど 2 つの区間だけが集まり、端子・マーカーがない点でつながるとき、同じ道にまとめる
 * (そこでは電流が分かれないので、どの区間も同じ大きさ)。GND レールの区間は道にしない。
 * 道の向きは最初の区間の from → to。最初の区間は、入力の並びで先に出てくるほう。
 */
export function currentPaths(flows: readonly SegmentFlow[], board: BoardState, markers: readonly Marker[]): CurrentPath[] {
  const fixed = new Set<string>(); // 端子・マーカーのある点(ここでは道を切る)
  for (const part of board.parts) for (const t of terminalPositions(part)) fixed.add(key(t));
  for (const m of markers) fixed.add(key(m));

  const segs = flows.filter((f) => f.wireId !== 'rail' && (f.from.x !== f.to.x || f.from.y !== f.to.y));
  const at = new Map<string, number[]>(); // 点 → そこに端を持つ区間
  segs.forEach((f, i) => {
    for (const p of [f.from, f.to]) {
      const list = at.get(key(p));
      if (list) list.push(i);
      else at.set(key(p), [i]);
    }
  });
  /** 点 p でつながる、もう 1 つの区間(つながらなければ -1) */
  const through = (p: GridPoint, self: number): number => {
    const list = at.get(key(p));
    if (!list || list.length !== 2 || fixed.has(key(p))) return -1;
    return list[0] === self ? list[1] : list[0];
  };

  const used = new Array<boolean>(segs.length).fill(false);
  const paths: CurrentPath[] = [];
  segs.forEach((first, start) => {
    if (used[start]) return;
    used[start] = true;
    // start から from 側・to 側へ、のびるだけたどる。signed = 道の向きに沿った電流
    const forward: SegmentFlow[] = [{ ...first }];
    for (let end = first.to, cur = start; ; ) {
      const next = through(end, cur);
      if (next < 0 || used[next]) break;
      used[next] = true;
      const f = segs[next];
      const same = key(f.from) === key(end);
      forward.push(same ? { ...f } : { wireId: f.wireId, from: f.to, to: f.from, amps: -f.amps });
      end = same ? f.to : f.from;
      cur = next;
    }
    const backward: SegmentFlow[] = [];
    for (let end = first.from, cur = start; ; ) {
      const next = through(end, cur);
      if (next < 0 || used[next]) break;
      used[next] = true;
      const f = segs[next];
      const same = key(f.to) === key(end); // end に to が着く向き = 道の向きと同じ
      backward.unshift(same ? { ...f } : { wireId: f.wireId, from: f.to, to: f.from, amps: -f.amps });
      end = same ? f.from : f.to;
      cur = next;
    }
    const amps = first.amps;
    const segments = [...backward, ...forward].map((f) => ({ ...f, amps }));
    paths.push({ segments, amps });
  });
  return paths;
}
