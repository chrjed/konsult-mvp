import { useEffect, useState } from 'react';
import {
  CONSULTANT_NAME_MAX,
  type ConsultantErrors,
  consultantStats,
  parseSkills,
  ROLE_MAX,
  validateConsultant,
  weeksOverCapacity,
} from '../domain/consultants.ts';
import { listRoles, listSkills } from '../domain/filter.ts';
import type { Allocation, Consultant, ConsultantInput, Project } from '../domain/types.ts';
import { ApiError } from './api.ts';
import { formatWeek } from './status.ts';

interface Props {
  /** undefined = ny konsult. */
  consultant?: Consultant;
  /** Alla konsulter, för förslag på roller och skills. */
  consultants: Consultant[];
  projects: Project[];
  allocations: Allocation[];
  onSave: (input: ConsultantInput) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

interface FormState {
  name: string;
  role: string;
  /** Kommaseparerad text i formuläret, lista i datan. */
  skills: string;
  /** Text så att fältet kan vara tomt medan man skriver. */
  capacity: string;
}

const empty: FormState = { name: '', role: '', skills: '', capacity: '100' };

const toInput = (f: FormState): ConsultantInput => ({
  name: f.name,
  role: f.role,
  skills: parseSkills(f.skills),
  capacity_pct: f.capacity.trim() === '' ? Number.NaN : Number(f.capacity),
});

const weekSpan = (weeks: string[]) =>
  weeks.length === 1 ? formatWeek(weeks[0]!) : `${formatWeek(weeks[0]!)} – ${formatWeek(weeks[weeks.length - 1]!)}`;

/** Sidopanel för att skapa, redigera och ta bort en konsult. */
export function ConsultantForm({ consultant, consultants, projects, allocations, onSave, onDelete, onClose }: Props) {
  const [form, setForm] = useState<FormState>(empty);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<ConsultantErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(
      consultant
        ? { name: consultant.name, role: consultant.role, skills: consultant.skills.join(', '), capacity: String(consultant.capacity_pct) }
        : empty,
    );
    setSubmitted(false);
    setServerErrors({});
    setMessage(null);
  }, [consultant]);

  const input = toInput(form);
  const clientErrors = validateConsultant(input);
  const errors: ConsultantErrors = submitted ? { ...serverErrors, ...clientErrors } : serverErrors;
  const set = (key: keyof FormState, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    const field = key === 'capacity' ? 'capacity_pct' : key;
    setServerErrors(({ [field]: _, ...rest }) => rest);
  };

  // Varning om den nya kapaciteten ger överbeläggning i veckor där konsulten redan är allokerad.
  const over =
    consultant && !clientErrors.capacity_pct && input.capacity_pct !== consultant.capacity_pct
      ? weeksOverCapacity(consultant, input.capacity_pct, projects, allocations)
      : null;
  const before = over && consultant ? weeksOverCapacity(consultant, consultant.capacity_pct, projects, allocations) : null;
  const newOverbooked = over && before ? over.OVERBOOKED.filter((w) => !before.OVERBOOKED.includes(w)) : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setMessage(null);
    if (Object.keys(clientErrors).length > 0) return;
    setBusy(true);
    try {
      await onSave(input);
    } catch (err) {
      setMessage((err as Error).message);
      if (err instanceof ApiError && err.fields) setServerErrors(err.fields);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!consultant) return;
    const { allocationCount, projectCount } = consultantStats(consultant.id, allocations);
    const extra =
      allocationCount > 0
        ? ` ${allocationCount} allokering${allocationCount > 1 ? 'ar' : ''} i ${projectCount} projekt tas också bort.`
        : '';
    if (!window.confirm(`Ta bort ${consultant.name}?${extra} Det går inte att ångra.`)) return;
    setBusy(true);
    try {
      await onDelete();
    } catch (err) {
      setMessage((err as Error).message);
      setBusy(false);
    }
  }

  const field = (key: keyof ConsultantErrors) => ({
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `err-${key}` : undefined,
  });
  const err = (key: keyof ConsultantErrors) =>
    errors[key] ? <span id={`err-${key}`} className="field-error">{errors[key]}</span> : null;

  const stats = consultant ? consultantStats(consultant.id, allocations) : null;
  const capacity = Number(form.capacity);
  const validCapacity = !clientErrors.capacity_pct;

  return (
    <aside className="side-panel" aria-label={consultant ? 'Redigera konsult' : 'Ny konsult'}>
      <header>
        <h2>{consultant ? 'Redigera konsult' : 'Ny konsult'}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label="Stäng">×</button>
      </header>
      {stats && stats.allocationCount > 0 ? (
        <p className="hint">
          Allokerad i {stats.projectCount} projekt ({stats.allocationCount} veckorader).
        </p>
      ) : null}

      <form className="project-form" onSubmit={submit} noValidate>
        <label>
          <span>Namn <span className="req">*</span></span>
          <input
            value={form.name}
            maxLength={CONSULTANT_NAME_MAX}
            onChange={(e) => set('name', e.target.value)}
            {...field('name')}
            autoFocus
          />
          {err('name')}
        </label>

        <label>
          <span>Roll <span className="req">*</span></span>
          <input
            value={form.role}
            maxLength={ROLE_MAX}
            list="role-options"
            onChange={(e) => set('role', e.target.value)}
            {...field('role')}
          />
          <datalist id="role-options">
            {listRoles(consultants).map((r) => <option key={r} value={r} />)}
          </datalist>
          {err('role')}
        </label>

        <label>
          <span>Tillgänglig tid <span className="req">*</span></span>
          <span className="capacity-row">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={validCapacity ? capacity : 100}
              onChange={(e) => set('capacity', e.target.value)}
              aria-label="Tillgänglig tid, reglage"
            />
            <span className="pct-input">
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                inputMode="numeric"
                value={form.capacity}
                onChange={(e) => set('capacity', e.target.value)}
                {...field('capacity_pct')}
              />
              %
            </span>
          </span>
          <span className="hint">
            Hur stor del av en heltidsvecka konsulten kan beläggas. 100 % = heltid, 80 % = fyra dagar, 0 % = inte tillgänglig.
          </span>
          {err('capacity_pct')}
          {newOverbooked.length > 0 ? (
            <span className="dep-warn">
              ⚠ Med {input.capacity_pct} % blir{' '}
              {newOverbooked.length > 1 ? `${newOverbooked.length} veckor överbelagda` : '1 vecka överbelagd'} (
              {weekSpan(newOverbooked)}). Allokeringarna ligger kvar.
            </span>
          ) : null}
        </label>

        <label>
          <span>Skills <span className="hint-inline">(valfritt, separera med komma)</span></span>
          <input
            value={form.skills}
            placeholder="t.ex. React, TypeScript"
            onChange={(e) => set('skills', e.target.value)}
            {...field('skills')}
          />
          {err('skills')}
        </label>
        {parseSkills(form.skills).length > 0 ? (
          <div className="skills">
            {parseSkills(form.skills).map((s) => <span key={s} className="chip">{s}</span>)}
          </div>
        ) : null}
        <SkillSuggestions
          all={listSkills(consultants)}
          current={parseSkills(form.skills)}
          onAdd={(s) => set('skills', [...parseSkills(form.skills), s].join(', '))}
        />

        {message ? <p className="error">{message}</p> : null}

        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Sparar…' : consultant ? 'Spara ändringar' : 'Lägg till konsult'}
          </button>
          <button type="button" onClick={onClose} disabled={busy}>Avbryt</button>
          {consultant ? (
            <button type="button" className="danger" onClick={remove} disabled={busy}>Ta bort</button>
          ) : null}
        </div>
      </form>
    </aside>
  );
}

/** Befintliga skills som snabbval, så att stavningen blir densamma som hos andra konsulter. */
function SkillSuggestions({ all, current, onAdd }: { all: string[]; current: string[]; onAdd: (skill: string) => void }) {
  const lower = new Set(current.map((s) => s.toLocaleLowerCase('sv')));
  const rest = all.filter((s) => !lower.has(s.toLocaleLowerCase('sv')));
  if (rest.length === 0) return null;
  return (
    <div className="skill-suggestions">
      <span className="hint">Lägg till:</span>
      {rest.map((s) => (
        <button key={s} type="button" className="chip chip-add" onClick={() => onAdd(s)}>+ {s}</button>
      ))}
    </div>
  );
}
