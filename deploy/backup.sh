#!/usr/bin/env bash
# Nightly DB + attachments backup to Cloudflare R2 via restic.
# Requires in /etc/greyline-crm-v2/env: DATABASE_URL, RESTIC_REPOSITORY (s3:https://<account>.r2.cloudflarestorage.com/greyline-crm-backups/v2,
# tagged --tag crm-v2), RESTIC_PASSWORD, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
set -euo pipefail
set -a; source /etc/greyline-crm-v2/env; set +a
pg_dump "$DATABASE_URL" | restic backup --tag crm-v2 --stdin --stdin-filename greyline-crm-v2.sql
if [ -d /var/lib/greyline-crm-v2/attachments ]; then
  restic backup --tag crm-v2 /var/lib/greyline-crm-v2/attachments
fi
restic forget --tag crm-v2 --keep-daily 14 --keep-weekly 8 --prune
