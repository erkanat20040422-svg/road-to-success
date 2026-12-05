// Финал (T-25, T-26): карьерный паспорт в сцене, цель и план — страницами в диалоге;
// «Скопировать текстом», отзыв (оценка 1–5 и «Что улучшить?»), «Сыграть снова».
// Отзыв живёт только в прогрессе на устройстве игрока: на сервер он не уходит.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { HINTS } from '@/data/hints';
import { finalTexts } from '@/data/screens/final';
import { uiScreens } from '@/data/uiScreens';
import { useAdvisor } from '@/engine/advisor';
import { useAdvisorHint } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import { Zone } from '@/engine/Zones';
import { useProgress } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { TextInput } from '@/ui/TextInput';
import { PassportCard } from './PassportCard';
import { copyText, feedbackText, passportPages, passportText } from './passport';
import { RatingRow } from './RatingRow';
import './FinalScreen.css';

/** Предел комментария — как у любого текста игрока. */
const COMMENT_MAX_CHARS = 1500;

type Phase =
  | { kind: 'read'; page: number }
  | { kind: 'menu' }
  | { kind: 'rate' }
  | { kind: 'comment' }
  | { kind: 'thanks' }
  /** «Сыграть снова» стирает прогресс: спрашиваем, как «Начать заново» в паузе. */
  | { kind: 'confirm'; back: 'menu' | 'thanks' };

/** Финал не проходится: onDone не нужен, выход — «Сыграть снова» или карта из паузы. */
export function FinalScreen() {
  const { progress, dispatch } = useProgress();
  const advisor = useAdvisor();
  // Страницы считаются один раз: прогресс в финале меняет только отзыв.
  const [pages] = useState(() => passportPages(progress));
  const [phase, setPhase] = useState<Phase>(() =>
    pages.length > 0 ? { kind: 'read', page: 0 } : { kind: 'menu' },
  );
  const [typed, setTyped] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useAdvisorHint(HINTS.final);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Поле отзыва в фокусе, если фокус ни у кого.
  useEffect(() => {
    if (phase.kind !== 'comment') return;
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      fieldRef.current?.querySelector<HTMLElement>('textarea')?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [phase.kind]);

  const go = (next: Phase) => {
    setTyped(false);
    setPhase(next);
  };

  const copy = (text: string, done: string) => {
    void copyText(text).then((ok) => {
      if (!alive.current) return;
      advisor.say(
        ok ? { text: done, mood: 'approve' } : { text: finalTexts.copy.failed, mood: 'hint' },
        { auto: true },
      );
    });
  };

  const restart = () => {
    advisor.close();
    dispatch({ type: 'restart' });
  };

  const m = finalTexts.menu;
  const f = finalTexts.feedback;
  const menuOptions = useMemo(
    () => [{ text: m.copy }, { text: m.feedback }, { text: m.again }],
    [m],
  );
  const thanksOptions = useMemo(
    () => [{ text: f.copy }, { text: f.back }, { text: m.again }],
    [f, m],
  );

  const c = finalTexts.confirm;
  // «Нет» первым: Enter по умолчанию прогресс не стирает.
  const confirmOptions = useMemo(() => [{ text: c.no }, { text: c.yes }], [c]);

  const onTyped = () => {
    setTyped(true);
  };

  let dialog: ReactNode;
  let answer: ReactNode = null;
  switch (phase.kind) {
    case 'read': {
      const last = phase.page >= pages.length - 1;
      dialog = (
        <DialogBox
          key={phase.page}
          speaker={uiScreens.advisor.name}
          text={pages[phase.page] ?? ''}
          onAdvance={() => {
            go(last ? { kind: 'menu' } : { kind: 'read', page: phase.page + 1 });
          }}
        />
      );
      break;
    }
    case 'menu':
      dialog = <DialogBox key="menu" text={m.prompt} onTyped={onTyped} />;
      answer = (
        <ChoiceAnswer
          prompt={m.prompt}
          options={menuOptions}
          typed={typed}
          onChoose={(index) => {
            if (index === 0) copy(passportText(progress), finalTexts.copy.passportDone);
            else if (index === 1) go({ kind: 'rate' });
            else go({ kind: 'confirm', back: 'menu' });
          }}
        />
      );
      break;
    case 'rate':
      dialog = <DialogBox key="rate" text={f.rate} />;
      answer = (
        <RatingRow
          prompt={f.rate}
          value={progress.feedback.rating}
          label={f.rateLabel}
          onRate={(rating) => {
            dispatch({ type: 'setFeedback', rating });
            go({ kind: 'comment' });
          }}
        />
      );
      break;
    case 'comment':
      dialog = <DialogBox key="comment" text={f.comment} />;
      answer = (
        <div ref={fieldRef} className="final-field">
          <TextInput
            key="comment"
            prompt={f.comment}
            placeholder={f.placeholder}
            minWords={0}
            maxChars={COMMENT_MAX_CHARS}
            tooShort=""
            onSubmit={(text) => {
              dispatch({ type: 'setFeedback', text });
              go({ kind: 'thanks' });
            }}
          />
        </div>
      );
      break;
    case 'thanks':
      dialog = <DialogBox key="thanks" text={f.thanks} onTyped={onTyped} />;
      answer = (
        <ChoiceAnswer
          prompt={f.thanks}
          options={thanksOptions}
          typed={typed}
          onChoose={(index) => {
            if (index === 0) copy(feedbackText(progress), finalTexts.copy.feedbackDone);
            else if (index === 1) go({ kind: 'menu' });
            else go({ kind: 'confirm', back: 'thanks' });
          }}
        />
      );
      break;
    case 'confirm': {
      const back = phase.back;
      dialog = <DialogBox key="confirm" text={c.prompt} onTyped={onTyped} />;
      answer = (
        <ChoiceAnswer
          prompt={c.prompt}
          options={confirmOptions}
          typed={typed}
          onChoose={(index) => {
            if (index === 1) restart();
            else go({ kind: back });
          }}
        />
      );
      break;
    }
  }

  return (
    <>
      <Zone name="scene">
        <PassportCard progress={progress} />
      </Zone>
      <Zone name="dialog">{dialog}</Zone>
      {answer !== null && <Zone name="answer">{answer}</Zone>}
    </>
  );
}
