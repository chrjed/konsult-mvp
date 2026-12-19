import { useEffect, useMemo, useState } from 'react';
import { cellStatus } from '../domain/capacity.ts';
import { projectsForWeek } from '../domain/projects.ts';
import type { Allocation, Consultant, IsoWeek, Project } from '../domain/types.ts';
import { PROJECT_STATUS_LABEL, STATUS_HELP, STATUS_LABEL } from './status.ts';

interface Props {
  consultant: Consultant;
  week: IsoWeek;
  projects: Project[];
  allocations: Allocation[];
  onSave: (changes: { project_id: number; allocation_pct: number }[]) => Promise<void>;
  onClose: () => void;
  onStep: (delta: number) => void;
  onOpenProject: (projectId: number) => void;
}

const parsePct = (raw: string) => {
  const value = raw.trim() === '' ? 0 : Number(raw);
  return { value, valid: Number.isInteger(value) && value >= 0 && value <= 100 };
};

/** Sidopanel för en konsult och vecka: konsultens allokeringar, dvs. hur veckan fördelas på projekt. */
export function SidePanel({ consultant, week, projects, allocations, onSave, onClose, onStep, onOpenProject }: Props) {
  const current = useMemo(() => {
    const map = new Map<number, number>();
    for (const a of allocations) {
      if (a.consultant_id === consultant.id && a.week === week) map.set(a.project_id, a.allocation_pct);
    }
    return map;
  }, [allocations, consultant.id, week]);
  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  // Utkast: procent per projekt-id. Nya rader läggs till via "Lägg till allokering".
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [newProject, setNewProject] = useState('');
  const [newPct, setNewPct] = useState('50');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetDraft = () => setDraft(Object.fromEntries([...current].map(([id, pct]) => [id, String(pct)])));
  useEffect(() => {
    resetDraft();
    setNewProject('');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const rows = Object.entries(draft)
    .map(([id, raw]) => {
      const project = byId.get(Number(id));
      const { value, valid } = parsePct(raw);
      const before = current.get(Number(id)) ?? 0;
      return { id: Number(id), project, raw, value, valid, before, changed: valid && value !== before };
    })
    .filter((r) => r.project)
    .sort(
      (a, b) =>
        Number(b.project!.status === 'confirmed') - Number(a.project!.status === 'confirmed') ||
        a.project!.name.localeCompare(b.project!.name, 'sv'),
    );

  const allValid = rows.every((r) => r.valid);
  const sum = (status: Project['status']) =>
    rows.filter((r) => r.project!.status === status).reduce((s, r) => s + (r.valid ? r.value : 0), 0);
  const committed = sum('confirmed');
  const planned = sum('planned');
  const status = cellStatus(consultant.capacity_pct, committed, planned);
  const free = Math.max(0, consultant.capacity_pct - committed - planned);
  const changes = rows.filter((r) => r.changed);

  // Projekt som pågår veckan och inte redan finns i listan.
  const available = projectsForWeek(projects, week).filter((p) => !(p.id in draft));
  const newPctParsed = parsePct(newPct);

  function addRow() {
    const id = Number(newProject);
    if (!id || !newPctParsed.valid || newPctParsed.value === 0) return;
    setDraft((d) => ({ ...d, [id]: String(newPctParsed.value) }));
    setNewProject('');
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await onSave(changes.map((r) => ({ project_id: r.id, allocation_pct: r.value })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="side-panel" aria-label="Justera allokeringar">
      <header>
        <div>
          <h2>{consultant.name}</h2>
          <div className="meta">
            {consultant.role} · kapacitet {consultant.capacity_pct} %
          </div>
          <div className="skills">
            {consultant.skills.map((s) => (
              <span key={s} className="chip">{s}</span>
            ))}
          </div>
        </div>
        <button type="button" className="icon" onClick={onClose} aria-label="Stäng">×</button>
      </header>

      <div className="week-step">
        <button type="button" onClick={() => onStep(-1)} aria-label="Föregående vecka">‹</button>
        <strong>Vecka {Number(week.slice(5))}, {week.slice(0, 4)}</strong>
        <button type="button" onClick={() => onStep(1)} aria-label="Nästa vecka">›</button>
      </div>

      <div className={`summary status-${status}`}>
        <div className="badge">{STATUS_LABEL[status]}</div>
        <div className="help">{STATUS_HELP[status]}</div>
        <dl>
          <div><dt>Bekräftat</dt><dd>{committed} %</dd></div>
          <div><dt>Preliminärt</dt><dd>{planned} %</dd></div>
          <div><dt>Ledigt</dt><dd>{free} %</dd></div>
        </dl>
      </div>

      <h3>Allokeringar</h3>
      <p className="hint section-hint">Hur stor del av konsultens vecka som går till varje projekt.</p>
      {rows.length === 0 ? <p className="empty-small">Inga allokeringar den här veckan.</p> : null}
      <ul className="alloc-list">
        {rows.map(({ id, project, raw, valid, value, before, changed }) => (
          <li key={id} className={`${changed ? 'changed' : ''}${valid && value === 0 ? ' removed' : ''}`}>
            <div className="alloc-label">
              <button type="button" className="a-name link-plain" onClick={() => onOpenProject(id)} title="Visa projektet">
                {project!.name}
              </button>
              <span className={`tag tag-${project!.status}`}>{PROJECT_STATUS_LABEL[project!.status]}</span>
              {valid && value === 0 && before > 0 ? <span className="tag tag-removed">Tas bort</span> : null}
            </div>
            <span className="pct-input">
              <input
                type="number"
                min={0}
                max={100}
                step={10}
                value={raw}
                aria-label={`Allokering på ${project!.name} i procent`}
                aria-invalid={!valid}
                onChange={(e) => setDraft((d) => ({ ...d, [id]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && allValid && changes.length > 0) void save();
                }}
              />
              %
              <button
                type="button"
                className="icon small"
                aria-label={`Ta bort allokeringen på ${project!.name}`}
                title="Ta bort allokeringen"
                onClick={() =>
                  before === 0
                    ? setDraft(({ [id]: _, ...rest }) => rest)
                    : setDraft((d) => ({ ...d, [id]: '0' }))
                }
              >
                ×
              </button>
            </span>
          </li>
        ))}
      </ul>

      <div className="add-alloc">
        <label htmlFor="new-project">Lägg till allokering</label>
        <div className="add-row">
          <select id="new-project" value={newProject} onChange={(e) => setNewProject(e.target.value)}>
            <option value="">
              {available.length === 0 ? 'Inga fler projekt pågår denna vecka' : 'Välj projekt…'}
            </option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({PROJECT_STATUS_LABEL[p.status].toLowerCase()})
              </option>
            ))}
          </select>
          <span className="pct-input">
            <input
              type="number"
              min={1}
              max={100}
              step={10}
              value={newPct}
              aria-label="Procent för ny allokering"
              aria-invalid={!newPctParsed.valid}
              onChange={(e) => setNewPct(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addRow();
              }}
            />
            %
          </span>
          <button type="button" onClick={addRow} disabled={!newProject || !newPctParsed.valid || newPctParsed.value === 0}>
            Lägg till
          </button>
        </div>
        <p className="hint">Listan visar projekt vars period omfattar veckan.</p>
      </div>

      {!allValid ? <p className="error">Ange heltal mellan 0 och 100.</p> : null}
      {error ? <p className="error">{error}</p> : null}

      <div className="actions">
        <button type="button" className="primary" disabled={!allValid || changes.length === 0 || saving} onClick={save}>
          {saving ? 'Sparar…' : changes.length > 0 ? `Spara ${changes.length} ändring${changes.length > 1 ? 'ar' : ''}` : 'Inga ändringar'}
        </button>
        <button type="button" disabled={changes.length === 0 && Object.keys(draft).length === current.size} onClick={resetDraft}>
          Ångra
        </button>
      </div>
    </aside>
  );
}
