#!/bin/sh
# Trusted operations helper. Called BEFORE any database or app-data replacement.
# Intentionally no automatic release: old claims require domain reconciliation.
set -eu
umask 077
root=${1:?datamap ontbreekt}
stamp=${2:?herstelkenmerk ontbreekt}
[ -d "$root" ] || { echo '[herstel] datamap ontbreekt; herstel geweigerd' >&2; exit 78; }
[ ! -L "$root/.eap-restore-block" ] && [ ! -L "$root/.eap-restore-block/restore-id" ] || {
  echo '[herstel] herstelblokkade bevat een symlink; herstel geweigerd' >&2; exit 78;
}
mkdir -p "$root/.eap-restore-block"
printf '%s\n' "$stamp" > "$root/.eap-restore-block/restore-id"
sync
