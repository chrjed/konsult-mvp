import { useCallback, useEffect, useMemo, useState } from 'react';
import { benchList, buildMatrix } from '../domain/capacity.ts';
import { defaultStartWeek, filterConsultants, listRoles, listSkills } from '../domain/filter.ts';
import type { IsoWeek } from '../domain/types.ts';
import { addWeeks, weekOfDate, weekRange } from '../domain/week.ts';
import { type AllData, fetchData, resetData, setAllocation } from './api.ts';
import { Bench } from './Bench.tsx';
import { Matrix } from './Matrix.tsx';
import { SidePanel } from './SidePanel.tsx';
import { STATUS_HELP, STATUS_LABEL, STATUS_ORDER } from './status.ts';

const MATRIX_WEEKS = 12;
const BENCH_WEEKS = 4;

type Tab = 'matrix' | 'bench';

export function App() {
  const currentWeek = useMemo(() => weekOfDate(new Date()), []);
  const [data, setData] = useState<AllData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('matrix');
  const [role, setRole] = useState('');
  const [skill, setSkill] = useState('');
  const [startWeek, setStartWeek] = useState<IsoWeek | null>(null);
  const [selected, setSelected] = useState<{ consultantId: number; week: IsoWeek } | null>(null);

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
    async (changes: { assignment_id: number; allocation_pct: number }[]) => {
      if (!selected) return;
      let latest: AllData | null = null;
      for (const ch of changes) {
        latest = await setAllocation({ consultant_id: selected.consultantId, week: selected.week, ...ch });
      }
      if (latest) setData(latest);
    },
    [selected],
  );

  async function reset() {
    if (!window.confirm('Återställ all data till demodatan? Dina ändringar försvinner.')) return;
    setData(await resetData());
  }

  if (loadError) return <div className="app"><p className="error">Kunde inte ladda data: {loadError}. Körs servern?</p></div>;
  if (!data || !startWeek) return <div className="app"><p className="empty">Laddar…</p></div>;

  return (
    <div className={`app${selected ? ' with-panel' : ''}`}>
      <header className="topbar">
        <h1>Konsultbeläggning</h1>
        <nav className="tabs" aria-label="Vy">
          <button type="button" className={tab === 'matrix' ? 'active' : undefined} onClick={() => setTab('matrix')}>
            Beläggning
          </button>
          <button type="button" className={tab === 'bench' ? 'active' : undefined} onClick={() => setTab('bench')}>
            Bänk
          </button>
        </nav>
        <button type="button" className="link" onClick={reset}>Återställ demodata</button>
      </header>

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
            />
            <p className="hint">Siffran är total beläggning i procent. Klicka på en cell för att justera.</p>
          </>
        ) : (
          <Bench entries={bench} weeks={benchWeeks} onSelect={(consultantId, week) => setSelected({ consultantId, week })} />
        )}
      </main>

      {selected && selectedConsultant ? (
        <SidePanel
          consultant={selectedConsultant}
          week={selected.week}
          assignments={data.assignments}
          allocations={data.allocations}
          onSave={save}
          onClose={() => setSelected(null)}
          onStep={(d) => setSelected({ ...selected, week: addWeeks(selected.week, d) })}
        />
      ) : null}
    </div>
  );
}
