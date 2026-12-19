import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dependencyLinks, linkedProjectIds } from '../domain/dependencies.ts';
import { addMonths, type GanttAxis, ganttAxis, ganttBar, ganttDayPct, ganttEdgePct, monthOf } from '../domain/gantt.ts';
import { projectPhase } from '../domain/projects.ts';
import type { IsoDate, Project } from '../domain/types.ts';
import { formatDate, PHASE_LABEL, PHASE_ORDER, PROJECT_STATUS_LABEL } from './status.ts';

interface Props {
  projects: Project[];
  today: IsoDate;
  onOpen: (projectId: number) => void;
}

type Range = 'rolling' | 'year';

const LINKS_KEY = 'konsult-mvp.visa-beroenden';
/** Stapelns mitt räknat från radens överkant (se .gantt-bar i styles.css: top 11px, höjd 26px). */
const BAR_MID = 24;
/** Hur långt pilen går rakt ut från stapeln innan den svänger. */
const STUB = 8;

/** Spårets position (tidsaxeln) för en rad, i pixlar relativt Gantt-ytan. */
interface TrackBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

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

  const links = useMemo(() => dependencyLinks(projects), [projects]);
  const conflictsOf = useMemo(() => {
    const names = new Map(projects.map((p) => [p.id, p.name]));
    const map = new Map<number, string[]>();
    for (const l of links) if (l.conflict) map.set(l.toId, [...(map.get(l.toId) ?? []), names.get(l.fromId)!]);
    return map;
  }, [projects, links]);

  const [showLinks, setShowLinksState] = useState(() => localStorage.getItem(LINKS_KEY) !== 'false');
  const setShowLinks = (v: boolean) => {
    setShowLinksState(v);
    localStorage.setItem(LINKS_KEY, String(v));
  };
  const [hoverId, setHoverId] = useState<number | null>(null);
  const linked = hoverId != null ? linkedProjectIds(hoverId, links) : null;

  // Mät var raderna hamnar, så att SVG-lagret kan rita pilar mellan staplarna.
  const ganttRef = useRef<HTMLDivElement>(null);
  const trackRefs = useRef(new Map<number, HTMLDivElement>());
  const [boxes, setBoxes] = useState<{ tracks: Map<number, TrackBox>; width: number; height: number } | null>(null);
  const rowOrder = rows.map((r) => r.project.id).join(',');
  useLayoutEffect(() => {
    const container = ganttRef.current;
    if (!container) return;
    const measure = () => {
      const c = container.getBoundingClientRect();
      const tracks = new Map<number, TrackBox>();
      for (const [id, el] of trackRefs.current) {
        const r = el.getBoundingClientRect();
        tracks.set(id, {
          left: r.left - c.left + container.scrollLeft,
          top: r.top - c.top + container.scrollTop,
          width: r.width,
          height: r.height,
        });
      }
      setBoxes({ tracks, width: container.scrollWidth, height: container.scrollHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [rowOrder, showLinks]);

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
        {links.length > 0 ? (
          <label className="toggle">
            <input type="checkbox" checked={showLinks} onChange={(e) => setShowLinks(e.target.checked)} />
            Visa beroenden ({links.length})
          </label>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="empty">Inga projekt ännu.</p>
      ) : (
        <div
          className={`gantt${linked ? ' hovering' : ''}`}
          role="table"
          aria-label="Projekt på tidslinje"
          ref={ganttRef}
          onMouseLeave={() => setHoverId(null)}
        >
          {showLinks && boxes ? (
            <DependencyLines
              links={links}
              projects={projects}
              axis={axis}
              boxes={boxes}
              hoverId={hoverId}
            />
          ) : null}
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

          {rows.map(({ project, phase, bar }) => {
            const conflictWith = conflictsOf.get(project.id);
            const warning = conflictWith
              ? `Startar innan ${conflictWith.join(' och ')} är klart`
              : null;
            return (
            <div
              key={project.id}
              className={[
                'gantt-row',
                phase === 'ENDED' ? 'dim' : '',
                linked?.has(project.id) ? (project.id === hoverId ? 'hovered' : 'linked') : '',
              ].join(' ')}
              role="row"
              onMouseEnter={() => setHoverId(project.id)}
            >
              <button type="button" className="gantt-name link-plain" onClick={() => onOpen(project.id)} title="Redigera projektet">
                <span className="name">{project.name}</span>
                <span className="meta">
                  {PHASE_LABEL[phase]} · {PROJECT_STATUS_LABEL[project.status]}
                </span>
                {warning ? <span className="dep-warn">⚠ {warning}</span> : null}
              </button>
              <div
                className="gantt-track"
                role="cell"
                ref={(el) => {
                  if (el) trackRefs.current.set(project.id, el);
                  else trackRefs.current.delete(project.id);
                }}
              >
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
                      warning ? 'has-conflict' : '',
                    ].join(' ')}
                    style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                    onClick={() => onOpen(project.id)}
                    title={`${project.name}: ${formatDate(project.start_date)} – ${bar.openEnded ? 'inget slutdatum' : formatDate(project.end_date)} (${PROJECT_STATUS_LABEL[project.status]})${warning ? `\n⚠ ${warning}` : ''}`}
                  >
                    <span>
                      {warning ? '⚠ ' : ''}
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
            );
          })}
        </div>
      )}
      <p className="hint">
        Klicka på ett projekt för att redigera det.{' '}
        {current ? 'Den markerade kolumnen är innevarande månad och strecket är idag. ' : ''}
        Mörk stapel = bekräftat, randig = preliminärt. ‹ och › betyder att projektet fortsätter utanför perioden.
        {links.length > 0
          ? ' Pilarna går från ett projekts slut till starten på projektet som väntar på det. Röd pil och ⚠ = projektet startar innan det det beror på är klart. Håll musen över ett projekt för att se dess kopplingar.'
          : ''}
      </p>
    </div>
  );
}

