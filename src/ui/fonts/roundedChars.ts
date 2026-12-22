// ホームの丸ゴシック(T373)に入れる文字を集める。`scripts/font-chars.ts` が一覧を書き出し、テストが欠けを調べる。
// 作り直し方は docs/architecture.md の 9 節。
import { CATALOG } from '../../board/catalog';
import { GOODS } from '../../game/economy';
import { labExampleGroups } from '../../game/labExamples';
import { createInitialSave } from '../../game/progress';
import { allChapters } from '../../learn/chapters';
import { allStages } from '../../stages';
import { WORLDS } from '../../stages/worlds';

/** ボタンと見出しの文字があるファイル。中の日本語は(説明の文のぶんも含めて)全部入れる。コメントは除く。 */
const UI_SOURCES = import.meta.glob<string>(
  [
    '../../game/{labExamplePins,labExamples}.ts', // 回路例の欄の見出し(「最近開いた」など)
    '../chapterNav.ts',
    '../coins.ts',
    '../deskModel.ts',
    '../dialog.ts',
    '../shopGoodsModel.ts',
    '../worldNav.ts',
    '../screens/{customImportSection,customList,dataSheet,debugSection,desk,homeHeader,homeNav,introSheet}.ts',
    '../screens/{labExamples,labExamplesFilterBar,learn,learnModel,shop,shopGoods,stageCardParts,stageSelect,tennis}.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);

/** 文や題を足しても作り直さずに済むように、英数字・かな・よく使う記号は全部入れる。 */
const BASE_RANGES: readonly (readonly [number, number])[] = [
  [0x20, 0x7e], // 英数字と記号
  [0x3041, 0x3096], // ひらがな
  [0x30a1, 0x30fc], // カタカナと長音
];
const BASE_SYMBOLS = '、。・「」『』()【】〜…―×÷±−≒≦≧°℃Ωμ²³π√∞←→↑↓⇔✓✕⋯★☆●○♪';

const stripComments = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/** 丸ゴシックで出る題(面・ワールド・章・単元・品物と飾り・回路例・部品の名前)。 */
export function roundedTitles(): string[] {
  const chapters = allChapters();
  return [
    ...allStages().map((s) => s.title),
    ...WORLDS.map((w) => w.title),
    ...chapters.flatMap((c) => [c.title, ...c.lessons.map((l) => l.title)]),
    ...GOODS.map((g) => g.name),
    ...labExampleGroups(createInitialSave()).flatMap((g) => [g.title, ...g.items.map((i) => i.name)]),
    ...Object.values(CATALOG).map((c) => c.label),
  ];
}

/** 字体に入れる文字(重なりなし・コード順)。改行などの制御文字は入れない。 */
export function roundedChars(): string {
  const chars = new Set<string>(BASE_SYMBOLS);
  for (const [from, to] of BASE_RANGES) for (let c = from; c <= to; c++) chars.add(String.fromCodePoint(c));
  for (const title of roundedTitles()) for (const c of title) chars.add(c);
  for (const source of Object.values(UI_SOURCES)) {
    for (const c of stripComments(source)) if (c.codePointAt(0)! > 0x7e) chars.add(c);
  }
  return [...chars].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!).join('');
}
