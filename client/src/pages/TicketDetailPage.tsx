import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCurrentUser } from '../app/hooks';
import { PriorityBadge, RoleBadge, SourceBadge, StatusBadge } from '../components/Badges';
import {
  errorMessage,
  useAddCommentMutation,
  useDeleteTicketMutation,
  useGetCommentsQuery,
  useGetTicketQuery,
  useGetUsersQuery,
  useSuggestReplyMutation,
  useSummarizeTicketMutation,
  useUpdateTicketMutation,
} from '../services/api';
import { isStaff, PRIORITIES, STATUSES, type Priority, type Ticket, type TicketStatus, type User } from '../types';
import { formatDateTime, humanize, timeAgo } from '../utils/format';

export function TicketDetailPage() {
  const id = Number(useParams().id);
  const user = useCurrentUser()!;
  const staff = isStaff(user);

  const { data, isLoading, error } = useGetTicketQuery(id);
  const comments = useGetCommentsQuery(id);

  if (isLoading) return <div className="spinner">Loading ticket…</div>;
  if (error || !data) {
    return (
      <div className="card">
        <div className="alert alert-error">{errorMessage(error)}</div>
        <Link to="/tickets">← Back to tickets</Link>
      </div>
    );
  }

  const ticket = data.ticket;

  return (
    <>
      <div className="page-header">
        <div>
          <Link to="/tickets" className="hint">← All tickets</Link>
          <h1 style={{ marginTop: 6 }}>#{ticket.id} {ticket.title}</h1>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <section className="card">
            <dl className="meta">
              <dt>Customer</dt><dd>{ticket.customer.name} <span className="muted">({ticket.customer.email})</span></dd>
              <dt>Assignee</dt><dd>{ticket.assignee?.name ?? <span className="muted">Unassigned</span>}</dd>
              <dt>Opened</dt><dd>{formatDateTime(ticket.createdAt)}</dd>
              {ticket.resolvedAt && (<><dt>Resolved</dt><dd>{formatDateTime(ticket.resolvedAt)}</dd></>)}
            </dl>
            <p className="description">{ticket.description}</p>
          </section>

          <section className="card">
            <div className="card-title"><h2>Conversation</h2></div>
            {comments.isLoading ? (
              <div className="spinner">Loading comments…</div>
            ) : comments.data?.comments.length === 0 ? (
              <p className="muted" style={{ marginTop: 0 }}>No replies yet.</p>
            ) : (
              <div className="thread">
                {comments.data?.comments.map((c) => (
                  <article key={c.id}
                    className={`comment ${c.isInternal ? 'internal' : c.author.role !== 'customer' ? 'staff' : ''}`}>
                    <div className="comment-head">
                      <span className="who">{c.author.name}</span>
                      <RoleBadge role={c.author.role} />
                      {c.isInternal && <span className="badge badge-plain" style={{ background: '#fde9a8', color: '#6b4e00' }}>Internal note</span>}
                      <span className="muted" title={formatDateTime(c.createdAt)}>{timeAgo(c.createdAt)}</span>
                    </div>
                    <p className="comment-body">{c.body}</p>
                  </article>
                ))}
              </div>
            )}
            <CommentComposer ticket={ticket} staff={staff} />
          </section>
        </div>

        {staff && <StaffPanel ticket={ticket} user={user} />}
      </div>
    </>
  );
}

function CommentComposer({ ticket, staff }: { ticket: Ticket; staff: boolean }) {
  const [addComment, { isLoading, error }] = useAddCommentMutation();
  const [suggestReply, replyState] = useSuggestReplyMutation();
  const [body, setBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    try {
      await addComment({ ticketId: ticket.id, body, isInternal }).unwrap();
      setBody('');
      setIsInternal(false);
    } catch {
      // shown via `error`
    }
  }

  async function handleSuggest() {
    try {
      const { suggestion } = await suggestReply(ticket.id).unwrap();
      setBody(suggestion.reply); // the agent reviews and edits before sending
      setIsInternal(false);
    } catch {
      // shown via replyState.error
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <div className="alert alert-error">{errorMessage(error)}</div>}
      {replyState.error && <div className="alert alert-error">{errorMessage(replyState.error)}</div>}
      <label className="label" htmlFor="reply">{isInternal ? 'Internal note' : 'Reply'}</label>
      <textarea id="reply" style={{ marginTop: 6 }} value={body} onChange={(e) => setBody(e.target.value)}
        placeholder={isInternal ? 'Only agents and admins will see this note…' : 'Write a reply…'} />
      <div className="composer-actions">
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
          {staff && (
            <label className="checkbox">
              <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
              Internal note (hidden from customer)
            </label>
          )}
          {staff && replyState.data && <SourceBadge source={replyState.data.suggestion.source} />}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {staff && (
            <button type="button" className="btn btn-secondary" onClick={handleSuggest} disabled={replyState.isLoading}>
              {replyState.isLoading ? 'Drafting…' : '✨ Suggest reply'}
            </button>
          )}
          <button className="btn" disabled={isLoading || !body.trim()}>
            {isLoading ? 'Sending…' : isInternal ? 'Add note' : 'Send reply'}
          </button>
        </div>
      </div>
    </form>
  );
}

