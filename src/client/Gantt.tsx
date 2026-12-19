import { useMemo, useState } from 'react';
import { addMonths, ganttAxis, ganttBar, ganttDayPct, monthOf } from '../domain/gantt.ts';
import { projectPhase } from '../domain/projects.ts';
import type { IsoDate, Project } from '../domain/types.ts';
import { formatDate, PHASE_LABEL, PHASE_ORDER, PROJECT_STATUS_LABEL } from './status.ts';

interface Props {
  projects: Project[];
  today: IsoDate;
  onOpen: (projectId: number) => void;
}

type Range = 'rolling' | 'year';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Tidslinje: ett projekt per rad, stapel från start- till slutdatum, månader på axeln. */
export function Gantt({ projects, today, onOpen }: Props) {
  const currentMonth = monthOf(today);
  const [range, setRange] = useState<Range>('rolling');
  const [rollingStart, setRollingStart] = useState(currentMonth);
  const [year, setYear] = useState(Number(today.slice(0, 4)));

  const firstMonth = range === 'rolling' ? rollingStart : `${year}-01`;
  const axis = useMemo(() => ganttAxis(firstMonth, 12), [firstMonth]);
  const todayPct = ganttDayPct(today, axis);
  const current = axis.months.find((m) => m.month === currentMonth);

  const rows = [...projects]
    .map((project) => ({ project, phase: projectPhase(project, today), bar: ganttBar(project, axis) }))
    .sort(
      (a, b) =>
        PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase) ||
        a.project.start_date.localeCompare(b.project.start_date) ||
        a.project.name.localeCompare(b.project.name, 'sv'),
    );

  const step = (n: number) => (range === 'rolling' ? setRollingStart((m) => addMonths(m, n)) : setYear((y) => y + n));
  const isHome = range === 'rolling' ? rollingStart === currentMonth : year === Number(today.slice(0, 4));
  const label = range === 'rolling'
    ? `${MONTHS[Number(axis.months[0]!.month.slice(5)) - 1]} ${axis.months[0]!.month.slice(0, 4)} – ${MONTHS[Number(axis.months[11]!.month.slice(5)) - 1]} ${axis.months[11]!.month.slice(0, 4)}`
    : String(year);

  return (
    <div className="gantt-wrap">
      <div className="toolbar">
        <div className="segmented small" role="group" aria-label="Tidsperiod">
          <button type="button" className={range === 'rolling' ? 'active' : undefined} onClick={() => setRange('rolling')}>
            12 månader framåt
          </button>
          <button type="button" className={range === 'year' ? 'active' : undefined} onClick={() => setRange('year')}>
            Kalenderår
          </button>
        </div>
        <div className="week-nav">
          <button type="button" onClick={() => step(-1)} aria-label={range === 'rolling' ? 'En månad bakåt' : 'Föregående år'}>‹</button>
          <span>{label}</span>
          <button type="button" onClick={() => step(1)} aria-label={range === 'rolling' ? 'En månad framåt' : 'Nästa år'}>›</button>
          <button
            type="button"
            className="link"
            disabled={isHome}
            onClick={() => (range === 'rolling' ? setRollingStart(currentMonth) : setYear(Number(today.slice(0, 4))))}
          >
            Idag
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="empty">Inga projekt ännu.</p>
      ) : (
        <div className="gantt" role="table" aria-label="Projekt på tidslinje">
          <div className="gantt-row gantt-head" role="row">
            <div className="gantt-name" role="columnheader">Projekt</div>
            <div className="gantt-track" role="columnheader">
              {axis.months.map((m) => (
                <div
                  key={m.month}
                  className={`gantt-month${m.month === currentMonth ? ' current' : ''}`}
                  style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                >
                  {MONTHS[Number(m.month.slice(5)) - 1]}
                  {m.month.endsWith('-01') || m === axis.months[0] ? <span className="year">{m.month.slice(0, 4)}</span> : null}
                </div>
              ))}
            </div>
          </div>

          {rows.map(({ project, phase, bar }) => (
            <div key={project.id} className={`gantt-row${phase === 'ENDED' ? ' dim' : ''}`} role="row">
              <button type="button" className="gantt-name link-plain" onClick={() => onOpen(project.id)} title="Redigera projektet">
                <span className="name">{project.name}</span>
                <span className="meta">
                  {PHASE_LABEL[phase]} · {PROJECT_STATUS_LABEL[project.status]}
                </span>
              </button>
              <div className="gantt-track" role="cell">
                {axis.months.map((m) => (
                  <div
                    key={m.month}
                    className={`gantt-grid${m.month === currentMonth ? ' current' : ''}`}
                    style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}
                  />
                ))}
                {todayPct != null ? <div className="gantt-today" style={{ left: `${todayPct}%` }} /> : null}
                {bar.visible ? (
                  <button
                    type="button"
                    className={[
                      'gantt-bar',
                      `bar-${project.status}`,
                      bar.clippedStart ? 'clip-start' : '',
                      bar.clippedEnd ? 'clip-end' : '',
                      bar.openEnded ? 'open-end' : '',
                    ].join(' ')}
                    style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                    onClick={() => onOpen(project.id)}
                    title={`${project.name}: ${formatDate(project.start_date)} – ${bar.openEnded ? 'inget slutdatum' : formatDate(project.end_date)} (${PROJECT_STATUS_LABEL[project.status]})`}
                  >
                    <span>
                      {bar.clippedStart ? '‹ ' : ''}
                      {formatDate(project.start_date)} – {bar.openEnded ? 'inget slutdatum' : formatDate(project.end_date)}
                      {bar.clippedEnd && !bar.openEnded ? ' ›' : ''}
                    </span>
                  </button>
                ) : (
                  <button type="button" className={`gantt-outside ${bar.outside}`} onClick={() => onOpen(project.id)}>
                    {bar.outside === 'before'
                      ? `‹ Slutade ${formatDate(project.end_date)}`
                      : `Börjar ${formatDate(project.start_date)} ›`}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="hint">
        Klicka på ett projekt för att redigera det.{' '}
        {current ? 'Den markerade kolumnen är innevarande månad och strecket är idag. ' : ''}
        Mörk stapel = bekräftat, randig = preliminärt. ‹ och › betyder att projektet fortsätter utanför perioden.
      </p>
    </div>
  );
}
