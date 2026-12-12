// 面の id と、画面に出る「ステージ N」(displayNo)の対応を表で出す。
// 使い方: npm run stages            … 全部
//         npm run stages -- 120     … id 120 の行だけ
//         npm run stages -- s117    … 画面のステージ 117 の行だけ
//         npm run stages -- w15     … ワールド 15 の行だけ
// 番号は暗算しない(id 48・49・59 の欠番や、ワールドの途中に足した id があり、ずれ方が一定でない)。
import { readFileSync } from 'node:fs';
import { WORLDS, displayNo } from '../src/stages/worlds.ts';

const dataDir = new URL('../src/stages/data/', import.meta.url);
const title = (id: number): string => {
  try {
    const json = JSON.parse(readFileSync(new URL(`stage${String(id).padStart(2, '0')}.json`, dataDir), 'utf8')) as { title?: string };
    return json.title ?? '';
  } catch {
    return '(JSON なし)';
  }
};

const arg = process.argv[2] ?? '';
const rows: string[] = [];
for (const w of WORLDS) {
  for (const id of w.stages) {
    const no = displayNo(id);
    const keep =
      arg === '' ||
      (/^\d+$/.test(arg) && Number(arg) === id) ||
      (/^s\d+$/.test(arg) && Number(arg.slice(1)) === no) ||
      (/^w\d+$/.test(arg) && Number(arg.slice(1)) === w.id);
    if (keep) rows.push(`id ${String(id).padStart(3)} = ステージ ${String(no).padStart(3)}  ワールド ${w.id}「${w.title}」  ${title(id)}`);
  }
}
console.log(rows.length ? rows.join('\n') : `該当なし: ${arg}(id は数字、画面の番号は s117、ワールドは w15)`);
