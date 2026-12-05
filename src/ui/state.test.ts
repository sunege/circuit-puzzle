import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { createInitialSave } from '../game/progress';
import { LAB_STAGE_ID } from '../stages/lab';
import { clearLearnFocus, clearSelectFocus, createAppStore, addCoins, finishLesson, gotoLearn, gotoLessonStage, markCardDone, returnToLesson, returnToStage, setLearnCard, gotoShop, gotoStage, gotoStageSelect, gotoHome, leaveShop, reenterStage, pushBoard, resetSave, saveBoardNow, undoBoard } from './state';
import { grantedMessage } from './granted';

describe('面に入る・ショップの行き来', () => {
  it('初登場の素子を 1 回だけ手持ちに足し、granted に入れる', () => {
    const store = createAppStore();
    gotoStage(store, 5);
    expect(store.getState().play?.granted).toEqual({ switch: 1 });
    expect(store.getState().save.hand.filter((k) => k === 'switch')).toHaveLength(1);
    gotoStage(store, 5);
    expect(store.getState().play?.granted).toEqual({});
    expect(store.getState().save.hand.filter((k) => k === 'switch')).toHaveLength(1);
  });

  it('前回の盤面を復元する(restored)。なければ固定部品だけ', () => {
    const store = createAppStore();
    gotoStage(store, 2);
    expect(store.getState().play?.restored).toBe(false);
    const board = addPart(store.getState().play?.history.present ?? EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
    saveBoardNow(store, 2, board);
    gotoStage(store, 2);
    expect(store.getState().play?.restored).toBe(true);
    expect(store.getState().play?.history.present.parts.filter((p) => p.type === 'resistor')).toHaveLength(1);
  });

  it('ショップの戻るボタンは来た面か一覧へ', () => {
    const store = createAppStore();
    gotoStage(store, 1);
    gotoShop(store, 1);
    expect(store.getState().screen).toBe('shop');
    leaveShop(store);
    expect(store.getState().screen).toBe('play');
    expect(store.getState().play?.stageId).toBe(1);
    gotoShop(store);
    leaveShop(store);
    expect(store.getState().screen).toBe('stageSelect');
  });

  it('面から来たショップは盤面と履歴を残し、戻っても同じ参照・granted は空(T80)', () => {
    const store = createAppStore();
    gotoStage(store, 5);
    const base = store.getState().play?.history.present ?? EMPTY_BOARD;
    pushBoard(store, addPart(base, { type: 'resistor', x: 1, y: 1, value: 1000 }));
    pushBoard(store, addPart(store.getState().play?.history.present ?? base, { type: 'resistor', x: 3, y: 1, value: 2000 }));
    const history = store.getState().play?.history;
    gotoShop(store, 5);
    expect(store.getState().screen).toBe('shop');
    expect(store.getState().play?.history).toBe(history);
    leaveShop(store);
    expect(store.getState().screen).toBe('play');
    expect(store.getState().play?.history).toBe(history);
    expect(store.getState().play?.granted).toEqual({});
    expect(store.getState().shopFrom).toBeNull();
    undoBoard(store);
    expect(store.getState().play?.history.present.parts.filter((p) => p.type === 'resistor')).toHaveLength(1);
  });

  it('面から一覧に戻ると selectFocus にその面の id が入る。一覧から来たときや面に入り直したときは入らない(T205)', () => {
    const store = createAppStore();
    gotoStageSelect(store);
    expect(store.getState().selectFocus).toBeUndefined();
    gotoStage(store, 3);
    gotoStageSelect(store);
    expect(store.getState().selectFocus).toBe(3);
    clearSelectFocus(store);
    expect(store.getState().selectFocus).toBeUndefined();
    gotoStage(store, 3);
    gotoStageSelect(store);
    gotoStage(store, 4);
    expect(store.getState().selectFocus).toBeUndefined();
  });

  it('一覧から来たショップは play を持たず、一覧へ戻る(T80)', () => {
    const store = createAppStore();
    gotoStage(store, 1);
    gotoStageSelect(store);
    gotoShop(store);
    expect(store.getState().play).toBeNull();
    leaveShop(store);
    expect(store.getState().screen).toBe('stageSelect');
  });

  it('addCoins と resetSave', () => {
    const store = createAppStore();
    addCoins(store, 50);
    expect(store.getState().save.coins).toBe(50);
    resetSave(store);
    expect(store.getState().save).toEqual(createInitialSave());
  });
});

describe('grantedMessage', () => {
  it('品物ごとに「抵抗 1.8 kΩ を 2 個、もらった」「スイッチを 1 個、もらった」の形にする', () => {
    expect(grantedMessage({ 'resistor:1800': 2 })).toBe('抵抗 1.8 kΩ を 2 個、もらった');
    expect(grantedMessage({ switch: 1 })).toBe('スイッチを 1 個、もらった');
    expect(grantedMessage({ 'battery:1.5': 1, 'resistor:1800': 2 })).toBe('電池 1.5 V を 1 個、抵抗 1.8 kΩ を 2 個、もらった');
    expect(grantedMessage({})).toBe('');
  });

  it('同じ種類・同じ個数は値をまとめて「1 個ずつ」', () => {
    expect(grantedMessage({ 'capacitor:0.00001': 1, 'capacitor:0.0001': 1, 'capacitor:0.001': 1 })).toBe(
      'コンデンサ 10 µF・100 µF・1 mF を 1 個ずつ、もらった', // 1000 µF は formatValue の書式で 1 mF
    );
    expect(grantedMessage({ 'resistor:1000': 1, 'resistor:2000': 2 })).toBe('抵抗 1 kΩ を 1 個、抵抗 2 kΩ を 2 個、もらった');
  });
});

describe('実験室(T72)', () => {
  it('盤面は save.lab に残り、入り直すと戻る(stages には入らない)', () => {
    const store = createAppStore();
    gotoStage(store, LAB_STAGE_ID);
    const present = store.getState().play?.history.present ?? EMPTY_BOARD;
    const board = addPart(present, { type: 'resistor', x: 5, y: 3, value: 1000 });
    saveBoardNow(store, LAB_STAGE_ID, board);
    expect(store.getState().save.stages[LAB_STAGE_ID]).toBeUndefined();
    gotoStage(store, LAB_STAGE_ID);
    const back = store.getState().play;
    expect(back?.restored).toBe(true);
    expect(back?.history.present.parts.some((p) => p.type === 'resistor')).toBe(true);
    expect(back?.history.present.parts.filter((p) => p.type === 'battery' || p.type === 'acSource')).toHaveLength(2);
  });
});

describe('学ぶ(T142)', () => {
  it('gotoLearn で screen が learn になり、lessonId が入る', () => {
    const store = createAppStore();
    gotoStage(store, 1);
    gotoLearn(store, 'c1-voltage');
    const s = store.getState();
    expect(s.screen).toBe('learn');
    expect(s.play).toBeNull();
    expect(s.learn).toEqual({ lessonId: 'c1-voltage', card: 0, done: [] });
    gotoLearn(store);
    expect(store.getState().learn?.lessonId).toBeNull();
  });

  it('markCardDone は重ならず、setLearnCard でカードが動く', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    markCardDone(store, 0);
    markCardDone(store, 0);
    markCardDone(store, 2);
    setLearnCard(store, 1);
    expect(store.getState().learn).toEqual({ lessonId: 'c1-voltage', card: 1, done: [0, 2] });
  });

  it('finishLesson は 1 回目 5・2 回目 0。コインと learned が増える', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    expect(finishLesson(store)).toBe(5);
    expect(store.getState().save.coins).toBe(createInitialSave().coins + 5);
    expect(store.getState().save.learned).toEqual(['c1-voltage']);
    expect(finishLesson(store)).toBe(0);
    expect(store.getState().save.coins).toBe(createInitialSave().coins + 5);
  });

  it('gotoStageSelect で learn が null になる', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    gotoStageSelect(store);
    expect(store.getState().learn).toBeNull();
    expect(store.getState().screen).toBe('stageSelect');
  });
});

