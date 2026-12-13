#!/bin/bash
# Manual deploy, run on the instance: sudo /opt/champsly/deploy/deploy-backend.sh
set -euo pipefail

cd /opt/champsly

git pull --ff-only
bash ./deploy/render-env.sh
docker compose -f docker-compose.prod.yml up -d --build
docker image prune -f
