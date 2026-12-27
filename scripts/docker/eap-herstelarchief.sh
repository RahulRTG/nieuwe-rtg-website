#!/bin/sh
# Validate the actual extracted tree, not just tar's textual path listing.
# Recovery authority belongs to live independent storage, never the backup.
set -eu
root=${1:?uitgepakte datamap ontbreekt}
[ -d "$root" ] && [ ! -L "$root" ] || {
  echo '[herstel] uitgepakte datamap is ongeldig' >&2; exit 65;
}
# Shell globbing sees normalized extracted names, including hidden entries.
# Reserve the entire family so future EAP recovery markers cannot slip through.
for entry in "$root"/.eap-*; do
  if [ -e "$entry" ] || [ -L "$entry" ]; then
    echo '[herstel] app-archief bevat EAP-herstelbevoegdheden; herstel geweigerd' >&2
    exit 65
  fi
done
