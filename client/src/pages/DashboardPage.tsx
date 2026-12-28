import { Link } from 'react-router';
import { errorMessage, useGetStatsQuery } from '../services/api';
import { PRIORITIES, STATUSES } from '../types';
import { humanize } from '../utils/format';

/** One-series horizontal bar chart: one color, labelled categories, values at the bar ends. */
function BarChart({ title, rows, total, linkKey }: {
  title: string;
  rows: { key: string; value: number }[];
  total: number;
  linkKey: 'status' | 'priority';
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="card">
      <div className="card-title"><h2>{title}</h2></div>
      <ul className="bar-chart" aria-label={title}>
        {rows.map((r) => {
          const share = total ? Math.round((r.value / total) * 100) : 0;
          return (
            <li key={r.key} className="bar-row">
              <Link className="bar-label" to={`/tickets?${linkKey}=${r.key}`}>{humanize(r.key)}</Link>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
                <span className="bar-tooltip" role="tooltip">
                  {humanize(r.key)}: {r.value} ticket{r.value === 1 ? '' : 's'} ({share}%)
                </span>
              </div>
              <span className="bar-value">{r.value}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DashboardPage() {
  const { data, isLoading, error } = useGetStatsQuery(undefined, { refetchOnMountOrArgChange: true });

  if (isLoading) return <div className="spinner">Loading dashboard…</div>;
  if (error || !data) return <div className="alert alert-error">{errorMessage(error)}</div>;

  const s = data.stats;
  const openCount = s.byStatus.open + s.byStatus.in_progress;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>How the support queue looks right now.</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="card stat">
          <div className="stat-label">Total tickets</div>
          <div className="stat-value">{s.total}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Open & in progress</div>
          <div className="stat-value">{openCount}</div>
        </div>
        <div className="card stat">
          <div className="stat-label">Unassigned (open)</div>
          <div className="stat-value">{s.unassignedOpen}</div>
          <div className="stat-note"><Link to="/tickets?assignee=unassigned">View unassigned →</Link></div>
        </div>
        <div className="card stat">
          <div className="stat-label">Avg. resolution time</div>
          <div className="stat-value">{s.avgResolutionHours === null ? '—' : `${s.avgResolutionHours} h`}</div>
          <div className="stat-note">From opened to resolved</div>
        </div>
      </div>

      <div className="chart-grid">
        <BarChart title="Tickets by status" total={s.total} linkKey="status"
          rows={STATUSES.map((k) => ({ key: k, value: s.byStatus[k] }))} />
        <BarChart title="Tickets by priority" total={s.total} linkKey="priority"
          rows={PRIORITIES.map((k) => ({ key: k, value: s.byPriority[k] }))} />
      </div>
    </>
  );
}
