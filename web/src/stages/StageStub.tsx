// Заглушка этапа без экрана — только в dev-сборке (T-12): «Дальше» отмечает этап пройденным,
// чтобы игру можно было пройти насквозь, пока этапы делаются. В проде заглушки нет.
import { useMemo, useState } from 'react';
import type { AssetId } from '@/assets/registry';
import { heroAsset } from '@/assets/registry';
import { stageName } from '@/data/stages';
import { uiGame } from '@/data/uiGame';
import { ChoiceAnswer } from '@/engine/StepView';
import { Zone } from '@/engine/Zones';
import { useProgress, type StageId } from '@/state';
import { DialogBox } from '@/ui/DialogBox';
import { Scene } from '@/ui/Scene';
import type { StageProps } from './registry';
import { stubActions } from './stub';
import './StageStub.css';

/** Фон этапа: те же, что будут у настоящих экранов (assets/registry). */
const STUB_BG: Record<StageId, AssetId> = {
  start: 'bg-room',
  self: 'bg-room-diary',
  profession: 'bg-board',
  level1: 'bg-desk-phone',
  level2: 'bg-contacts-map',
  level3: 'bg-laptop-screen',
  level4: 'bg-cards-table',
  level5: 'bg-elevator',
  plan: 'bg-mountain-road',
  final: 'bg-summit',
};

export function StageStub({ stage, onDone }: StageProps) {
  const { progress, dispatch } = useProgress();
  const [typed, setTyped] = useState(false);
  const text = uiGame.stub.text(stageName(stage));
  const options = useMemo(() => [{ text: uiGame.stub.next }], []);
  const actors = [{ who: 'hero', sprite: heroAsset(progress.hero.look), x: 0.5 }];

  const complete = () => {
    for (const action of stubActions(progress, stage)) dispatch(action);
    onDone();
  };

  return (
    <>
      <Zone name="scene" fallback>
        <div className="stage-stub">
          <Scene bg={STUB_BG[stage]} actors={actors} />
          <p className="stage-stub__plate frame--plate center-px-at">{uiGame.stub.title}</p>
        </div>
      </Zone>
      <Zone name="dialog" fallback>
        <DialogBox
          text={text}
          onTyped={() => {
            setTyped(true);
          }}
        />
      </Zone>
      <Zone name="answer" fallback>
        <ChoiceAnswer prompt={text} options={options} typed={typed} onChoose={complete} />
      </Zone>
    </>
  );
}
