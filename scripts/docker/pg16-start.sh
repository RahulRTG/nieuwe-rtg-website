#!/bin/sh
# Start de oude PostgreSQL 16 voor het eenmalige overzetten naar 19
# (docker-compose.yml, dienst postgres16), behalve als er nog een server op
# zijn gegevensmap draait.
#
# Twee PostgreSQL-servers op een gegevensmap beschadigen haar, en in
# containers ziet de tweede de eerste niet: allebei zijn ze proces 1, dus het
# slot in postmaster.pid lijkt van hemzelf, en het gedeelde geheugen waar
# PostgreSQL daarna naar kijkt is per container gescheiden. Gemeten op
# 17 december 2026: een tweede 16 kwam gewoon op naast een draaiende en begon
# aan "automatic recovery". Na een nette stop is het slot weg.
#
# Is de oude server niet netjes gestopt, dan blijft het slot liggen terwijl er
# niets meer draait. Dat kan dit script van binnenuit niet zien; een mens stelt
# het vast (PRODUCTION.md, "Van PostgreSQL 16 naar 19") en zegt het dan met
# RTG_PG16_SLOT_IS_VERLATEN=ja.
set -eu

if [ -e "$PGDATA/postmaster.pid" ] && [ "${RTG_PG16_SLOT_IS_VERLATEN:-}" != "ja" ]; then
  echo "[postgres16] GEWEIGERD: in het oude volume ligt een postmaster.pid. De vorige PostgreSQL 16 draait nog, of is niet netjes gestopt." >&2
  echo "[postgres16] Twee servers op een gegevensmap beschadigen haar. Stop de oude database eerst: docker compose stop postgres" >&2
  echo "[postgres16] Draait er aantoonbaar geen container meer op dit volume (PRODUCTION.md, 'Van PostgreSQL 16 naar 19'), herhaal dan met RTG_PG16_SLOT_IS_VERLATEN=ja." >&2
  exit 78
fi
exec docker-entrypoint.sh postgres
