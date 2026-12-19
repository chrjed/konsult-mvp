import { useEffect, useMemo, useState } from 'react';
import { cellStatus } from '../domain/capacity.ts';
import type { Allocation, Assignment, Consultant, IsoWeek } from '../domain/types.ts';
import { STATUS_HELP, STATUS_LABEL } from './status.ts';

interface Props {
  consultant: Consultant;
  week: IsoWeek;
  assignments: Assignment[];
  allocations: Allocation[];
  onSave: (changes: { assignment_id: number; allocation_pct: number }[]) => Promise<void>;
  onClose: () => void;
  onStep: (delta: number) => void;
}

export function SidePanel({ consultant, week, assignments, allocations, onSave, onClose, onStep }: Props) {
  const current = useMemo(() => {
    const map = new Map<number, number>();
    for (const a of allocations) {
      if (a.consultant_id === consultant.id && a.week === week) map.set(a.assignment_id, a.allocation_pct);
    }
    return map;
  }, [allocations, consultant.id, week]);

  const [draft, setDraft] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nytt utkast när användaren väljer en annan cell eller datan laddas om.
  useEffect(() => {
    setDraft(Object.fromEntries(assignments.map((a) => [a.id, String(current.get(a.id) ?? 0)])));
    setError(null);
  }, [assignments, current]);

  const parsed = assignments.map((a) => {
    const raw = draft[a.id] ?? '0';
    const value = raw.trim() === '' ? 0 : Number(raw);
    const valid = Number.isInteger(value) && value >= 0 && value <= 100;
    return { assignment: a, value, valid, changed: valid && value !== (current.get(a.id) ?? 0) };
  });
  const allValid = parsed.every((p) => p.valid);
  const committed = parsed.filter((p) => p.assignment.status === 'confirmed').reduce((s, p) => s + (p.valid ? p.value : 0), 0);
  const planned = parsed.filter((p) => p.assignment.status === 'planned').reduce((s, p) => s + (p.valid ? p.value : 0), 0);
  const status = cellStatus(consultant.capacity_pct, committed, planned);
  const free = Math.max(0, consultant.capacity_pct - committed - planned);
  const changes = parsed.filter((p) => p.changed);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await onSave(changes.map((p) => ({ assignment_id: p.assignment.id, allocation_pct: p.value })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Bekräftade uppdrag först, sedan de med allokering, sedan namn.
  const sorted = [...parsed].sort(
    (a, b) =>
      Number(b.assignment.status === 'confirmed') - Number(a.assignment.status === 'confirmed') ||
      Number((current.get(b.assignment.id) ?? 0) > 0) - Number((current.get(a.assignment.id) ?? 0) > 0) ||
      a.assignment.name.localeCompare(b.assignment.name, 'sv'),
  );

  return (
    <aside className="side-panel" aria-label="Justera allokering">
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
          <div><dt>Planerat</dt><dd>{planned} %</dd></div>
          <div><dt>Ledigt</dt><dd>{free} %</dd></div>
        </dl>
      </div>

      <h3>Allokeringar</h3>
      <ul className="alloc-list">
        {sorted.map(({ assignment, valid, changed }) => (
          <li key={assignment.id} className={changed ? 'changed' : undefined}>
            <label htmlFor={`alloc-${assignment.id}`}>
              <span className="a-name">{assignment.name}</span>
              <span className={`tag tag-${assignment.status}`}>
                {assignment.status === 'confirmed' ? 'Bekräftat' : 'Planerat'}
              </span>
            </label>
            <span className="pct-input">
              <input
                id={`alloc-${assignment.id}`}
                type="number"
                min={0}
                max={100}
                step={10}
                value={draft[assignment.id] ?? '0'}
                aria-invalid={!valid}
                onChange={(e) => setDraft((d) => ({ ...d, [assignment.id]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && allValid && changes.length > 0) void save();
                }}
              />
              %
            </span>
          </li>
        ))}
      </ul>
      {!allValid ? <p className="error">Ange heltal mellan 0 och 100.</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <p className="hint">0 % tar bort allokeringen.</p>

      <div className="actions">
        <button type="button" className="primary" disabled={!allValid || changes.length === 0 || saving} onClick={save}>
          {saving ? 'Sparar…' : changes.length > 0 ? `Spara ${changes.length} ändring${changes.length > 1 ? 'ar' : ''}` : 'Inga ändringar'}
        </button>
        <button
          type="button"
          disabled={changes.length === 0 || saving}
          onClick={() => setDraft(Object.fromEntries(assignments.map((a) => [a.id, String(current.get(a.id) ?? 0)])))}
        >
          Ångra
        </button>
      </div>
    </aside>
  );
}
