#!/usr/bin/env bash
# Restore-drill: prove the nightly backup actually restores. Restores the latest restic
# snapshot into a throwaway scratch DB, runs integrity checks, drops it. Exits non-zero on
# any failure so the systemd unit surfaces it. Never touches the production database.
#
# Conventions reconciled against deploy/backup.sh (read before editing this file):
#   - Secrets (RESTIC_REPOSITORY, RESTIC_PASSWORD, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
#     DATABASE_URL) live in /etc/greyline-crm-v2/env and are sourced the same way backup.sh
#     does it (`set -a; source ...; set +a`), NOT via a separate backup.env / systemd
#     EnvironmentFile= — backup.service doesn't use EnvironmentFile= either.
#   - backup.sh pipes `pg_dump "$DATABASE_URL"` (plain-text SQL, no -Fc) straight into
#     `restic backup --tag crm-v2 --stdin --stdin-filename greyline-crm-v2.sql`. That means
#     (a) the dump is plain SQL, restored with `psql -f`, not `pg_restore`; and (b) backup.sh
#     also runs a SEPARATE `restic backup --tag crm-v2 /var/lib/greyline-crm-v2/attachments`
#     snapshot when that dir exists, so a bare `restic restore latest` can land on the
#     attachments snapshot instead of the DB one. We filter with `--tag crm-v2 --path
#     /greyline-crm-v2.sql` — the tag this v2 backup always sets, and the path restic
#     records for the DB dump because backup.sh passes `--stdin-filename
#     greyline-crm-v2.sql` (NOT the bare `--stdin` default of `/stdin`) — to always pick the
#     latest DB-dump snapshot specifically. v1 shipped with a drill that filtered on
#     `/stdin` while its backup named the dump differently, so every drill run found zero
#     snapshots (fixed in v1 commit c3308cc). Keep this dump name and this filter in sync if
#     either changes.
#   - Local admin psql/pg_restore calls use `sudo -u postgres ...`, matching how the deploy
#     RUNBOOK itself talks to Postgres (`sudo -u postgres psql -c ...`) under the Ubuntu/PGDG
#     default peer-auth setup — there is no superuser DATABASE_URL to connect with directly,
#     and the app's DB role (greyline_crm_v2) is not a superuser and isn't guaranteed
#     CREATEDB. This ASSUMES a sudoers NOPASSWD entry for `sudo -u postgres` exists for the
#     service user — a non-interactive systemd oneshot can't answer a password prompt
#     regardless of which user it runs as. The unit runs as root (see the .service file), so
#     in practice this just needs `sudo -u postgres` to work non-interactively for root.
#   - All Postgres admin calls pass `-p 5433` — this box's native PG16 cluster the v2 DB
#     lives on (5432 belongs to a separate containerised Postgres used by Monitor).
#   - /etc/greyline-crm-v2/env is chmod 600, owned by greyline:greyline (see RUNBOOK-v2 §1),
#     so this script must run as a user that can read it. The companion .service unit runs
#     as root, which reads the env file regardless of its mode bits; see the .service file
#     for detail.
#
# This drill only proves the DATABASE dump restores; it does not restore/verify the
# attachments snapshot (out of scope here — attachments have no equivalent integrity check
# in this script).
set -euo pipefail

SCRATCH_DB="greyline_crm_v2_drill"
WORK="$(mktemp -d)"
# mktemp -d creates WORK as 0700 owned by the running user (root, per the .service unit).
# The load step runs psql as OS user `postgres`, which must traverse WORK to read the dump —
# a 0700 root-owned dir blocks that. Widen to 0755 before restic writes the dump into it.
chmod 755 "$WORK"
trap 'rm -rf "$WORK"; sudo -u postgres psql -p 5433 -c "DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE);" >/dev/null 2>&1 || true' EXIT

# Restic env (RESTIC_REPOSITORY, RESTIC_PASSWORD, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY)
# comes from the same env file backup.sh sources — never a separate copy of the secrets.
set -a; source /etc/greyline-crm-v2/env; set +a

# Restore the newest snapshot tagged crm-v2 that contains the DB dump (path
# "/greyline-crm-v2.sql", set by backup.sh's `--stdin-filename greyline-crm-v2.sql`), NOT
# just "latest" — attachments get their own later snapshot (same tag) that a bare "latest"
# would otherwise pick, and (if this restic repo/path is ever shared) the tag keeps this
# drill from picking up an unrelated backup's snapshot.
echo "[drill] restoring latest DB-dump snapshot…"
restic restore latest --tag crm-v2 --path /greyline-crm-v2.sql --target "$WORK"
DUMP="$(find "$WORK" -name '*.dump' -o -name '*.sql' | head -n1)"
if [ -z "$DUMP" ]; then echo "[drill] FAIL: no dump found in snapshot"; exit 1; fi

echo "[drill] creating scratch DB ${SCRATCH_DB}…"
# WITH (FORCE) (Postgres 13+; target is PG16) terminates any leftover connections from a
# prior run that was killed mid-load, so this drop can't wedge under `set -e`.
sudo -u postgres psql -p 5433 -c "DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE);"
sudo -u postgres psql -p 5433 -c "CREATE DATABASE ${SCRATCH_DB};"

echo "[drill] loading dump…"
case "$DUMP" in
  # backup.sh always writes plain-text SQL (this branch is the one that actually runs);
  # -v ON_ERROR_STOP=1 is required here because `psql -f` otherwise exits 0 even when
  # statements mid-file fail, which would silently defeat the whole point of the drill.
  *.sql)  sudo -u postgres psql -p 5433 -v ON_ERROR_STOP=1 -d "$SCRATCH_DB" -f "$DUMP" ;;
  # Defensive fallback only — kept in case backup.sh ever switches to `pg_dump -Fc`.
  *.dump) sudo -u postgres pg_restore -p 5433 -d "$SCRATCH_DB" "$DUMP" ;;
esac

echo "[drill] integrity checks…"
# Core tables must exist and the User table must have at least one row (a real deploy has an admin).
for t in "User" "Lead" "Client"; do
  sudo -u postgres psql -p 5433 -d "$SCRATCH_DB" -c "SELECT 1 FROM \"$t\" LIMIT 1;" >/dev/null \
    || { echo "[drill] FAIL: table $t missing/unreadable"; exit 1; }
done
USERS="$(sudo -u postgres psql -p 5433 -d "$SCRATCH_DB" -tAc 'SELECT count(*) FROM "User";')"
if [ "$USERS" -lt 1 ]; then echo "[drill] FAIL: restored User table is empty"; exit 1; fi

echo "[drill] OK: restore verified (users=${USERS}). Scratch DB will be dropped."
