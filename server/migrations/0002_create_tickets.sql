CREATE TABLE tickets (
  id                    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title                 text NOT NULL CHECK (length(trim(title)) > 0),
  description           text NOT NULL,
  status                text NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority              text NOT NULL DEFAULT 'medium'
                        CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  -- What the AI (or rule-based fallback) suggested when the ticket was created.
  ai_suggested_priority text
                        CHECK (ai_suggested_priority IN ('low', 'medium', 'high', 'urgent')),
  -- A customer with tickets cannot be deleted (keeps history intact).
  customer_id           integer NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  -- If the assigned agent is deleted, the ticket simply becomes unassigned.
  assignee_id           integer REFERENCES users (id) ON DELETE SET NULL,
  -- Set by the app when status becomes 'resolved'; used for average resolution time.
  resolved_at           timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

-- Indexes for the queries we know we will run: "my tickets", "assigned to me",
-- filters by status/priority, and newest-first lists.
CREATE INDEX tickets_customer_id_idx ON tickets (customer_id);
CREATE INDEX tickets_assignee_id_idx ON tickets (assignee_id);
CREATE INDEX tickets_status_idx      ON tickets (status);
CREATE INDEX tickets_priority_idx    ON tickets (priority);
CREATE INDEX tickets_created_at_idx  ON tickets (created_at DESC);

CREATE TRIGGER tickets_set_updated_at
  BEFORE UPDATE ON tickets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
