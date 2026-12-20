import type { MatrixRow } from '../domain/capacity.ts';
import type { IsoWeek } from '../domain/types.ts';
import { STATUS_LABEL } from './status.ts';

interface Props {
  rows: MatrixRow[];
  weeks: IsoWeek[];
  currentWeek: IsoWeek;
  selected: { consultantId: number; week: IsoWeek } | null;
  onSelect: (consultantId: number, week: IsoWeek) => void;
  /** Klick på namnet öppnar konsultformuläret. */
  onEditConsultant?: (consultantId: number) => void;
}

export function Matrix({ rows, weeks, currentWeek, selected, onSelect, onEditConsultant }: Props) {
  if (rows.length === 0) return <p className="empty">Inga konsulter matchar filtret.</p>;
  return (
    <div className="matrix-wrap">
      <table className="matrix">
        <thead>
          <tr>
            <th className="name-col">Konsult</th>
            {weeks.map((w) => (
              <th key={w} className={w === currentWeek ? 'current' : undefined} title={w}>
                v{Number(w.slice(5))}
                {w.endsWith('-01') || w === weeks[0] ? <span className="year">{w.slice(0, 4)}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ consultant, cells }) => (
            <tr key={consultant.id}>
              <th className="name-col" scope="row">
                {onEditConsultant ? (
                  <button
                    type="button"
                    className="link-plain name"
                    onClick={() => onEditConsultant(consultant.id)}
                    title="Redigera konsult och tillgänglig tid"
                  >
                    {consultant.name}
                  </button>
                ) : (
                  <div className="name">{consultant.name}</div>
                )}
                <div className="meta">
                  {consultant.role}
                  {consultant.capacity_pct !== 100 ? ` · ${consultant.capacity_pct} %` : ''}
                </div>
              </th>
              {cells.map((cell) => {
                const isSelected = selected?.consultantId === consultant.id && selected.week === cell.week;
                const total = cell.committed + cell.planned;
                return (
                  <td key={cell.week}>
                    <button
                      type="button"
                      className={`cell status-${cell.status}${isSelected ? ' selected' : ''}`}
                      onClick={() => onSelect(consultant.id, cell.week)}
                      title={`${consultant.name}, ${cell.week}: ${STATUS_LABEL[cell.status]}. Bekräftat ${cell.committed} %, preliminärt ${cell.planned} %, ledigt ${cell.free} % av ${cell.capacity} %.`}
                      aria-label={`${consultant.name} vecka ${cell.week}, ${STATUS_LABEL[cell.status]}, ${total} procent`}
                    >
                      <span className="total">{total > 0 ? total : '–'}</span>
                      {cell.planned > 0 ? <span className="planned">varav {cell.planned} prel.</span> : null}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
