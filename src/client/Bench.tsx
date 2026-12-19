import type { BenchEntry } from '../domain/capacity.ts';
import type { IsoWeek } from '../domain/types.ts';
import { STATUS_LABEL } from './status.ts';

interface Props {
  entries: BenchEntry[];
  weeks: IsoWeek[];
  onSelect: (consultantId: number, week: IsoWeek) => void;
}

export function Bench({ entries, weeks, onSelect }: Props) {
  if (entries.length === 0) return <p className="empty">Inga konsulter matchar filtret.</p>;
  const max = weeks.length * 100;
  return (
    <div className="bench">
      <p className="bench-intro">
        Mest fri kapacitet vecka {Number(weeks[0]!.slice(5))}–{Number(weeks[weeks.length - 1]!.slice(5))}. Ledig tid summeras
        över {weeks.length} veckor (max {max}). Klicka på en vecka för att justera.
      </p>
      <table className="bench-table">
        <thead>
          <tr>
            <th>Konsult</th>
            <th>Skills</th>
            <th className="num">Ledigt totalt</th>
            {weeks.map((w) => (
              <th key={w} className="num">v{Number(w.slice(5))}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map(({ consultant, freeTotal, cells }) => (
            <tr key={consultant.id} className={freeTotal === 0 ? 'dim' : undefined}>
              <th scope="row">
                <div className="name">{consultant.name}</div>
                <div className="meta">{consultant.role}{consultant.capacity_pct !== 100 ? ` · ${consultant.capacity_pct} %` : ''}</div>
              </th>
              <td>
                {consultant.skills.map((s) => (
                  <span key={s} className="chip">{s}</span>
                ))}
              </td>
              <td className="num">
                <div className="bar" aria-hidden="true">
                  <span style={{ width: `${(freeTotal / max) * 100}%` }} />
                </div>
                <strong>{freeTotal}</strong>
              </td>
              {cells.map((c) => (
                <td key={c.week} className="num">
                  <button
                    type="button"
                    className={`free-cell status-${c.status}`}
                    onClick={() => onSelect(consultant.id, c.week)}
                    title={`${STATUS_LABEL[c.status]}: ledigt ${c.free} % av ${c.capacity} %`}
                  >
                    {c.free}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
