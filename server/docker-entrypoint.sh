#!/bin/sh
# Container start-up: apply pending migrations, optionally seed demo data, start the API.
set -e

node dist/scripts/db-migrate.js

if [ "$SEED_DEMO_DATA" = "true" ]; then
  node dist/scripts/db-seed.js
fi

# exec replaces the shell, so the API receives SIGTERM directly and shuts down gracefully.
exec node dist/server.js