function StaffPanel({ ticket, user }: { ticket: Ticket; user: User }) {
  const navigate = useNavigate();
  const [updateTicket, update] = useUpdateTicketMutation();
  const [deleteTicket, deletion] = useDeleteTicketMutation();
  const [summarize, summary] = useSummarizeTicketMutation();
  // Admins can assign to anyone on the team, so they need the staff list.
  const { data: usersData } = useGetUsersQuery(undefined, { skip: user.role !== 'admin' });
  const staffUsers = usersData?.users.filter((u) => u.role !== 'customer') ?? [];

  const change = (changes: Parameters<typeof updateTicket>[0]['changes']) =>
    updateTicket({ id: ticket.id, changes });

  async function handleDelete() {
    if (!confirm(`Delete ticket #${ticket.id} and all its comments? This cannot be undone.`)) return;
    try {
      await deleteTicket(ticket.id).unwrap();
      navigate('/tickets');
    } catch {
      // shown via deletion.error
    }
  }

  const assignedToMe = ticket.assignee?.id === user.id;

  return (
    <aside className="side-actions">
      <section className="card">
        <div className="card-title"><h2>Manage</h2></div>
        {update.error && <div className="alert alert-error">{errorMessage(update.error)}</div>}
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" value={ticket.status} disabled={update.isLoading}
            onChange={(e) => change({ status: e.target.value as TicketStatus })}>
            {STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="priority">Priority</label>
          <select id="priority" value={ticket.priority} disabled={update.isLoading}
            onChange={(e) => change({ priority: e.target.value as Priority })}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
          </select>
          {ticket.aiSuggestedPriority && (
            <span className="hint">Suggested at creation: {humanize(ticket.aiSuggestedPriority)}</span>
          )}
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="assignee">Assignee</label>
          {user.role === 'admin' ? (
            <select id="assignee" value={ticket.assignee?.id ?? ''} disabled={update.isLoading}
              onChange={(e) => change({ assigneeId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Unassigned</option>
              {staffUsers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
            </select>
          ) : assignedToMe ? (
            <button className="btn btn-secondary" disabled={update.isLoading} onClick={() => change({ assigneeId: null })}>
              Unassign me
            </button>
          ) : (
            <button className="btn btn-secondary" disabled={update.isLoading} onClick={() => change({ assigneeId: user.id })}>
              Assign to me{ticket.assignee ? ` (from ${ticket.assignee.name})` : ''}
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <h2>AI summary</h2>
          {summary.data && <SourceBadge source={summary.data.summary.source} />}
        </div>
        {summary.error && <div className="alert alert-error">{errorMessage(summary.error)}</div>}
        {summary.data ? (
          <div className="ai-box">
            {summary.data.summary.summary}
            <ul>{summary.data.summary.keyPoints.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        ) : (
          <p className="hint" style={{ marginTop: 0 }}>Get a quick overview of the ticket and its conversation.</p>
        )}
        <button className="btn btn-secondary btn-block" style={{ marginTop: 12 }}
          disabled={summary.isLoading} onClick={() => summarize(ticket.id)}>
          {summary.isLoading ? 'Summarising…' : summary.data ? '↻ Refresh summary' : '✨ Summarise ticket'}
        </button>
      </section>

      {user.role === 'admin' && (
        <section className="card">
          {deletion.error && <div className="alert alert-error">{errorMessage(deletion.error)}</div>}
          <button className="btn btn-danger btn-block" onClick={handleDelete} disabled={deletion.isLoading}>
            Delete ticket
          </button>
        </section>
      )}
    </aside>
  );
}