describe('単元の面(T144)', () => {
  it('gotoLessonStage のあと screen は play で、learn が残る', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    setLearnCard(store, 5);
    gotoLessonStage(store, 801);
    const s = store.getState();
    expect(s.screen).toBe('play');
    expect(s.play?.stageId).toBe(801);
    expect(s.play?.restored).toBe(false);
    expect(s.learn).toEqual({ lessonId: 'c1-voltage', card: 5, done: [] });
  });

  it('returnToLesson(true) で今のカードが済む。false なら done は変わらない', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    setLearnCard(store, 5);
    gotoLessonStage(store, 801);
    returnToLesson(store, false);
    expect(store.getState().screen).toBe('learn');
    expect(store.getState().play).toBeNull();
    expect(store.getState().learn).toEqual({ lessonId: 'c1-voltage', card: 5, done: [] });
    gotoLessonStage(store, 801);
    returnToLesson(store, true);
    expect(store.getState().learn).toEqual({ lessonId: 'c1-voltage', card: 5, done: [5] });
    gotoLessonStage(store, 801);
    returnToLesson(store, true);
    expect(store.getState().learn?.done).toEqual([5]);
  });

  it('learn がなければ returnToLesson は単元の一覧へ', () => {
    const store = createAppStore();
    gotoLessonStage(store, 801);
    returnToLesson(store, true);
    expect(store.getState().screen).toBe('learn');
    expect(store.getState().learn).toEqual({ lessonId: null, card: 0, done: [] });
  });

  it('単元の面では支給も盤面の保存もしない', () => {
    const store = createAppStore();
    const before = store.getState().save;
    gotoLessonStage(store, 801);
    expect(store.getState().save).toBe(before);
    expect(store.getState().play?.granted).toEqual({});
    const board = addPart(store.getState().play?.history.present ?? EMPTY_BOARD, { type: 'battery', x: 2, y: 8, value: 1.5 });
    saveBoardNow(store, 801, board);
    expect(store.getState().save).toBe(before);
  });

  it('ふつうの面へは learn を引き継いでも遊べ、一覧へ戻ると learn は消える', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    gotoStage(store, 1);
    expect(store.getState().screen).toBe('play');
    expect(store.getState().play?.stageId).toBe(1);
    gotoStageSelect(store);
    expect(store.getState().learn).toBeNull();
  });
});

