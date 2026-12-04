import { describe, expect, it } from 'vitest';
import { initialProgress } from './reducer';
import {
  canEnterStage,
  currentStage,
  isHollandComplete,
  isStageComplete,
  levelStars,
  nextIncompleteStage,
  totalStars,
} from './selectors';
import {
  SAMPLE_PLAN,
  consented,
  finished,
  levelResult,
  quizDone,
  run,
  withProfession,
} from './testing';
import { STAGE_ORDER } from './types';

describe('currentStage', () => {
  it('возвращает текущий этап', () => {
    expect(currentStage(initialProgress())).toBe('start');
    expect(currentStage(finished())).toBe('final');
  });
});

describe('звёзды', () => {
  it('на старте у всех уровней 0, сумма 0', () => {
    const p = initialProgress();
    expect(levelStars(p)).toEqual({ level1: 0, level2: 0, level3: 0, level4: 0, level5: 0 });
    expect(totalStars(p)).toBe(0);
  });

  it('начатый, но не пройденный уровень — 0★', () => {
    const p = run([{ type: 'startLevel', level: 'level1' }], withProfession());
    expect(levelStars(p).level1).toBe(0);
  });

  it('звёзды по уровням и сумма', () => {
    const p = run(
      [
        { type: 'startLevel', level: 'level1' },
        levelResult('level1', 3),
        { type: 'startLevel', level: 'level5' },
        levelResult('level5', 1),
      ],
      withProfession(),
    );
    expect(levelStars(p)).toEqual({ level1: 3, level2: 0, level3: 0, level4: 0, level5: 1 });
    expect(totalStars(p)).toBe(4);
    expect(totalStars(finished())).toBe(10);
  });
});

describe('isHollandComplete', () => {
  it('true только после всех вопросов', () => {
    expect(isHollandComplete(consented())).toBe(false);
    expect(isHollandComplete(quizDone())).toBe(true);
  });
});

describe('isStageComplete', () => {
  it('ничего не пройдено в начале', () => {
    const p = initialProgress();
    for (const stage of STAGE_ORDER) expect(isStageComplete(p, stage)).toBe(false);
  });

  it('этап профессии пройден, когда есть выбор и фидбек на «почему»', () => {
    expect(isStageComplete(withProfession(), 'profession')).toBe(false);
    const p = run(
      [
        { type: 'setWhyText', text: 'Потому что' },
        { type: 'setWhyFeedback', feedback: 'Ок' },
      ],
      withProfession(),
    );
    expect(isStageComplete(p, 'profession')).toBe(true);
  });

  it('в пройденной игре завершено всё, кроме финала', () => {
    const p = finished();
    for (const stage of STAGE_ORDER) {
      expect(isStageComplete(p, stage)).toBe(stage !== 'final');
    }
  });
});

describe('canEnterStage', () => {
  it('на старте доступен только старт', () => {
    const p = initialProgress();
    expect(STAGE_ORDER.filter((stage) => canEnterStage(p, stage))).toEqual(['start']);
  });

  it('после выбора профессии открыты уровни в любом порядке и план, но не финал', () => {
    const p = withProfession();
    expect(STAGE_ORDER.filter((stage) => canEnterStage(p, stage))).toEqual(
      STAGE_ORDER.filter((stage) => stage !== 'final'),
    );
  });

  it('финал — после готового плана', () => {
    const p = run(
      [
        { type: 'setPlanDraft', goal: 'Цель', skills: [] },
        { type: 'setPlanResult', result: SAMPLE_PLAN },
      ],
      withProfession(),
    );
    expect(canEnterStage(p, 'final')).toBe(true);
  });
});

describe('nextIncompleteStage', () => {
  it('ведёт по этапам по порядку', () => {
    expect(nextIncompleteStage(initialProgress())).toBe('start');
    expect(nextIncompleteStage(consented())).toBe('self');
    expect(nextIncompleteStage(quizDone())).toBe('profession');
    const why = run(
      [
        { type: 'setWhyText', text: 'Потому что' },
        { type: 'setWhyFeedback', feedback: 'Ок' },
      ],
      withProfession(),
    );
    expect(nextIncompleteStage(why)).toBe('level1');
    const l1 = run([{ type: 'startLevel', level: 'level1' }, levelResult('level1', 1)], why);
    expect(nextIncompleteStage(l1)).toBe('level2');
  });

  it('пропущенный уровень остаётся следующим незавершённым', () => {
    const p = run(
      [
        { type: 'setWhyText', text: 'Потому что' },
        { type: 'setWhyFeedback', feedback: 'Ок' },
        { type: 'startLevel', level: 'level1' },
        levelResult('level1', 2),
        { type: 'startLevel', level: 'level5' },
        levelResult('level5', 2),
      ],
      withProfession(),
    );
    expect(nextIncompleteStage(p)).toBe('level2');
  });

  it('всё пройдено — финал', () => {
    expect(nextIncompleteStage(finished())).toBe('final');
  });
});
