import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/palette.css';
import '@/styles/fonts.css';
import '@/styles/tokens.css';
import holland from '../../shared/holland.json';
import professions from '../../shared/professions.json';
import type {
  AcquaintanceId,
  BridgePerson,
  PickOption,
  TplVar,
  VacancySource,
} from '@/data/clusters/types';
import { clusterContent, clusterVars, professionsOf } from '@/logic/cluster';
import { RIASEC_KEYS } from '@/state/types';
import { columnTextWidth, MAX_CHOICE_LINES, CHOICE_CHECK_WIDTH } from '@/ui/ChoicesLayout';
import { MAIN_W_WITH_SIDE, SCREEN_W } from '@/ui/layout';
import { layoutText, measure } from '@/ui/text';
import './clusters.css';

/** Фидбек советника: текст DialogBox при открытом советнике (224 − 20). */
const FEEDBACK_WIDTH = MAIN_W_WITH_SIDE - 20;
const FEEDBACK_LINES = 3;
/** Текст без лимита: ширина DialogBox без советника. */
const FREE_WIDTH = SCREEN_W - 20;
const CHOICE_WIDTH = columnTextWidth(CHOICE_CHECK_WIDTH);

// Dev-страница T-23, не игровой экран: подписи здесь, а не в src/data.
const text = {
  title: 'T-23 · контент кластеров',
  showTpl: 'Шаблоны под текстами',
  cluster: 'Кластер',
  vars: 'Подстановки',
  company: 'Организация — {company} (ур. 1 и 5)',
  bridge: 'Ур. 2 — мост к специалисту',
  chain: 'Самая короткая цепочка',
  hero: 'Герой',
  hints: 'Что известно о знакомых',
  shortest: 'короче всего',
  vacancies: 'Ур. 3 — вакансии «подходит»',
  fair: 'Ур. 3 — стенды ярмарки',
  relevant: 'по профилю',
  notRelevant: 'не по профилю',
  cost: (n: number) => `${String(n)} оч. времени`,
  portfolio: (p: string) => `Ур. 5 — портфолио под вакансию «${p}»`,
  good: 'удачно',
  bad: 'неудачно',
  why: 'Советник',
  lines: (n: number, max: number) => `${String(n)} / ${String(max)} стр.`,
  legend:
    'Пиксельные тексты набраны шрифтом игры ×2 и перенесены тем же кодом, что в игре. ' +
    `Варианты — колонка AnswerPanel при открытом советнике (${String(CHOICE_CHECK_WIDTH)}), ` +
    `фидбек и подсказки — ${String(FEEDBACK_WIDTH)} px, остальное — ${String(SCREEN_W - 20)} px. ` +
    'Красная плашка — больше строк, чем можно.',
  acquaintances: {
    classmate: 'Одногруппник',
    teacher: 'Преподаватель',
    relative: 'Родственник',
    mentor: 'Руководитель практики',
  } satisfies Record<AcquaintanceId, string>,
  sources: {
    site: 'Сайт',
    paper: 'Газета',
    telegram: 'Телеграм',
  } satisfies Record<VacancySource, string>,
};

function fill(tpl: string, vars: Record<TplVar, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? vars[key as TplVar] : match,
  );
}

function initialProfession(): string {
  const p = new URLSearchParams(location.search).get('p');
  return professions.some((x) => x.id === p) && p ? p : (professions[0]?.id ?? 'mech');
}

function initialShowTpl(): boolean {
  return new URLSearchParams(location.search).get('tpl') === '1';
}

