#!/bin/bash
# Builds the committed frontend (HEAD, never the working tree) and publishes it to S3 + CloudFront.
# Run from your machine: AWS_PROFILE=champsly ./deploy/deploy-frontend.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TF_DIR="$REPO_ROOT/terraform/aws/prod"
BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "$BUILD_DIR"' EXIT

BUCKET="$(terraform -chdir="$TF_DIR" output -raw frontend_bucket_name)"
DISTRIBUTION_ID="$(terraform -chdir="$TF_DIR" output -raw frontend_distribution_id)"
API_URL="$(terraform -chdir="$TF_DIR" output -raw api_base_url)"

if [ -n "$(git -C "$REPO_ROOT" status --porcelain -- frontend)" ]; then
  echo "Note: uncommitted changes in frontend/ are not deployed; building $(git -C "$REPO_ROOT" rev-parse --short HEAD)."
fi

git -C "$REPO_ROOT" archive HEAD frontend | tar -x -C "$BUILD_DIR"
cd "$BUILD_DIR/frontend"

npm ci
VITE_API_URL="$API_URL" npm run build

# Hashed bundles first, so the new index.html never points at files that aren't uploaded yet.
# Old bundles stay, so pages still open in a browser keep loading.
aws s3 sync dist/assets "s3://$BUCKET/assets" \
  --cache-control "public,max-age=31536000,immutable"

# index.html and the unhashed public files: always revalidated, so a deploy shows up at once.
aws s3 sync dist "s3://$BUCKET" --delete \
  --exclude "assets/*" \
  --cache-control "no-cache"

aws cloudfront create-invalidation \
  --distribution-id "$DISTRIBUTION_ID" \
  --paths "/*" \
  --query 'Invalidation.Id' \
  --output text
