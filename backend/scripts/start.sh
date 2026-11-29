#!/bin/sh
# Container entrypoint: apply migrations, optionally load demo data, then
# serve the API. Render's free plan has no pre-deploy step or shell, so both
# run here; each is idempotent.
set -e

alembic upgrade head

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  # Skips itself when the demo data already exists.
  python -m app.seed --force
fi

# Trust X-Forwarded-* from the platform's proxy so request.url is https.
exec uvicorn app.main:app \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --proxy-headers \
  --forwarded-allow-ips '*'
