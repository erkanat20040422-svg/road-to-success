// Механика уровня 1 (T-18): деловое письмо из блоков. Слот за слотом игрок выбирает блок,
// письмо собирается на сцене; неверный блок советник объясняет, игрок идёт дальше. Собранное
// письмо отправляется по «дальше» в диалоге. Тексты — в config (data/levels/level1.ts).
import { useMemo, useState } from 'react';
import { ChoiceAnswer } from '@/engine/StepView';
import type { MechanicProps, Tpl } from '@/engine/types';
import { DialogBox } from '@/ui/DialogBox';
import { useZoneWidth } from '@/ui/text';
import {
  assembleLetter,
  letterResult,
  sheetRows,
  sheetTextWidth,
  type Letter,
  type LetterConfig,
} from './letter';
import './LetterBuilder.css';

export function LetterBuilder({ config, tpl, Zone, advisor, onDone }: MechanicProps<LetterConfig>) {
  const [picks, setPicks] = useState<readonly number[]>([]);
  const [typed, setTyped] = useState(false);
  const current = config.slots[picks.length];
  const letter = useMemo(() => assembleLetter(config, picks, tpl), [config, picks, tpl]);
  const options = useMemo(
    () => current?.options.map((o) => ({ text: tpl(o.text) })) ?? [],
    [current, tpl],
  );
  const question = tpl(current ? current.prompt : config.ready);

  const choose = (k: number) => {
    const option = current?.options[k];
    if (!option) return;
    // ТЗ: проиграть нельзя — при ошибке советник сам объясняет, блок всё равно встаёт в письмо.
    if (!option.correct && option.advisor) {
      advisor.say(
        { text: tpl(option.advisor.text), mood: option.advisor.mood ?? 'hint' },
        { auto: true },
      );
    }
    setPicks([...picks, k]);
    setTyped(false);
  };

  const send = () => {
    onDone(letterResult(config, picks, tpl));
  };

  return (
    <>
      <Zone name="scene">
        <LetterSheet config={config} letter={letter} current={picks.length} tpl={tpl} />
      </Zone>
      <Zone name="dialog">
        <DialogBox
          text={question}
          onTyped={() => {
            setTyped(true);
          }}
          onAdvance={current ? undefined : send}
        />
      </Zone>
      <Zone name="answer">
        {current ? (
          <ChoiceAnswer
            key={picks.length}
            prompt={question}
            options={options}
            typed={typed}
            onChoose={choose}
          />
        ) : (
          <div className="zone-idle zone-idle--answer" />
        )}
      </Zone>
    </>
  );
}

interface LetterSheetProps {
  config: LetterConfig;
  letter: Letter;
  current: number;
  tpl: (text: Tpl) => string;
}

/** Письмо на экране ноутбука: строки переносит код, как в окнах диалога. */
function LetterSheet({ config, letter, current, tpl }: LetterSheetProps) {
  const width = sheetTextWidth(useZoneWidth());
  const rows = sheetRows(config, letter, current, width, tpl);
  return (
    <section className="letter frame" aria-label={tpl(config.title)}>
      {rows.map((row) => (
        <p
          key={row.slot}
          className={`letter__block letter__block--${row.state} letter__block--${row.slot}`}
        >
          {row.lines.map((line, i) => (
            <span key={i} className="letter__line">
              {line}
            </span>
          ))}
        </p>
      ))}
    </section>
  );
}
