#!/bin/sh
# De overgangswacht van PostgreSQL 16 naar 19.
#
# PostgreSQL 19 kan de gegevensmap van 16 niet lezen, en het image bewaart zijn
# gegevens sinds 18 op een andere plek. De database draait daarom op een nieuw
# volume. Zonder deze wacht zou `docker compose up` na de upgrade een LEGE
# database starten naast de volle oude, en de app zou daar gewoon op opkomen.
#
# De wacht draait vóór de database en weigert in precies dat geval: er liggen
# nog PostgreSQL 16-gegevens en de migratie is niet afgerond. Hij schrijft
# nergens en raakt geen van beide volumes aan.
set -eu

: "${RTG_PG_OUD_DIR:=/oud}"
: "${RTG_PG_NIEUW_DIR:=/var/lib/postgresql}"

merk="$RTG_PG_NIEUW_DIR/.rtg-pg16-naar-19"
oud="$RTG_PG_OUD_DIR/pgdata"

if [ -f "$merk" ]; then
  echo "[pg-overgang] de migratie van PostgreSQL 16 naar 19 is afgerond; de database mag starten"
  exit 0
fi

# Geen oude gegevensmap: dit is een verse installatie, er valt niets over te
# zetten. Bestaat de map wel maar is zij niet leesbaar, dan telt dat als
# "er ligt iets": bij twijfel start de lege database niet.
if [ ! -e "$oud" ]; then
  echo "[pg-overgang] geen PostgreSQL 16-gegevens gevonden; verse installatie op PostgreSQL 19"
  exit 0
fi

versie="$(cat "$oud/PG_VERSION" 2>/dev/null || true)"
echo "[pg-overgang] GEWEIGERD: er staan nog PostgreSQL ${versie:-16}-gegevens in het oude volume en de migratie naar 19 is niet afgerond." >&2
if [ -e "$RTG_PG_NIEUW_DIR/19" ]; then
  echo "[pg-overgang] In het nieuwe volume staat al een begin; een eerdere migratie is afgebroken. Opnieuw draaien is veilig." >&2
fi
echo "[pg-overgang] PostgreSQL 19 start niet leeg naast de bestaande gegevens. Zet ze eerst over:" >&2
echo "[pg-overgang]   docker compose --profile pg-migratie run --rm pg-migratie" >&2
echo "[pg-overgang] De stappen ervoor en erna staan in PRODUCTION.md, 'Van PostgreSQL 16 naar 19'." >&2
exit 78
