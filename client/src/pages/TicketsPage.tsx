import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useCurrentUser } from '../app/hooks';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { Pagination } from '../components/Pagination';
import { errorMessage, useGetTicketsQuery } from '../services/api';
import { isStaff, PRIORITIES, STATUSES, type TicketQuery } from '../types';
import { humanize, timeAgo } from '../utils/format';

const PAGE_SIZE = 10;

export function TicketsPage() {
  const user = useCurrentUser();
  const staff = isStaff(user);
  const navigate = useNavigate();

  // Filters live in the URL (?status=open&page=2), so a filtered list can be
  // bookmarked or shared, and the back button works.
  const [params, setParams] = useSearchParams();
  const query: TicketQuery = {
    search: params.get('search') ?? undefined,
    status: (params.get('status') as TicketQuery['status']) ?? undefined,
    priority: (params.get('priority') as TicketQuery['priority']) ?? undefined,
    assignee: params.get('assignee') ?? undefined,
    sort: (params.get('sort') as TicketQuery['sort']) ?? 'newest',
    page: Number(params.get('page') ?? 1),
    pageSize: PAGE_SIZE,
  };

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page'); // a new filter starts again at page 1
    setParams(next);
  }

  // Search box: wait 300 ms after typing stops before updating the URL (debounce).
  const [searchText, setSearchText] = useState(query.search ?? '');
  useEffect(() => {
    const timer = setTimeout(() => {
      if ((params.get('search') ?? '') !== searchText.trim()) setFilter('search', searchText.trim());
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const { data, isLoading, isFetching, error } = useGetTicketsQuery(query);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{staff ? 'All tickets' : 'My tickets'}</h1>
          <p>{staff ? 'Every customer request in one place.' : 'Track the status of your requests.'}</p>
        </div>
        {user?.role === 'customer' && (
          <Link className="btn" to="/tickets/new">+ New ticket</Link>
        )}
      </div>

      <div className="filters">
        <input className="search" type="search" placeholder="Search title or description…"
          aria-label="Search tickets" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
        <select aria-label="Status" value={query.status ?? ''} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </select>
        <select aria-label="Priority" value={query.priority ?? ''} onChange={(e) => setFilter('priority', e.target.value)}>
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
        </select>
        {staff ? (
          <select aria-label="Assignee" value={query.assignee ?? ''} onChange={(e) => setFilter('assignee', e.target.value)}>
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
          </select>
        ) : <span />}
        <select aria-label="Sort" value={query.sort} onChange={(e) => setFilter('sort', e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="updated">Recently updated</option>
          <option value="priority">Priority</option>
        </select>
      </div>

      <div className="card" style={{ padding: 0, opacity: isFetching && !isLoading ? 0.6 : 1 }}>
        {isLoading ? (
          <div className="spinner">Loading tickets…</div>
        ) : error ? (
          <div className="alert alert-error" style={{ margin: 16 }}>{errorMessage(error)}</div>
        ) : !data || data.data.length === 0 ? (
          <div className="empty">
            No tickets found.{' '}
            {user?.role === 'customer' && !params.toString() && <Link to="/tickets/new">Open your first ticket</Link>}
          </div>
        ) : (
          <table className="ticket-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Status</th>
                <th>Priority</th>
                {staff && <th className="hide-sm">Assignee</th>}
                <th className="hide-sm">Updated</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((t) => (
                <tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)}>
                  <td className="col-title">
                    <Link className="ticket-title" to={`/tickets/${t.id}`} onClick={(e) => e.stopPropagation()}>
                      #{t.id} {t.title}
                    </Link>
                    <div className="ticket-sub">
                      {staff ? `${t.customer.name} · ` : ''}opened {timeAgo(t.createdAt)}
                    </div>
                  </td>
                  <td><StatusBadge status={t.status} /></td>
                  <td><PriorityBadge priority={t.priority} /></td>
                  {staff && <td className="hide-sm">{t.assignee?.name ?? <span className="muted">Unassigned</span>}</td>}
                  <td className="hide-sm muted">{timeAgo(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data && (
        <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages}
          total={data.pagination.total} onChange={(p) => setFilter('page', String(p))} />
      )}
    </>
  );
}
