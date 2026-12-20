import { useCallback, useEffect, useMemo, useState } from 'react';
import { benchList, buildMatrix } from '../domain/capacity.ts';
import { defaultStartWeek, filterConsultants, listRoles, listSkills } from '../domain/filter.ts';
import type { ConsultantInput, IsoWeek, ProjectInput } from '../domain/types.ts';
import { addWeeks, localIsoDate, weekOfDate, weekRange } from '../domain/week.ts';
import {
  type AllData,
  createConsultant,
  createProject,
  deleteConsultant,
  deleteProject,
  fetchData,
  resetData,
  setAllocation,
  updateConsultant,
  updateProject,
} from './api.ts';
import { Bench } from './Bench.tsx';
import { ConsultantForm } from './ConsultantForm.tsx';
import { Consultants } from './Consultants.tsx';
import { Gantt } from './Gantt.tsx';
import { Matrix } from './Matrix.tsx';
import { ProjectDetail } from './ProjectDetail.tsx';
import { ProjectForm } from './ProjectForm.tsx';
import { Projects } from './Projects.tsx';
import { SidePanel } from './SidePanel.tsx';
import { STATUS_HELP, STATUS_LABEL, STATUS_ORDER } from './status.ts';

const MATRIX_WEEKS = 12;
const BENCH_WEEKS = 4;

type Tab = 'matrix' | 'bench' | 'projects' | 'consultants';
type ProjectView = 'list' | 'gantt';

const VIEW_KEY = 'konsult-mvp.projektvy';
const savedView = (): ProjectView => (localStorage.getItem(VIEW_KEY) === 'gantt' ? 'gantt' : 'list');

/** Högst en sidopanel åt gången: en konsults vecka, ett projektformulär eller ett konsultformulär. */
type Panel =
  | { kind: 'cell'; consultantId: number; week: IsoWeek }
  | { kind: 'project'; projectId: number | null }
  | { kind: 'consultant'; consultantId: number | null }
  | null;

