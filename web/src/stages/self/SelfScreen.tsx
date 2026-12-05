// Этап «Познай себя» (T-14): тест Холланда (6 вопросов, советник окном) → профиль: код, полоски
// по шести типам, описание от ИИ (profile_note) в окне советника, «Дальше» и «Пройти тест заново».
import { useEffect, useMemo, useState } from 'react';
import holland from '../../../../shared/holland.json';
import { profileNoteRequest } from '@/ai';
import { heroAsset } from '@/assets/registry';
import { SELF_HINTS } from '@/data/hints';
import { selfScreen as t } from '@/data/screens/self';
import { stageName } from '@/data/stages';
import { useAdvisor } from '@/engine/advisor';
import { useAdvisorHint, useAdvisorWindow, useTopBar } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import { useAiAnswer } from '@/engine/useAiAnswer';
import { Zone } from '@/engine/Zones';
import { code, counts, HOLLAND_TYPES } from '@/logic/holland';
import {
  HOLLAND_QUESTION_COUNT,
  isHollandComplete,
  RIASEC_KEYS,
  useProgress,
  type RiasecKey,
} from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { QuizGrid } from '@/ui/QuizGrid';
import { Scene } from '@/ui/Scene';
import type { CssVars } from '@/ui/SceneSprite';
import type { StageProps } from '../registry';
import { quizKeys } from './quiz';
import './SelfScreen.css';

export function SelfScreen({ onDone }: StageProps) {
  const { progress } = useProgress();
  if (!isHollandComplete(progress)) return <Quiz />;
  // Новый набор ответов — новый профиль и новый запрос к ИИ.
  return <Profile key={progress.holland.answers.join('')} onDone={onDone} />;
}

function Quiz() {
  const { progress, dispatch } = useProgress();
  const index = progress.holland.answers.length;
  const question = holland.questions[index];
  const keys = useMemo(() => quizKeys(index), [index]);
  const options = useMemo(
    () => (question ? keys.map((key) => ({ text: question.options[key] })) : []),
    [question, keys],
  );
  // Решение по вопросу T-08: на тесте советник окном поверх сцены, сетка всегда 320.
  useAdvisorWindow();
  useTopBar({ title: t.quiz.title(stageName('self'), index + 1, HOLLAND_QUESTION_COUNT) });
  if (!question) return null;

  return (
    <>
      <Zone name="scene">
        <Scene
          bg="bg-room-diary"
          actors={[{ who: 'hero', sprite: heroAsset(progress.hero.look), x: 0.5 }]}
        />
      </Zone>
      <Zone name="dialog">
        <DialogBox
          text={t.quiz.question(index + 1, HOLLAND_QUESTION_COUNT, question.text)}
          typing={false}
        />
      </Zone>
      <Zone name="answer">
        <QuizGrid
          prompt={question.text}
          options={options}
          onChoose={(i) => {
            const answer = keys[i];
            if (answer) dispatch({ type: 'answerHolland', answer });
          }}
          onBack={
            index > 0
              ? () => {
                  dispatch({ type: 'hollandBack' });
                }
              : undefined
          }
        />
      </Zone>
    </>
  );
}

/** Типы по убыванию баллов, при равенстве — в порядке RIASEC (как полоски V.profile). */
function byCount(c: Record<RiasecKey, number>): RiasecKey[] {
  return [...RIASEC_KEYS].sort((a, b) => c[b] - c[a]);
}

function Profile({ onDone }: Pick<StageProps, 'onDone'>) {
  const { progress, dispatch } = useProgress();
  const advisor = useAdvisor();
  const { ask } = useAiAnswer(advisor);
  const { answers } = progress.holland;
  const [first, second] = code(answers);
  const c = counts(answers);
  const type1 = HOLLAND_TYPES[first];
  const type2 = HOLLAND_TYPES[second];
  const text = t.profile.text(first + second, type1.name, type2.name, type1.desc, type2.desc);
  const options = useMemo(() => [{ text: t.profile.next }, { text: t.profile.retake }], []);
  const [typedText, setTypedText] = useState<string | null>(null);

  useTopBar({ title: t.profile.title(stageName('self')) });
  useAdvisorHint(SELF_HINTS.profile);

  // Описание профиля от ИИ: советник «думает», потом говорит; сбой — заготовка T-17. Ответ живёт
  // в useAiAnswer этого экрана, в прогресс не пишется. Ушли, не дождавшись, — окно закрываем.
  useEffect(() => {
    let answered = false;
    ask(profileNoteRequest(answers), () => {
      answered = true;
    });
    return () => {
      if (!answered) advisor.close();
    };
    // Ответы фиксированы: на новый набор ответов Profile монтируется заново (key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <Zone name="scene">
        <div className="self-profile">
          <Scene
            bg="bg-room-diary"
            actors={[{ who: 'hero', sprite: heroAsset(progress.hero.look), x: 0.15 }]}
          />
          <p className="self-code frame">
            <span className="self-code__label">{t.profile.codeLabel}</span>
            <span className="self-code__value title title--lg">{first + second}</span>
          </p>
          <ul className="self-bars frame" aria-label={t.profile.barsLabel}>
            {byCount(c).map((key) => {
              const fill: CssVars = { '--n': c[key] };
              return (
                <li
                  key={key}
                  className="self-bars__row"
                  data-top={key === first || key === second ? '' : undefined}
                >
                  <span className="self-bars__name">{HOLLAND_TYPES[key].name}</span>
                  <span className="self-bars__track" aria-hidden="true">
                    <span className="self-bars__fill" style={fill} />
                  </span>
                  <span className="self-bars__count">{c[key]}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </Zone>
      <Zone name="dialog">
        <DialogBox
          text={text}
          onTyped={() => {
            setTypedText(text);
          }}
        />
      </Zone>
      <Zone name="answer">
        <ChoiceAnswer
          prompt={t.profile.prompt}
          options={options}
          typed={typedText === text}
          onChoose={(index) => {
            if (index === 0) {
              onDone();
              return;
            }
            // Описание старого профиля к новому тесту не относится.
            advisor.close();
            dispatch({ type: 'resetHolland' });
          }}
        />
      </Zone>
    </>
  );
}
