// 「学ぶ」の型(T141)。中身は src/learn/data/chapter1.json。
export interface LessonFigure {
  stage: number;
  show: 'fixed' | 'reference';
}

/** value か remove のどちらか一方 */
export interface TweakOption {
  label: string;
  value?: number;
  remove?: true;
}

export type LessonCard =
  | { kind: 'text'; body: string[]; figure?: LessonFigure }
  | { kind: 'choice'; question: string; figure?: LessonFigure; options: { label: string; correct?: true; why: string }[] }
  | { kind: 'number'; question: string; figure?: LessonFigure; unit: string; answer: number; tolerance?: number; hint: string; explain: string }
  | { kind: 'tweak'; stage: number; part: string; prompt: string; options: TweakOption[] }
  | { kind: 'build'; stage: number; prompt: string };

export interface LessonDef {
  id: string; // "c1-ohm"(全章で重ならない。セーブの learned に入る)
  title: string;
  lead: string;
  cards: LessonCard[];
  summary: string[]; // まとめ(1〜4 行)
  stages: number[]; // 「これで解ける」面の id(空でもよい)
}

export interface ChapterDef {
  id: number; // 1 から
  title: string;
  lead: string;
  worlds: number[]; // 見出しに「学ぶ」を出すワールドの id(T145)
  lessons: LessonDef[];
}
