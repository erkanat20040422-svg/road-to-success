// Механика уровня 3 (T-21): карточки вакансий по одной. Карточка — на сцене, в зоне ответа —
// три стопки. Ошибку (и верную «подозрительную») объясняет советник, карточка сменяется сразу.
// Счёт: вес стопки за верный ответ (`weight`). Ответы — выбранные стопки по порядку карточек.
// Тексты — в config (data/levels/level3.ts), карточки «подходит» — из data/clusters.
import { useMemo, useState } from 'react';
import { useAdvisorWindow } from '@/engine/chrome';
import { ChoiceAnswer } from '@/engine/StepView';
import type { MechanicProps } from '@/engine/types';
import { DialogBox } from '@/ui/DialogBox';
import { useZoneWidth } from '@/ui/text';
import {
  cardLines,
  cardsMax,
  cardTextWidth,
  PILES,
  type CardsConfig,
  type Pile,
  type SortCard,
} from './deck';
import './Cards.css';

export function Cards({
  config,
  tpl,
  Zone,
  advisor,
  progress,
  onDone,
}: MechanicProps<CardsConfig>) {
  // Советник окном: карточка на сцене всегда 320 px, строки не переносятся заново.
  useAdvisorWindow();
  const [cards] = useState(() => config.cards(progress));
  const [picks, setPicks] = useState<readonly Pile[]>([]);
  const [score, setScore] = useState(0);
  const [typed, setTyped] = useState(false);
  const card = cards[picks.length];
  const question = config.prompt(Math.min(picks.length + 1, cards.length), cards.length);
  const options = useMemo(
    () => PILES.map((pile) => ({ text: tpl(config.piles[pile]) })),
    [config, tpl],
  );

  const choose = (index: number) => {
    const pile = PILES[index];
    if (!card || pile === undefined) return;
    const right = pile === card.pile;
    if (!right) {
      advisor.say(
        { text: config.wrong(tpl(config.piles[card.pile]), tpl(card.why)), mood: 'hint' },
        { auto: true },
      );
    } else if (config.explain.includes(pile)) {
      advisor.say({ text: tpl(card.why), mood: 'approve' }, { auto: true });
    }
    const next = [...picks, pile];
    const total = score + (right ? config.weight[pile] : 0);
    setPicks(next);
    setScore(total);
    setTyped(false);
    if (next.length >= cards.length) {
      onDone({ score: total, max: cardsMax(cards, config.weight), answers: next });
    }
  };

  return (
    <>
      <Zone name="scene">{card ? <CardView card={card} config={config} tpl={tpl} /> : null}</Zone>
      <Zone name="dialog">
        <DialogBox
          text={question}
          onTyped={() => {
            setTyped(true);
          }}
        />
      </Zone>
      <Zone name="answer">
        <ChoiceAnswer
          key={picks.length}
          prompt={question}
          options={options}
          typed={typed}
          onChoose={choose}
        />
      </Zone>
    </>
  );
}

interface CardViewProps {
  card: SortCard;
  config: CardsConfig;
  tpl: (text: string) => string;
}

/** Карточка вакансии на экране ноутбука: строки переносит код, как в окнах диалога. */
function CardView({ card, config, tpl }: CardViewProps) {
  const width = cardTextWidth(useZoneWidth());
  const lines = cardLines(card, width, tpl, config.noEmployer);
  return (
    <section className="vcard frame" aria-label={tpl(card.title)}>
      {lines.map((line, i) => (
        <span key={i} className={`vcard__line vcard__line--${line.part}`}>
          {line.text}
        </span>
      ))}
    </section>
  );
}
