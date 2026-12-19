import { projectPhase, projectStats } from '../domain/projects.ts';
import type { Allocation, IsoDate, Project } from '../domain/types.ts';
import { weekOfIsoDate } from '../domain/week.ts';
import { formatDate, formatWeek, PHASE_LABEL, PHASE_ORDER, PROJECT_STATUS_LABEL } from './status.ts';

interface Props {
  projects: Project[];
  allocations: Allocation[];
  today: IsoDate;
  onOpen: (projectId: number) => void;
  onEdit: (projectId: number) => void;
  onCreate: () => void;
}

/** Lista över alla projekt. Pågående först, sedan planerade, sedan avslutade. */
export function Projects({ projects, allocations, today, onOpen, onEdit, onCreate }: Props) {
  const rows = projects
    .map((project) => ({ project, phase: projectPhase(project, today), stats: projectStats(project.id, allocations) }))
    .sort(
      (a, b) =>
        PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase) ||
        a.project.start_date.localeCompare(b.project.start_date) ||
        a.project.name.localeCompare(b.project.name, 'sv'),
    );

  return (
    <div className="projects">
      <div className="section-head">
        <p className="bench-intro">
          Ett projekt är själva arbetet. En allokering är hur mycket av en konsults vecka som går till projektet.
          Klicka på ett projekt för att se allokeringarna.
        </p>
        <button type="button" className="primary-btn" onClick={onCreate}>+ Nytt projekt</button>
      </div>
      {rows.length === 0 ? (
        <p className="empty">Inga projekt ännu. Skapa det första med "Nytt projekt".</p>
      ) : (
        <table className="bench-table project-table">
          <thead>
            <tr>
              <th>Projekt</th>
              <th>Period</th>
              <th>Status</th>
              <th>Bekräftelse</th>
              <th className="num">Konsulter</th>
              <th aria-label="Åtgärder" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ project, phase, stats }) => (
              <tr key={project.id} className={`clickable${phase === 'ENDED' ? ' dim' : ''}`} onClick={() => onOpen(project.id)}>
                <th scope="row">
                  <button type="button" className="link-plain name" onClick={() => onOpen(project.id)}>
                    {project.name}
                  </button>
                  {project.description ? <div className="meta description">{project.description}</div> : null}
                </th>
                <td className="nowrap">
                  {formatDate(project.start_date)} – {formatDate(project.end_date)}
                  <div className="meta">
                    {formatWeek(weekOfIsoDate(project.start_date))} – {formatWeek(weekOfIsoDate(project.end_date))}
                  </div>
                </td>
                <td><span className={`phase phase-${phase}`}>{PHASE_LABEL[phase]}</span></td>
                <td><span className={`tag tag-${project.status}`}>{PROJECT_STATUS_LABEL[project.status]}</span></td>
                <td className="num">{stats.consultantCount}</td>
                <td className="num">
                  <button
                    type="button"
                    className="link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(project.id);
                    }}
                  >
                    Redigera
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
