CREATE TABLE comments (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Deleting a ticket deletes its comments.
  ticket_id   integer NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  author_id   integer NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  body        text NOT NULL CHECK (length(trim(body)) > 0),
  -- Internal notes are visible to agents and admins only, never to customers.
  is_internal boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- A ticket's comments are always loaded in time order.
CREATE INDEX comments_ticket_id_created_at_idx ON comments (ticket_id, created_at);
