#!/bin/bash
# Writes backend/.env.prod from AWS Systems Manager Parameter Store, where Terraform stores the
# production settings and secrets: /champsly/prod/backend/<NAME> becomes NAME='value'.
# Single quotes stop Compose from interpolating '$' inside generated secrets.
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
PREFIX="/champsly/prod/backend"
TARGET="$(cd "$(dirname "$0")/.." && pwd)/backend/.env.prod"
TEMP_FILE="$(mktemp)"

umask 077

aws ssm get-parameters-by-path \
  --region "$REGION" \
  --path "$PREFIX" \
  --recursive \
  --with-decryption \
  --query 'Parameters[].[Name,Value]' \
  --output text \
| while IFS=$'\t' read -r name value; do
    echo "${name##*/}='${value}'"
  done > "$TEMP_FILE"

if [ ! -s "$TEMP_FILE" ]; then
  echo "No parameters found under $PREFIX" >&2
  rm -f "$TEMP_FILE"
  exit 1
fi

mv "$TEMP_FILE" "$TARGET"
echo "Wrote $(wc -l < "$TARGET") variables to $TARGET"
