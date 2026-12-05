// Карточка-документ «Карьерный паспорт» в сцене: портрет героя, код Холланда, профессия,
// звёзды по пяти уровням. Остальное (цель, план, первый шаг) листается в диалоге.
import { heroAsset } from '@/assets/registry';
import { finalTexts } from '@/data/screens/final';
import { levelName, levelTexts } from '@/data/stages';
import type { Progress } from '@/state';
import { Scene } from '@/ui/Scene';
import { SceneSprite } from '@/ui/SceneSprite';
import { StarIcon } from '@/ui/TopBarIcons';
import { hollandCode, levelStars, MAX_STARS, professionName } from './passport';
import './PassportCard.css';

export function PassportCard({ progress }: { progress: Progress }) {
  const t = finalTexts.card;
  const code = hollandCode(progress);
  const profession = professionName(progress);
  return (
    <div className="passport">
      <Scene bg="bg-summit" actors={[]} />
      <section className="frame passport__card" aria-labelledby="passport-title">
        <SceneSprite id={heroAsset(progress.hero.look)} className="passport__photo" />
        <h2 className="title passport__title" id="passport-title">
          {t.title}
        </h2>
        <p className="passport__row">{t.code(code ?? t.noCode)}</p>
        {profession !== undefined && <p className="passport__row">{t.profession(profession)}</p>}
        <ul className="passport__stars" aria-label={t.starsLabel}>
          {levelStars(progress).map(({ level, stars }) => (
            <li key={level} className="passport__level">
              <span aria-hidden="true">{levelTexts[level].short}</span>
              <span className="passport__level-stars" aria-hidden="true">
                {Array.from({ length: MAX_STARS }, (_, i) => (
                  <StarIcon key={i} filled={i < stars} />
                ))}
              </span>
              <span className="visually-hidden">
                {t.levelStars(levelName(level), stars, MAX_STARS)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
