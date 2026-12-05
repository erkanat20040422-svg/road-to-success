// Карта между этапами (по T-09): RouteMap в сцене, «Следующая станция: …» в диалоге,
// «В путь» в ответах. Выбор станции на карте или «В путь» — переход на этап.
import { useMemo, useState } from 'react';
import { stageName } from '@/data/stages';
import { uiGame } from '@/data/uiGame';
import { routeStations, type RouteStageId } from '@/logic/route';
import { useProgress, type StageId } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { RouteMap } from '@/ui/RouteMap';
import { ChoiceAnswer } from './StepView';
import { Zone } from './Zones';

export interface MapScreenProps {
  /** Откуда идёт герой: только что пройденный этап. */
  from?: RouteStageId;
  /** Этапы, в которые можно войти (остальные на карте — «скоро»). */
  playable: readonly StageId[];
  onGo: (stage: RouteStageId) => void;
}

export function MapScreen({ from, playable, onGo }: MapScreenProps) {
  const { progress } = useProgress();
  const stations = useMemo(() => routeStations(progress, playable), [progress, playable]);
  const next = stations.find((s) => s.status === 'current')?.stage;
  const text = next === undefined ? uiGame.map.none : uiGame.map.next(stageName(next));
  const [typed, setTyped] = useState(false);
  const options = useMemo(() => [{ text: uiGame.map.go }], []);

  return (
    <>
      <Zone name="scene">
        <RouteMap stations={stations} look={progress.hero.look} from={from} onSelect={onGo} />
      </Zone>
      <Zone name="dialog">
        <DialogBox
          text={text}
          onTyped={() => {
            setTyped(true);
          }}
        />
      </Zone>
      {next !== undefined && (
        <Zone name="answer">
          <ChoiceAnswer
            prompt={text}
            options={options}
            typed={typed}
            onChoose={() => {
              onGo(next);
            }}
          />
        </Zone>
      )}
    </>
  );
}