describe('学ぶの一覧へ来たときの位置(T236)', () => {
  it('ホームのタブから(learn なし)は focus なし', () => {
    const store = createAppStore();
    gotoLearn(store);
    expect(store.getState().learn).toEqual({ lessonId: null, card: 0, done: [] });
  });

  it('パズルの「学ぶ」からは章の見出しへ', () => {
    const store = createAppStore();
    gotoLearn(store, null, 3);
    expect(store.getState().learn?.focus).toEqual({ chapter: 3 });
  });

  it('単元から一覧へ戻ると、その単元を覚える。使ったら消える', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    setLearnCard(store, 2);
    gotoLearn(store);
    expect(store.getState().learn).toEqual({ lessonId: null, card: 0, done: [], focus: { lesson: 'c1-voltage' } });
    clearLearnFocus(store);
    expect(store.getState().learn).toEqual({ lessonId: null, card: 0, done: [] });
    // 一覧から一覧(タブ)は focus なし
    gotoLearn(store);
    expect(store.getState().learn?.focus).toBeUndefined();
  });

  it('単元を開くときは focus を持たない', () => {
    const store = createAppStore();
    gotoLearn(store, null, 2);
    gotoLearn(store, 'c1-voltage');
    expect(store.getState().learn).toEqual({ lessonId: 'c1-voltage', card: 0, done: [] });
  });
});

