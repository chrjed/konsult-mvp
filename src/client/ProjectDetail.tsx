import { useMemo, useState } from 'react';
import { buildMatrix, type CapacityData } from '../domain/capacity.ts';
import { isWeekInProject, projectAllocationView, projectPhase } from '../domain/projects.ts';
import type { IsoDate, IsoWeek, Project } from '../domain/types.ts';
import { formatDate, PHASE_LABEL, PROJECT_STATUS_LABEL, STATUS_LABEL } from './status.ts';

interface Props {
  project: Project;
  data: CapacityData;
  today: IsoDate;
  currentWeek: IsoWeek;
  selected: { consultantId: number; week: IsoWeek } | null;
  onBack: () => void;
  onEdit: () => void;
  onSelect: (consultantId: number, week: IsoWeek) => void;
}

/**
 * Allokering utifrån projekt: vilka konsulter som arbetar i projektet och hur mycket, vecka för vecka.
 * Färgen visar konsultens totala status den veckan, så att konflikter med andra projekt syns.
 */
export function ProjectDetail({ project, data, today, currentWeek, selected, onBack, onEdit, onSelect }: Props) {
  const [extra, setExtra] = useState<number[]>([]);
  const view = useMemo(
    () => projectAllocationView(project, data.consultants, data.allocations, extra),
    [project, data, extra],
  );
  const statusByCell = useMemo(() => {
    const ids = new Set(view.rows.map((r) => r.consultant.id));
    const matrix = buildMatrix({ ...data, consultants: data.consultants.filter((c) => ids.has(c.id)) }, view.weeks);
    return new Map(matrix.flatMap((r) => r.cells.map((c) => [`${r.consultant.id}|${c.week}`, c] as const)));
  }, [data, view]);

  const phase = projectPhase(project, today);
  const notInProject = data.consultants.filter((c) => !view.rows.some((r) => r.consultant.id === c.id));

  return (
    <div className="project-detail">
      <button type="button" className="link back" onClick={onBack}>‹ Alla projekt</button>
      <div className="detail-head">
        <div>
          <h2>{project.name}</h2>
          <div className="detail-meta">
            <span className={`phase phase-${phase}`}>{PHASE_LABEL[phase]}</span>
            <span className={`tag tag-${project.status}`}>{PROJECT_STATUS_LABEL[project.status]}</span>
            <span>{formatDate(project.start_date)} – {formatDate(project.end_date)}</span>
            <span>· {view.rows.filter((r) => r.total > 0).length} konsulter</span>
          </div>
          {project.description ? <p className="description-full">{project.description}</p> : null}
        </div>
        <button type="button" onClick={onEdit}>Redigera projekt</button>
      </div>

      <div className="toolbar">
        <label>
          Lägg till konsult
          <select
            value=""
            onChange={(e) => {
              const id = Number(e.target.value);
              if (id) setExtra((x) => [...x, id]);
            }}
          >
            <option value="">Välj konsult…</option>
            {notInProject.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.role})</option>
            ))}
          </select>
        </label>
        <span className="hint">Klicka på en vecka för att ändra konsultens allokeringar.</span>
      </div>

      {view.rows.length === 0 ? (
        <p className="empty">Ingen är allokerad till projektet än. Lägg till en konsult ovan.</p>
      ) : (
        <div className="matrix-wrap">
          <table className="matrix">
            <thead>
              <tr>
                <th className="name-col">Konsult</th>
                {view.weeks.map((w, i) => (
                  <th key={w} className={w === currentWeek ? 'current' : undefined} title={w}>
                    v{Number(w.slice(5))}
                    {i === 0 || w.endsWith('-01') ? <span className="year">{w.slice(0, 4)}</span> : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.rows.map(({ consultant, pct }) => (
                <tr key={consultant.id}>
                  <th className="name-col" scope="row">
                    <div className="name">{consultant.name}</div>
                    <div className="meta">{consultant.role}</div>
                  </th>
                  {view.weeks.map((w, i) => {
                    const cell = statusByCell.get(`${consultant.id}|${w}`)!;
                    const inside = isWeekInProject(project, w);
                    const value = pct[i]!;
                    const isSelected = selected?.consultantId === consultant.id && selected.week === w;
                    return (
                      <td key={w}>
                        <button
                          type="button"
                          className={`cell project-cell${value > 0 ? ` status-${cell.status}` : ' empty'}${inside ? '' : ' outside'}${isSelected ? ' selected' : ''}`}
                          disabled={!inside && value === 0}
                          onClick={() => onSelect(consultant.id, w)}
                          title={
                            inside
                              ? `${consultant.name}, ${w}: ${value} % i projektet. Totalt ${cell.committed + cell.planned} % av ${cell.capacity} % (${STATUS_LABEL[cell.status]}).`
                              : `${w} ligger utanför projektets period`
                          }
                        >
                          <span className="total">{value > 0 ? value : inside ? '·' : ''}</span>
                          {value > 0 && cell.status !== 'FREE' && cell.status !== 'FULL' ? (
                            <span className="planned">{STATUS_LABEL[cell.status].toLowerCase()}</span>
                          ) : null}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th className="name-col" scope="row">Summa i projektet</th>
                {view.weekTotals.map((t, i) => (
                  <td key={view.weeks[i]} className="sum-cell">{t > 0 ? t : ''}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="hint">
        Siffran är konsultens procent i detta projekt. Färgen visar konsultens totala beläggning den veckan, alla projekt
        räknade. Summan är i procent av en heltidsvecka (100 = en heltidsperson).
      </p>
    </div>
  );
}
