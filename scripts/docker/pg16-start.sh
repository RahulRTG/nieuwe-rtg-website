#!/bin/sh
# Start de oude PostgreSQL 16 voor het eenmalige overzetten naar 19
# (docker-compose.yml, dienst postgres16). Hij weigert in drie gevallen.
#
# 1. ER LIGT GEEN 16-CLUSTER. De entrypoint van het image maakt op een leeg
#    volume zelf een nieuwe aan. Op een installatie die vers op 19 is begonnen
#    was dat een lege bron waarmee het overzetten de levende database
#    overschreef. Deze dienst leest wat er was; hij begint nooit iets nieuws.
#
# 2. DE OVERGANG IS AL AFGEROND. PostgreSQL herschrijft postmaster.opts bij
#    elke start, en daaraan ziet de overgangswacht dat 16 na de overgang nog
#    gedraaid heeft (pg-overgang.sh, code 79). Deze dienst mag dat bestand dan
#    niet meer aanraken, anders zet een tweede poging de database op slot.
#
# 3. ER DRAAIT NOG EEN SERVER OP DE GEGEVENSMAP. Twee PostgreSQL-servers op een
#    gegevensmap beschadigen haar, en in containers ziet de tweede de eerste
#    niet: allebei zijn ze proces 1, dus het slot in postmaster.pid lijkt van
#    hemzelf, en het gedeelde geheugen waar PostgreSQL daarna naar kijkt is per
#    container gescheiden. Gemeten op 17 december 2026: een tweede 16 kwam
#    gewoon op naast een draaiende en begon aan "automatic recovery". Na een
#    nette stop is het slot weg.
#
#    Is de oude server niet netjes gestopt, dan blijft het slot liggen terwijl
#    er niets meer draait. Dat kan dit script van binnenuit niet zien; een mens
#    stelt het vast (PRODUCTION.md, "Van PostgreSQL 16 naar 19") en zegt het dan
#    met RTG_PG16_SLOT_IS_VERLATEN=ja.
set -eu

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "[postgres16] GEWEIGERD: in het oude volume staan geen PostgreSQL 16-gegevens (${PGDATA##*/}/PG_VERSION ontbreekt). Er wordt geen nieuwe database aangemaakt." >&2
  echo "[postgres16] Is deze installatie op PostgreSQL 19 begonnen, dan valt er niets over te zetten en hoef je niets te doen." >&2
  echo "[postgres16] Staan de gegevens in de wortel van het volume (de indeling van voor 14 augustus 2026), verplaats ze dan eerst (PRODUCTION.md, 'Van PostgreSQL 16 naar 19')." >&2
  exit 78
fi
if [ -e "${RTG_PG_NIEUW_DIR:-/nieuw}/.rtg-pg16-naar-19" ]; then
  echo "[postgres16] GEWEIGERD: de overgang naar PostgreSQL 19 is al afgerond, dus er is al gemigreerd. PostgreSQL 19 is nu de bron." >&2
  echo "[postgres16] Wil je toch de stand van 16, haal dan eerst het nieuwe volume weg (PRODUCTION.md, 'Van PostgreSQL 16 naar 19')." >&2
  exit 78
fi
if [ -e "$PGDATA/postmaster.pid" ] && [ "${RTG_PG16_SLOT_IS_VERLATEN:-}" != "ja" ]; then
  echo "[postgres16] GEWEIGERD: in het oude volume ligt een postmaster.pid. De vorige PostgreSQL 16 draait nog, of is niet netjes gestopt." >&2
  echo "[postgres16] Twee servers op een gegevensmap beschadigen haar. Stop de oude database eerst: docker compose stop postgres" >&2
  echo "[postgres16] Draait er aantoonbaar geen container meer op dit volume (PRODUCTION.md, 'Van PostgreSQL 16 naar 19'), herhaal dan met RTG_PG16_SLOT_IS_VERLATEN=ja." >&2
  exit 78
fi
exec docker-entrypoint.sh postgres