export function App() {
  const currentWeek = useMemo(() => weekOfDate(new Date()), []);
  const today = useMemo(() => localIsoDate(new Date()), []);
  const [data, setData] = useState<AllData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('matrix');
  const [role, setRole] = useState('');
  const [skill, setSkill] = useState('');
  const [startWeek, setStartWeek] = useState<IsoWeek | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  /** Projektet som visas i projektfliken, null = listan. */
  const [openProjectId, setOpenProjectId] = useState<number | null>(null);
  const [projectView, setProjectViewState] = useState<ProjectView>(savedView);
  const setProjectView = (v: ProjectView) => {
    setProjectViewState(v);
    localStorage.setItem(VIEW_KEY, v);
  };
  const selected = panel?.kind === 'cell' ? panel : null;
  const setSelected = (s: { consultantId: number; week: IsoWeek } | null) => setPanel(s ? { kind: 'cell', ...s } : null);

  useEffect(() => {
    fetchData()
      .then((d) => {
        setData(d);
        setStartWeek(defaultStartWeek(currentWeek, d.allocations));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [currentWeek]);

  const consultants = useMemo(
    () => (data ? filterConsultants(data.consultants, { role, skill }) : []),
    [data, role, skill],
  );
  const matrixWeeks = useMemo(() => (startWeek ? weekRange(startWeek, MATRIX_WEEKS) : []), [startWeek]);
  const benchWeeks = useMemo(() => (startWeek ? weekRange(startWeek, BENCH_WEEKS) : []), [startWeek]);
  const rows = useMemo(
    () => (data ? buildMatrix({ ...data, consultants }, matrixWeeks) : []),
    [data, consultants, matrixWeeks],
  );
  const bench = useMemo(
    () => (data && startWeek ? benchList({ ...data, consultants }, startWeek, BENCH_WEEKS) : []),
    [data, consultants, startWeek],
  );

  const conflicts = useMemo(() => {
    let overbooked = 0;
    let risk = 0;
    for (const r of rows) for (const c of r.cells) {
      if (c.status === 'OVERBOOKED') overbooked++;
      else if (c.status === 'RISK') risk++;
    }
    return { overbooked, risk };
  }, [rows]);

  const selectedConsultant = selected && data?.consultants.find((c) => c.id === selected.consultantId);

  const save = useCallback(
    async (changes: { project_id: number; allocation_pct: number }[]) => {
      if (!selected) return;
      let latest: AllData | null = null;
      try {
        for (const ch of changes) {
          latest = await setAllocation({ consultant_id: selected.consultantId, week: selected.week, ...ch });
        }
      } finally {
        // Även vid fel: visa det som hann sparas.
        setData(latest ?? (await fetchData()));
      }
    },
    [selected],
  );

  const editingProject = panel?.kind === 'project' && panel.projectId != null
    ? data?.projects.find((p) => p.id === panel.projectId)
    : undefined;
  const openProject = openProjectId != null ? data?.projects.find((p) => p.id === openProjectId) : undefined;

  async function saveProject(input: ProjectInput) {
    if (panel?.kind !== 'project') return;
    if (panel.projectId == null) {
      const result = await createProject(input);
      setData(result);
      setTab('projects');
      setOpenProjectId(result.id);
    } else {
      setData(await updateProject(panel.projectId, input));
    }
    setPanel(null);
  }

  async function removeProject() {
    if (panel?.kind !== 'project' || panel.projectId == null) return;
    setData(await deleteProject(panel.projectId));
    if (openProjectId === panel.projectId) setOpenProjectId(null);
    setPanel(null);
  }

  const editingConsultant = panel?.kind === 'consultant' && panel.consultantId != null
    ? data?.consultants.find((c) => c.id === panel.consultantId)
    : undefined;

  async function saveConsultant(input: ConsultantInput) {
    if (panel?.kind !== 'consultant') return;
    if (panel.consultantId == null) setData(await createConsultant(input));
    else setData(await updateConsultant(panel.consultantId, input));
    setPanel(null);
  }

  async function removeConsultant() {
    if (panel?.kind !== 'consultant' || panel.consultantId == null) return;
    setData(await deleteConsultant(panel.consultantId));
    setPanel(null);
  }

  const editConsultant = (consultantId: number) => setPanel({ kind: 'consultant', consultantId });

  function showProject(projectId: number) {
    setTab('projects');
    setOpenProjectId(projectId);
  }

  async function reset() {
    if (!window.confirm('Återställ all data till demodatan? Dina ändringar försvinner.')) return;
    setData(await resetData());
  }

  if (loadError) return <div className="app"><p className="error">Kunde inte ladda data: {loadError}. Körs servern?</p></div>;
  if (!data || !startWeek) return <div className="app"><p className="empty">Laddar…</p></div>;

  return (
    <div className={`app${panel ? ' with-panel' : ''}`}>
      <header className="topbar">
        <h1>Konsultbeläggning</h1>
        <nav className="tabs" aria-label="Vy">
          <button type="button" className={tab === 'matrix' ? 'active' : undefined} onClick={() => setTab('matrix')}>
            Beläggning
          </button>
          <button type="button" className={tab === 'bench' ? 'active' : undefined} onClick={() => setTab('bench')}>
            Bänk
          </button>
          <button
            type="button"
            className={tab === 'projects' ? 'active' : undefined}
            onClick={() => {
              setTab('projects');
              setOpenProjectId(null);
            }}
          >
            Projekt
          </button>
          <button
            type="button"
            className={tab === 'consultants' ? 'active' : undefined}
            onClick={() => setTab('consultants')}
          >
            Konsulter
          </button>
        </nav>
        <button type="button" className="link" onClick={reset}>Återställ demodata</button>
      </header>

      {tab === 'matrix' || tab === 'bench' ? (
      <div className="toolbar">
        <label>
          Roll
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Alla roller</option>
            {listRoles(data.consultants).map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label>
          Skill
          <select value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option value="">Alla skills</option>
            {listSkills(data.consultants).map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        {role || skill ? (
          <button type="button" className="link" onClick={() => { setRole(''); setSkill(''); }}>Rensa filter</button>
        ) : null}

        <div className="week-nav">
          <button type="button" onClick={() => setStartWeek(addWeeks(startWeek, -4))} aria-label="4 veckor bakåt">«</button>
          <button type="button" onClick={() => setStartWeek(addWeeks(startWeek, -1))} aria-label="1 vecka bakåt">‹</button>
          <span>Från v{Number(startWeek.slice(5))} {startWeek.slice(0, 4)}</span>
          <button type="button" onClick={() => setStartWeek(addWeeks(startWeek, 1))} aria-label="1 vecka framåt">›</button>
          <button type="button" onClick={() => setStartWeek(addWeeks(startWeek, 4))} aria-label="4 veckor framåt">»</button>
          <button type="button" className="link" onClick={() => setStartWeek(currentWeek)}>Denna vecka</button>
        </div>
      </div>
      ) : null}

      <main>
        {tab === 'matrix' ? (
          <>
            <div className="legend">
              {STATUS_ORDER.map((s) => (
                <span key={s} title={STATUS_HELP[s]}>
                  <i className={`swatch status-${s}`} /> {STATUS_LABEL[s]}
                </span>
              ))}
              <span className="counts">
                {consultants.length} konsulter · <b className="c-over">{conflicts.overbooked} överbelagda</b> ·{' '}
                <b className="c-risk">{conflicts.risk} risk</b> (celler)
              </span>
            </div>
            <Matrix
              rows={rows}
              weeks={matrixWeeks}
              currentWeek={currentWeek}
              selected={selected}
              onSelect={(consultantId, week) => setSelected({ consultantId, week })}
              onEditConsultant={editConsultant}
            />
            <p className="hint">
              Siffran är total beläggning i procent. Klicka på en cell för att justera, eller på ett namn för att
              ändra konsultens tillgänglig tid.
            </p>
          </>
        ) : tab === 'bench' ? (
          <Bench entries={bench} weeks={benchWeeks} onSelect={(consultantId, week) => setSelected({ consultantId, week })} />
        ) : tab === 'consultants' ? (
          <>
            <div className="section-head">
              <p className="bench-intro">
                Tillgänglig tid är hur stor del av en heltidsvecka konsulten kan beläggas. Beläggningen räknas mot den.
              </p>
              <button type="button" className="primary-btn" onClick={() => setPanel({ kind: 'consultant', consultantId: null })}>
                + Ny konsult
              </button>
            </div>
            <Consultants consultants={data.consultants} allocations={data.allocations} onEdit={editConsultant} />
          </>
        ) : openProject ? (
          <ProjectDetail
            key={openProject.id}
            project={openProject}
            data={data}
            today={today}
            currentWeek={currentWeek}
            selected={selected}
            onBack={() => setOpenProjectId(null)}
            onEdit={() => setPanel({ kind: 'project', projectId: openProject.id })}
            onSelect={(consultantId, week) => setSelected({ consultantId, week })}
          />
        ) : (
          <>
            <div className="section-head">
              <div className="segmented" role="group" aria-label="Visa projekt som">
                <button type="button" className={projectView === 'list' ? 'active' : undefined} onClick={() => setProjectView('list')}>
                  Lista
                </button>
                <button type="button" className={projectView === 'gantt' ? 'active' : undefined} onClick={() => setProjectView('gantt')}>
                  Gantt
                </button>
              </div>
              <button type="button" className="primary-btn" onClick={() => setPanel({ kind: 'project', projectId: null })}>
                + Nytt projekt
              </button>
            </div>
            {projectView === 'list' ? (
              <Projects
                projects={data.projects}
                allocations={data.allocations}
                today={today}
                onOpen={setOpenProjectId}
                onEdit={(projectId) => setPanel({ kind: 'project', projectId })}
              />
            ) : (
              <Gantt
                projects={data.projects}
                today={today}
                onOpen={(projectId) => setPanel({ kind: 'project', projectId })}
              />
            )}
          </>
        )}
      </main>

      {selected && selectedConsultant ? (
        <SidePanel
          consultant={selectedConsultant}
          week={selected.week}
          projects={data.projects}
          allocations={data.allocations}
          onSave={save}
          onClose={() => setSelected(null)}
          onStep={(d) => setSelected({ consultantId: selected.consultantId, week: addWeeks(selected.week, d) })}
          onOpenProject={showProject}
        />
      ) : null}

      {panel?.kind === 'consultant' && (panel.consultantId == null || editingConsultant) ? (
        <ConsultantForm
          consultant={editingConsultant}
          consultants={data.consultants}
          projects={data.projects}
          allocations={data.allocations}
          onSave={saveConsultant}
          onDelete={removeConsultant}
          onClose={() => setPanel(null)}
        />
      ) : null}

      {panel?.kind === 'project' && (panel.projectId == null || editingProject) ? (
        <ProjectForm
          project={editingProject}
          projects={data.projects}
          allocations={data.allocations}
          onSave={saveProject}
          onDelete={removeProject}
          onClose={() => setPanel(null)}
          onShowAllocations={
            editingProject && openProjectId !== editingProject.id
              ? () => {
                  showProject(editingProject.id);
                  setPanel(null);
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
