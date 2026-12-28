import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { PriorityBadge, SourceBadge } from '../components/Badges';
import { errorMessage, useCreateTicketMutation, useSuggestPriorityMutation } from '../services/api';
import { PRIORITIES, type Priority } from '../types';
import { humanize } from '../utils/format';

export function NewTicketPage() {
  const navigate = useNavigate();
  const [createTicket, { isLoading, error }] = useCreateTicketMutation();
  const [suggestPriority, suggestion] = useSuggestPriorityMutation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority | ''>(''); // '' = let AI decide

  const canSuggest = title.trim().length >= 3 && description.trim().length >= 5;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      const result = await createTicket({
        title,
        description,
        ...(priority && { priority }),
      }).unwrap();
      navigate(`/tickets/${result.ticket.id}`);
    } catch {
      // shown via `error`
    }
  }

  const suggested = suggestion.data?.suggestion;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Open a new ticket</h1>
          <p>Describe the problem and our team will get back to you.</p>
        </div>
      </div>

      <form className="card" onSubmit={handleSubmit} style={{ maxWidth: 760 }}>
        {error && <div className="alert alert-error">{errorMessage(error)}</div>}

        <div className="field">
          <label htmlFor="title">Title</label>
          <input id="title" required minLength={3} maxLength={200} placeholder="e.g. Cannot download my invoice"
            value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea id="description" required minLength={5} maxLength={5000} rows={7}
            placeholder="What happened? What did you expect? What have you already tried?"
            value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="priority">Priority</label>
          <div className="form-row">
            <select id="priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority | '')}>
              <option value="">Let AI suggest it</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
            </select>
            <button type="button" className="btn btn-secondary" disabled={!canSuggest || suggestion.isLoading}
              onClick={() => suggestPriority({ title, description })}>
              {suggestion.isLoading ? 'Thinking…' : '✨ Suggest priority'}
            </button>
          </div>
          {suggested && (
            <div className="ai-box" style={{ marginTop: 8 }}>
              Suggested: <PriorityBadge priority={suggested.priority} /> <SourceBadge source={suggested.source} />
              <div className="hint" style={{ marginTop: 4 }}>{suggested.reason}</div>
              {priority !== suggested.priority && (
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6, paddingLeft: 0 }}
                  onClick={() => setPriority(suggested.priority)}>
                  Use this priority
                </button>
              )}
            </div>
          )}
          {suggestion.error && <span className="hint">{errorMessage(suggestion.error)}</span>}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" disabled={isLoading}>{isLoading ? 'Submitting…' : 'Submit ticket'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
        </div>
      </form>
    </>
  );
}