interface LinesProps {
  links: ReturnType<typeof dependencyLinks>;
  projects: Project[];
  axis: GanttAxis;
  boxes: { tracks: Map<number, TrackBox>; width: number; height: number };
  hoverId: number | null;
}

/** SVG-lager med pilar från beroendets slut till det beroende projektets start. */
function DependencyLines({ links, projects, axis, boxes, hoverId }: LinesProps) {
  const byId = new Map(projects.map((p) => [p.id, p]));
  return (
    <svg className="gantt-links" width={boxes.width} height={boxes.height} aria-hidden="true">
      <defs>
        {(['normal', 'conflict', 'active'] as const).map((kind) => (
          <marker key={kind} id={`gantt-arrow-${kind}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" className={`arrow-${kind}`} />
          </marker>
        ))}
      </defs>
      {links.map((l) => {
        const from = byId.get(l.fromId);
        const to = byId.get(l.toId);
        const a = boxes.tracks.get(l.fromId);
        const b = boxes.tracks.get(l.toId);
        if (!from || !to || !a || !b) return null;
        const endPct = ganttEdgePct(from.end_date, axis, 'end');
        const startPct = ganttEdgePct(to.start_date, axis, 'start');
        // Båda ändarna utanför axeln på samma sida: inget att rita i perioden.
        if ((endPct === 0 && startPct === 0) || (endPct === 100 && startPct === 100)) return null;
        const x1 = a.left + (endPct / 100) * a.width;
        const y1 = a.top + BAR_MID;
        const x2 = b.left + (startPct / 100) * b.width;
        const y2 = b.top + BAR_MID;
        // Rakt ut från slutet, ned/upp till rätt rad och in i starten. Om starten ligger
        // till vänster om slutet (krock) går linjen längs radgränsen och tillbaka.
        const d =
          x2 - x1 >= STUB * 2
            ? `M${x1},${y1} H${x1 + STUB} V${y2} H${x2}`
            : (() => {
                const yEdge = y2 > y1 ? b.top : b.top + b.height;
                return `M${x1},${y1} H${x1 + STUB} V${yEdge} H${x2 - STUB} V${y2} H${x2}`;
              })();
        const active = hoverId != null && (l.fromId === hoverId || l.toId === hoverId);
        const faded = hoverId != null && !active;
        const kind = l.conflict ? 'conflict' : active ? 'active' : 'normal';
        return (
          <path
            key={`${l.fromId}-${l.toId}`}
            d={d}
            className={['link', l.conflict ? 'conflict' : '', active ? 'active' : '', faded ? 'faded' : ''].join(' ')}
            markerEnd={`url(#gantt-arrow-${kind})`}
          >
            <title>
              {to.name} väntar på {from.name}
              {l.conflict ? ' (startar innan det är klart)' : ''}
            </title>
          </path>
        );
      })}
    </svg>
  );
}
