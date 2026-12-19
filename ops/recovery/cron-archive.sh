#!/usr/bin/env bash
# Database connections use named libpq services and protected credential files.
# Do not put passwords in arguments. Neither mode prunes the source.
set -euo pipefail
umask 077
dir=$(cd -- "$(dirname -- "$0")" && pwd)
mode=${1:?use export or verify}
: "${CUTOFF_UTC:?fixed UTC cutoff required}"
[[ $CUTOFF_UTC =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]]
: "${ARCHIVE:?encrypted archive path required}"
export PGOPTIONS="-c hq.archive_cutoff=$CUTOFF_UTC -c statement_timeout=5min"
case "$mode" in
 export)
  : "${SOURCE_SERVICE:?}" "${RECIPIENT_FINGERPRINT:?owner-controlled recovery recipient required}"
  [[ $RECIPIENT_FINGERPRINT =~ ^([[:xdigit:]]{40}|[[:xdigit:]]{64})$ ]]
  tmp=$(mktemp -- "$ARCHIVE.XXXXXX")
  trap 'rm -f -- "$tmp" "$tmp.manifest"' EXIT
  PGSERVICE="$SOURCE_SERVICE" psql -Xq -v ON_ERROR_STOP=1 -f "$dir/cron-archive-candidates.sql" |
    python3 "$dir/cron-manifest.py" "$tmp.manifest" "$CUTOFF_UTC" |
    gpg --batch --encrypt --recipient "$RECIPIENT_FINGERPRINT" > "$tmp"
  ln -- "$tmp" "$ARCHIVE"
  ln -- "$tmp.manifest" "$ARCHIVE.manifest"
  ;;
 verify)
  : "${RESTORE_SERVICE:?isolated restore connection required}" "${RECEIPT:?new private receipt path required}"
  tmp=$(mktemp -- "$RECEIPT.XXXXXX")
  trap 'rm -f -- "$tmp" "$tmp.manifest"' EXIT
  gpg --decrypt -- "$ARCHIVE" |
    PGSERVICE="$RESTORE_SERVICE" psql -Xq -v ON_ERROR_STOP=1 -f "$dir/cron-restore-receipt.sql" > "$tmp"
  python3 "$dir/cron-manifest.py" "$tmp.manifest" "$CUTOFF_UTC" < "$tmp"
  cmp "$tmp.manifest" "$ARCHIVE.manifest"
  ln -- "$tmp" "$RECEIPT"
  ;;
 *) exit 2 ;;
esac
