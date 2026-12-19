import { useEffect, useState } from 'react';
import { cycleVia, dependencyConflicts, dependencyError } from '../domain/dependencies.ts';
import { DESCRIPTION_MAX, NAME_MAX, type ProjectErrors, projectStats, validateProject } from '../domain/projects.ts';
import type { Allocation, Project, ProjectInput } from '../domain/types.ts';
import { ApiError } from './api.ts';
import { formatDate } from './status.ts';

interface Props {
  /** undefined = nytt projekt. */
  project?: Project;
  /** Alla projekt, för att välja beroenden. */
  projects: Project[];
  allocations: Allocation[];
  onSave: (input: ProjectInput) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
  /** Visar projektets allokeringar (projektvyn). Bara vid redigering. */
  onShowAllocations?: () => void;
}

const empty: ProjectInput = { name: '', status: 'confirmed', start_date: '', end_date: '', description: '', depends_on: [] };

/** Sidopanel för att skapa, redigera och ta bort ett projekt. */
export function ProjectForm({ project, projects, allocations, onSave, onDelete, onClose, onShowAllocations }: Props) {
  const [form, setForm] = useState<ProjectInput>(empty);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<ProjectErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(project ? { ...project, description: project.description ?? '', depends_on: project.depends_on ?? [] } : empty);
    setSubmitted(false);
    setServerErrors({});
    setMessage(null);
  }, [project]);

  const projectId = project?.id ?? null;
  const dependsOn = form.depends_on ?? [];
  const depError = dependencyError(projectId, dependsOn, projects);
  const clientErrors: ProjectErrors = { ...validateProject(form), ...(depError ? { depends_on: depError } : {}) };
  const errors: ProjectErrors = submitted ? { ...serverErrors, ...clientErrors } : serverErrors;
  const set = <K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setServerErrors(({ [key]: _, ...rest }) => rest);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setMessage(null);
    if (Object.keys(clientErrors).length > 0) return;
    setBusy(true);
    try {
      await onSave(form);
    } catch (err) {
      setMessage((err as Error).message);
      if (err instanceof ApiError && err.fields) setServerErrors(err.fields);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!project) return;
    const { allocationCount } = projectStats(project.id, allocations);
    const extra = allocationCount > 0 ? ` ${allocationCount} allokering${allocationCount > 1 ? 'ar' : ''} tas också bort.` : '';
    if (!window.confirm(`Ta bort projektet ${project.name}?${extra} Det går inte att ångra.`)) return;
    setBusy(true);
    try {
      await onDelete();
    } catch (err) {
      setMessage((err as Error).message);
      setBusy(false);
    }
  }

  const byId = new Map(projects.map((p) => [p.id, p]));
  const nameOf = (id: number) => byId.get(id)?.name ?? `Projekt ${id}`;
  const conflicts = new Set(
    form.start_date ? dependencyConflicts({ id: projectId ?? 0, name: form.name, start_date: form.start_date, end_date: form.end_date, depends_on: dependsOn }, projects).map((p) => p.id) : [],
  );
  const candidates = projects
    .filter((p) => p.id !== projectId && !dependsOn.includes(p.id))
    .map((p) => ({ project: p, cycle: cycleVia(projectId, p.id, projects) }))
    .sort((a, b) => a.project.name.localeCompare(b.project.name, 'sv'));
  const setDeps = (ids: number[]) => set('depends_on', ids);

  const field = (key: keyof ProjectInput) => ({
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `err-${key}` : undefined,
  });
  const err = (key: keyof ProjectInput) =>
    errors[key] ? <span id={`err-${key}`} className="field-error">{errors[key]}</span> : null;

  return (
    <aside className="side-panel" aria-label={project ? 'Redigera projekt' : 'Nytt projekt'}>
      <header>
        <h2>{project ? 'Redigera projekt' : 'Nytt projekt'}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label="Stäng">×</button>
      </header>
      {project && onShowAllocations ? (
        <button type="button" className="link show-alloc" onClick={onShowAllocations}>
          Visa allokeringar ({projectStats(project.id, allocations).consultantCount} konsulter) ›
        </button>
      ) : null}

      <form className="project-form" onSubmit={submit} noValidate>
        <label>
          <span>Namn <span className="req">*</span></span>
          <input value={form.name} maxLength={NAME_MAX} onChange={(e) => set('name', e.target.value)} {...field('name')} autoFocus />
          {err('name')}
        </label>

        <div className="two-col">
          <label>
            <span>Startdatum <span className="req">*</span></span>
            <input type="date" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} {...field('start_date')} />
            {err('start_date')}
          </label>
          <label>
            <span>Slutdatum <span className="req">*</span></span>
            <input
              type="date"
              value={form.end_date}
              min={form.start_date || undefined}
              onChange={(e) => set('end_date', e.target.value)}
              {...field('end_date')}
            />
            {err('end_date')}
          </label>
        </div>

        <fieldset className="radio-group">
          <legend>Bekräftelse</legend>
          <label className="radio">
            <input type="radio" name="status" checked={form.status === 'confirmed'} onChange={() => set('status', 'confirmed')} />
            Bekräftat
            <span className="hint">Räknas som fast beläggning. Överbeläggning blir rött.</span>
          </label>
          <label className="radio">
            <input type="radio" name="status" checked={form.status === 'planned'} onChange={() => set('status', 'planned')} />
            Preliminärt
            <span className="hint">Inte bestämt än. Överbeläggning visas som Risk.</span>
          </label>
          {err('status')}
        </fieldset>

        <fieldset className="deps">
          <legend>Beroenden</legend>
          <p className="hint">Projekt som måste vara klara innan detta projekt startar.</p>
          {dependsOn.length > 0 ? (
            <ul className="dep-list">
              {dependsOn.map((id) => {
                const dep = byId.get(id);
                return (
                  <li key={id} className={conflicts.has(id) ? 'conflict' : undefined}>
                    <span className="dep-name">
                      {nameOf(id)}
                      {dep ? <span className="hint"> slutar {formatDate(dep.end_date)}</span> : null}
                      {conflicts.has(id) ? (
                        <span className="dep-warn">⚠ Startdatumet ligger före att {nameOf(id)} är klart</span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      className="icon"
                      onClick={() => setDeps(dependsOn.filter((d) => d !== id))}
                      aria-label={`Ta bort beroendet på ${nameOf(id)}`}
                      title="Ta bort beroendet"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {candidates.length > 0 ? (
            <select
              value=""
              aria-label="Lägg till beroende"
              onChange={(e) => e.target.value && setDeps([...dependsOn, Number(e.target.value)])}
              {...field('depends_on')}
            >
              <option value="">+ Lägg till beroende…</option>
              {candidates.map(({ project: p, cycle }) => (
                <option key={p.id} value={p.id} disabled={cycle != null}>
                  {p.name}
                  {cycle ? ` (cirkulärt: ${cycle.map(nameOf).join(' → ')})` : ` (slutar ${formatDate(p.end_date)})`}
                </option>
              ))}
            </select>
          ) : null}
          {depError ? <span id="err-depends_on" className="field-error">{depError}</span> : err('depends_on')}
        </fieldset>

        <label>
          <span>Beskrivning <span className="hint-inline">(valfritt)</span></span>
          <textarea
            rows={4}
            maxLength={DESCRIPTION_MAX}
            value={form.description ?? ''}
            onChange={(e) => set('description', e.target.value)}
            {...field('description')}
          />
          {err('description')}
        </label>

        {message ? <p className="error">{message}</p> : null}

        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Sparar…' : project ? 'Spara ändringar' : 'Skapa projekt'}
          </button>
          <button type="button" onClick={onClose} disabled={busy}>Avbryt</button>
          {project ? (
            <button type="button" className="danger" onClick={remove} disabled={busy}>Ta bort</button>
          ) : null}
        </div>
      </form>
    </aside>
  );
}
