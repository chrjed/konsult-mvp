import { consultantStats } from '../domain/consultants.ts';
import type { Allocation, Consultant } from '../domain/types.ts';

interface Props {
  consultants: Consultant[];
  allocations: Allocation[];
  onEdit: (consultantId: number) => void;
}

/** Lista över alla konsulter med roll, skills och tillgänglig tid. */
export function Consultants({ consultants, allocations, onEdit }: Props) {
  if (consultants.length === 0) {
    return <p className="empty">Inga konsulter ännu. Lägg till den första med "Ny konsult".</p>;
  }
  return (
    <table className="bench-table project-table">
      <thead>
        <tr>
          <th>Konsult</th>
          <th>Roll</th>
          <th>Skills</th>
          <th className="num">Tillgänglig tid</th>
          <th className="num">Projekt</th>
          <th aria-label="Åtgärder" />
        </tr>
      </thead>
      <tbody>
        {consultants.map((c) => (
          <tr key={c.id} className={`clickable${c.capacity_pct === 0 ? ' dim' : ''}`} onClick={() => onEdit(c.id)}>
            <th scope="row">
              <button type="button" className="link-plain name" onClick={() => onEdit(c.id)}>{c.name}</button>
            </th>
            <td>{c.role}</td>
            <td>{c.skills.map((s) => <span key={s} className="chip">{s}</span>)}</td>
            <td className="num">
              <span className="capacity-bar" aria-hidden="true"><i style={{ width: `${c.capacity_pct}%` }} /></span>
              {c.capacity_pct} %
            </td>
            <td className="num">{consultantStats(c.id, allocations).projectCount}</td>
            <td className="num">
              <button
                type="button"
                className="link"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(c.id);
                }}
              >
                Redigera
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