/** Текст шрифтом игры, перенесённый как в игре; `max` — лимит строк. */
function Px({
  tpl,
  vars,
  showTpl,
  width = FREE_WIDTH,
  max,
}: {
  tpl: string;
  vars: Record<TplVar, string>;
  showTpl: boolean;
  width?: number;
  max?: number;
}) {
  const filled = fill(tpl, vars);
  const lines = layoutText(filled, width);
  const over = max !== undefined && lines.length > max;
  const tooWide = lines.some((line) => measure(line.text) > width);
  return (
    <div className="px-block">
      <div className={over || tooWide ? 'px px--over' : 'px'} style={{ width: width * 2 }}>
        {lines.map((line, i) => (
          <div key={i} className="px__line">
            {line.text || ' '}
          </div>
        ))}
      </div>
      {max !== undefined ? (
        <span className={over ? 'badge badge--over' : 'badge'}>
          {text.lines(lines.length, max)}
        </span>
      ) : null}
      {showTpl && tpl !== filled ? <div className="tpl">{tpl}</div> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sec">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Person({
  person,
  vars,
  showTpl,
}: {
  person: BridgePerson;
  vars: Record<TplVar, string>;
  showTpl: boolean;
}) {
  return (
    <div className="card">
      <Px tpl={person.name} vars={vars} showTpl={showTpl} />
      <Px tpl={person.role} vars={vars} showTpl={showTpl} />
      <Px
        tpl={person.hint}
        vars={vars}
        showTpl={showTpl}
        width={FEEDBACK_WIDTH}
        max={FEEDBACK_LINES}
      />
    </div>
  );
}

function Options({
  options,
  vars,
  showTpl,
}: {
  options: PickOption[];
  vars: Record<TplVar, string>;
  showTpl: boolean;
}) {
  return (
    <ol className="opts">
      {options.map((o, i) => (
        <li key={i} className={o.good ? 'opt opt--good' : 'opt opt--bad'}>
          <span className="opt__mark">{o.good ? text.good : text.bad}</span>
          <Px
            tpl={o.text}
            vars={vars}
            showTpl={showTpl}
            width={CHOICE_WIDTH}
            max={MAX_CHOICE_LINES}
          />
          <Px
            tpl={o.feedback}
            vars={vars}
            showTpl={showTpl}
            width={FEEDBACK_WIDTH}
            max={FEEDBACK_LINES}
          />
        </li>
      ))}
    </ol>
  );
}

function ClusterPage({ id, showTpl }: { id: string; showTpl: boolean }) {
  const c = clusterContent(id);
  const vars = clusterVars(id);
  const p = { showTpl, vars };
  const via = c.bridge.via;
  return (
    <main className="page">
      <Section title={`${text.cluster} ${c.cluster} · ${holland.types[c.cluster].name}`}>
        <p className="note">
          {text.vars}: {JSON.stringify(vars)}
        </p>
      </Section>

      <Section title={text.company}>
        <div className="card">
          <Px tpl={c.company.name} {...p} />
          <Px tpl={c.company.about} {...p} />
        </div>
      </Section>

      <Section title={text.bridge}>
        <h3>{text.chain}</h3>
        <div className="chain">
          <div className="card card--small">{text.hero}</div>
          <div className="card card--small">{text.acquaintances[via]}</div>
          <Person person={c.bridge.middle} {...p} />
          <Person person={c.bridge.specialist} {...p} />
        </div>
        <h3>{text.hints}</h3>
        <div className="grid">
          {(Object.keys(text.acquaintances) as AcquaintanceId[]).map((a) => (
            <div key={a} className={a === via ? 'card card--hl' : 'card'}>
              <div className="label">
                {text.acquaintances[a]}
                {a === via ? ` — ${text.shortest}` : ''}
              </div>
              <Px tpl={c.bridge.hints[a]} {...p} width={FEEDBACK_WIDTH} max={FEEDBACK_LINES} />
            </div>
          ))}
        </div>
      </Section>

      <Section title={text.vacancies}>
        <div className="grid">
          {c.vacancies.map((v, i) => (
            <div key={i} className="card">
              <div className="label">
                {text.sources[v.source]} · {v.sourceName}
              </div>
              <Px tpl={v.title} {...p} />
              <Px tpl={v.employer} {...p} />
              <Px tpl={v.body} {...p} />
              <div className="label">{text.why}</div>
              <Px tpl={v.why} {...p} width={FEEDBACK_WIDTH} max={FEEDBACK_LINES} />
            </div>
          ))}
        </div>
      </Section>

      <Section title={text.fair}>
        <div className="grid">
          {c.fairStands.map((s, i) => (
            <div key={i} className={s.relevant ? 'card card--hl' : 'card'}>
              <div className="label">
                {s.relevant ? text.relevant : text.notRelevant} · {text.cost(s.cost)}
              </div>
              <Px tpl={s.name} {...p} />
              <Px tpl={s.about} {...p} />
              <div className="label">{text.why}</div>
              <Px tpl={s.why} {...p} width={FEEDBACK_WIDTH} max={FEEDBACK_LINES} />
              <Options options={s.questions} {...p} />
            </div>
          ))}
        </div>
      </Section>

      <Section title={text.portfolio(vars.profession)}>
        <Options options={c.portfolio} {...p} />
      </Section>
    </main>
  );
}

function App() {
  const [id, setId] = useState(initialProfession);
  const [showTpl, setShowTpl] = useState(initialShowTpl);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    params.set('p', id);
    if (showTpl) params.set('tpl', '1');
    else params.delete('tpl');
    history.replaceState(null, '', `?${params.toString()}`);
  }, [id, showTpl]);

  return (
    <div className="dev">
      <header className="head">
        <h1>{text.title}</h1>
        <label>
          <input
            type="checkbox"
            checked={showTpl}
            onChange={(e) => {
              setShowTpl(e.target.checked);
            }}
          />{' '}
          {text.showTpl}
        </label>
        <nav className="switch">
          {RIASEC_KEYS.map((key) => (
            <div key={key} className="switch__row">
              <span className="switch__key">{key}</span>
              {professionsOf(key).map((pid) => (
                <button
                  key={pid}
                  type="button"
                  aria-pressed={pid === id}
                  onClick={() => {
                    setId(pid);
                  }}
                >
                  {professions.find((x) => x.id === pid)?.name ?? pid}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <p className="note">{text.legend}</p>
      </header>
      <ClusterPage key={id} id={id} showTpl={showTpl} />
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