describe('ヒントから開いた単元の戻り先(T237)', () => {
  it('ヒントから来ると returnStage を覚え、カードを進めても保つ', () => {
    const store = createAppStore();
    gotoStage(store, 1);
    gotoLearn(store, 'c1-voltage', undefined, 1);
    expect(store.getState().learn).toEqual({ lessonId: 'c1-voltage', card: 0, done: [], returnStage: 1 });
    markCardDone(store, 0);
    setLearnCard(store, 1);
    expect(store.getState().learn?.returnStage).toBe(1);
    finishLesson(store);
    expect(store.getState().learn?.returnStage).toBe(1);
  });

  it('単元の面へ行って戻っても保つ', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage', undefined, 1);
    setLearnCard(store, 5);
    gotoLessonStage(store, 801);
    expect(store.getState().learn?.returnStage).toBe(1);
    returnToLesson(store, true);
    expect(store.getState().learn).toEqual({ lessonId: 'c1-voltage', card: 5, done: [5], returnStage: 1 });
  });

  it('次の単元へ引き継げ、一覧へ行くと消える', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage', undefined, 1);
    gotoLearn(store, 'c1-current', undefined, store.getState().learn?.returnStage);
    expect(store.getState().learn?.returnStage).toBe(1);
    gotoLearn(store);
    expect(store.getState().learn?.returnStage).toBeUndefined();
    // 一覧から開いた単元(ホームのタブから)は戻り先なし
    gotoLearn(store, 'c1-voltage');
    expect(store.getState().learn?.returnStage).toBeUndefined();
  });

  it('returnToStage で元の面が開き、learn は null。保存した盤面から始まる', () => {
    const store = createAppStore();
    gotoStage(store, 1);
    const board = store.getState().play?.history.present ?? EMPTY_BOARD;
    saveBoardNow(store, 1, board);
    gotoLearn(store, 'c1-voltage', undefined, 1);
    setLearnCard(store, 2);
    returnToStage(store);
    const s = store.getState();
    expect(s.screen).toBe('play');
    expect(s.play?.stageId).toBe(1);
    expect(s.play?.restored).toBe(true);
    expect(s.learn).toBeNull();
  });

  it('戻り先がなければ returnToStage は一覧へ', () => {
    const store = createAppStore();
    gotoLearn(store, 'c1-voltage');
    returnToStage(store);
    expect(store.getState().screen).toBe('learn');
    expect(store.getState().learn?.lessonId).toBeNull();
  });
});

describe('ホームのタブへ戻る(T239)', () => {
  it('学ぶの一覧から開いた実験室は学ぶへ、パズルの一覧からならパズルへ戻る', () => {
    const store = createAppStore();
    expect(store.getState().home).toBe('puzzle');
    gotoLearn(store);
    gotoStage(store, LAB_STAGE_ID);
    expect(store.getState().home).toBe('learn');
    gotoHome(store);
    expect(store.getState().screen).toBe('learn');
    expect(store.getState().learn?.lessonId).toBeNull();
    gotoStageSelect(store);
    gotoStage(store, LAB_STAGE_ID);
    gotoHome(store);
    expect(store.getState().screen).toBe('stageSelect');
    expect(store.getState().home).toBe('puzzle');
  });

  it('実験室からパズルの一覧へ戻っても selectFocus に入れない', () => {
    const store = createAppStore();
    gotoStage(store, LAB_STAGE_ID);
    gotoHome(store);
    expect(store.getState().selectFocus).toBeUndefined();
  });

  it('一覧から来たショップは来たタブへ戻る。面から来たショップは面へ', () => {
    const store = createAppStore();
    gotoLearn(store);
    gotoShop(store);
    leaveShop(store);
    expect(store.getState().screen).toBe('learn');
    gotoStageSelect(store);
    gotoShop(store);
    leaveShop(store);
    expect(store.getState().screen).toBe('stageSelect');
    gotoLearn(store);
    gotoStage(store, LAB_STAGE_ID);
    gotoShop(store, LAB_STAGE_ID);
    leaveShop(store);
    expect(store.getState().screen).toBe('play');
    gotoHome(store);
    expect(store.getState().screen).toBe('learn');
  });

  it('実験室を入り直してもホームのタブは変わらない', () => {
    const store = createAppStore();
    gotoLearn(store);
    gotoStage(store, LAB_STAGE_ID);
    reenterStage(store, LAB_STAGE_ID);
    expect(store.getState().screen).toBe('play');
    expect(store.getState().play?.stageId).toBe(LAB_STAGE_ID);
    expect(store.getState().home).toBe('learn');
  });
});
