// Этап «Старт» (T-13): внешность героя → вступление и четыре условия → согласие → «Начать игру».
// Без согласия кнопки «Начать игру» нет. Тексты — data/screens/start.ts.
import { useMemo, useState } from 'react';
import { heroAsset, heroLooks } from '@/assets/registry';
import { startScreen as t } from '@/data/screens/start';
import { ChoiceAnswer } from '@/engine/StepView';
import { Zone } from '@/engine/Zones';
import { useProgress, type HeroLook } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { Scene } from '@/ui/Scene';
import type { StageProps } from '../registry';
import './StartScreen.css';

type Phase =
  | { kind: 'look' }
  /** index 0 — вступление, 1…4 — условия. */
  | { kind: 'terms'; index: number }
  | { kind: 'consent' }
  | { kind: 'ready' };

const LOOKS = heroLooks.map((_, i) => i as HeroLook);
/** Где стоят варианты внешности: доли ширины сцены слева направо. */
const LOOK_X = [0.2, 0.4, 0.6, 0.8] as const;
const TERMS = t.terms.items.length;

function termsText(index: number): { speaker?: string; text: string } {
  const item = t.terms.items[index - 1];
  if (index === 0 || item === undefined) return { text: t.intro };
  return { speaker: t.terms.title, text: t.terms.item(index, TERMS, item) };
}

export function StartScreen({ onDone }: StageProps) {
  const { progress, dispatch } = useProgress();
  const [phase, setPhase] = useState<Phase>({ kind: 'look' });
  const lookOptions = useMemo(() => LOOKS.map((look) => ({ text: t.look.option(look + 1) })), []);
  const consentOptions = useMemo(() => [{ text: t.consent.agree }, { text: t.consent.reread }], []);
  const readyOptions = useMemo(() => [{ text: t.ready.start }], []);

  const dialog =
    phase.kind === 'look'
      ? { text: t.look.prompt }
      : phase.kind === 'terms'
        ? termsText(phase.index)
        : { text: phase.kind === 'consent' ? t.consent.prompt : t.ready.prompt };
  // Варианты доступны, когда реплика допечатана (смена реплики — снова ждём печать).
  const [typedText, setTypedText] = useState<string | null>(null);
  const typed = typedText === dialog.text;

  const scene =
    phase.kind === 'look' ? (
      <div className="start-looks">
        <Scene
          bg="bg-room"
          actors={LOOKS.map((look) => ({
            who: `look-${String(look)}`,
            sprite: heroAsset(look),
            x: LOOK_X[look],
          }))}
        />
        {LOOKS.map((look) => (
          <span
            key={look}
            className="start-looks__plate frame--plate"
            style={{ left: `${String(LOOK_X[look] * 100)}%` }}
            aria-hidden="true"
          >
            {look + 1}
          </span>
        ))}
      </div>
    ) : (
      <Scene
        bg="bg-room"
        actors={[{ who: 'hero', sprite: heroAsset(progress.hero.look), x: 0.5 }]}
      />
    );

  const nextTerms = (index: number) => {
    setPhase(index > TERMS ? { kind: 'consent' } : { kind: 'terms', index });
  };

  let answer = null;
  if (phase.kind === 'look') {
    answer = (
      <ChoiceAnswer
        prompt={t.look.prompt}
        options={lookOptions}
        typed={typed}
        onChoose={(index) => {
          const look = LOOKS[index];
          if (look === undefined) return;
          dispatch({ type: 'setHeroLook', look });
          setPhase({ kind: 'terms', index: 0 });
        }}
      />
    );
  } else if (phase.kind === 'consent') {
    answer = (
      <ChoiceAnswer
        prompt={t.consent.prompt}
        options={consentOptions}
        typed={typed}
        onChoose={(index) => {
          if (index === 0) {
            dispatch({ type: 'setConsent', consent: true });
            setPhase({ kind: 'ready' });
          } else {
            setPhase({ kind: 'terms', index: 0 });
          }
        }}
      />
    );
  } else if (phase.kind === 'ready') {
    answer = (
      <ChoiceAnswer
        prompt={t.ready.prompt}
        options={readyOptions}
        typed={typed}
        onChoose={() => {
          // Согласие уже в прогрессе (шаг consent): этап пройден.
          if (progress.consent) onDone();
        }}
      />
    );
  }

  return (
    <>
      <Zone name="scene">{scene}</Zone>
      <Zone name="dialog">
        <DialogBox
          speaker={dialog.speaker}
          text={dialog.text}
          onTyped={() => {
            setTypedText(dialog.text);
          }}
          onAdvance={
            phase.kind === 'terms'
              ? () => {
                  nextTerms(phase.index + 1);
                }
              : undefined
          }
        />
      </Zone>
      {answer && <Zone name="answer">{answer}</Zone>}
    </>
  );
}
