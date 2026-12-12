#!/usr/bin/env bash
# Run on the VPS as the greyline user: bash /opt/greyline-crm-v2/deploy/deploy.sh
set -euo pipefail
cd /opt/greyline-crm-v2
set -a; source /etc/greyline-crm-v2/env; set +a
# skip pull on detached HEAD (rollback via RUNBOOK-v2 §11 checks out a SHA)
if git symbolic-ref -q HEAD >/dev/null; then
  git pull --ff-only
fi
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
rm -rf .next/standalone/public .next/standalone/.next/static
cp -r public .next/standalone/public
cp -r .next/static .next/standalone/.next/static
sudo systemctl restart greyline-crm-v2
sudo systemctl --no-pager status greyline-crm-v2 | head -5
