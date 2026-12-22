#!/bin/sh
# De overgangswacht van PostgreSQL 16 naar 19.
#
# PostgreSQL 19 kan de gegevensmap van 16 niet lezen, en het image bewaart zijn
# gegevens sinds 18 op een andere plek. De database draait daarom op een nieuw
# volume. Zonder deze wacht zou `docker compose up` na de upgrade een LEGE
# database starten naast de volle oude, en de app zou daar gewoon op opkomen.
#
# De wacht draait vóór de database. Hij schrijft nergens en raakt geen van beide
# volumes aan; bij twijfel weigert hij. Zijn uitgangen (live.sh leest ze):
#    0  de database mag starten: de overgang is afgerond, of dit is een verse
#       installatie zonder gegevens van 16
#   78  er liggen gegevens van 16 die niet zijn overgezet, of er is een
#       overzetting begonnen en niet afgerond
#   79  de overgang is afgerond, maar PostgreSQL 16 heeft daarna nog op het oude
#       volume gedraaid. Welke van de twee databases de bron is, kan alleen een
#       mens zeggen; er mag dan niets vanzelf starten of overzetten
# Elke andere code betekent dat de wacht zelf niet kon draaien.
set -eu

: "${RTG_PG_OUD_DIR:=/oud}"
: "${RTG_PG_NIEUW_DIR:=/var/lib/postgresql}"

merk="$RTG_PG_NIEUW_DIR/.rtg-pg16-naar-19"
zie="PRODUCTION.md, 'Van PostgreSQL 16 naar 19'"

# De oude cluster staat in de submap pgdata, en bij de indeling van voor
# 14 augustus 2026 in de wortel van het volume. Is er iets maar is het niet te
# lezen, dan telt dat als "er ligt iets".
oud=""
if [ -e "$RTG_PG_OUD_DIR/pgdata" ]; then
  oud="$RTG_PG_OUD_DIR/pgdata"
elif [ -e "$RTG_PG_OUD_DIR/PG_VERSION" ] || [ ! -r "$RTG_PG_OUD_DIR" ] || [ ! -x "$RTG_PG_OUD_DIR" ]; then
  oud="$RTG_PG_OUD_DIR"
fi

if [ -f "$merk" ]; then
  # PostgreSQL herschrijft postmaster.opts bij elke start. Is dat bestand nieuwer
  # dan de markering, dan is 16 na de overgang weer gestart, bijvoorbeeld na een
  # terugkeer naar een oude release. Ontbreekt het, dan is dat niet te zien.
  if [ -n "$oud" ] && { [ ! -e "$oud/postmaster.opts" ] || [ "$oud/postmaster.opts" -nt "$merk" ]; }; then
    echo "[pg-overgang] GEWEIGERD: de overgang naar PostgreSQL 19 is afgerond, maar PostgreSQL 16 heeft daarna nog gedraaid op het oude volume (of dat is niet te zien)." >&2
    echo "[pg-overgang] Er zijn nu twee databases, en welke de bron is valt niet vast te stellen. Er start niets, en er wordt niets overgezet." >&2
    echo "[pg-overgang] Wil je de stand van 16: haal het nieuwe volume weg en zet opnieuw over. Alles wat op 19 is geschreven vervalt dan." >&2
    echo "[pg-overgang] Wil je de stand van 19: maak eerst een back-up van 16 en haal dan het oude volume weg." >&2
    echo "[pg-overgang] De opdrachten voor allebei staan in $zie." >&2
    exit 79
  fi
  echo "[pg-overgang] de migratie van PostgreSQL 16 naar 19 is afgerond; de database mag starten"
  exit 0
fi

# Een begonnen en niet afgeronde overzetting: in het nieuwe volume staat hooguit
# een deel. Dat weigert ook als het oude volume intussen weg is.
if [ -e "$merk.bezig" ]; then
  echo "[pg-overgang] GEWEIGERD: een eerdere migratie naar PostgreSQL 19 is afgebroken; wat er in het nieuwe volume staat is niet compleet." >&2
  if [ -n "$oud" ]; then
    echo "[pg-overgang] De gegevens van 16 staan er nog. Opnieuw draaien is veilig:" >&2
    echo "[pg-overgang]   docker compose --profile pg-migratie run --rm pg-migratie" >&2
  else
    echo "[pg-overgang] De gegevens van 16 zijn hier niet meer. Haal het nieuwe volume weg en zet een back-up terug." >&2
  fi
  echo "[pg-overgang] De stappen staan in $zie." >&2
  exit 78
fi

if [ -z "$oud" ]; then
  echo "[pg-overgang] geen PostgreSQL 16-gegevens gevonden; verse installatie op PostgreSQL 19"
  exit 0
fi

versie="$(cat "$oud/PG_VERSION" 2>/dev/null || true)"
echo "[pg-overgang] GEWEIGERD: er staan nog PostgreSQL ${versie:-16}-gegevens in het oude volume en de migratie naar 19 is niet afgerond." >&2
if [ -e "$RTG_PG_NIEUW_DIR/19" ]; then
  echo "[pg-overgang] In het nieuwe volume staat al een PostgreSQL 19-database die niet van een migratie is. Kies eerst zelf welke van de twee de bron is; het overzetten wist die van 19 niet." >&2
elif [ "$oud" = "$RTG_PG_OUD_DIR" ]; then
  echo "[pg-overgang] Ze staan in de wortel van het volume (de indeling van voor 14 augustus 2026). Verplaats ze eerst naar de map pgdata." >&2
else
  echo "[pg-overgang] PostgreSQL 19 start niet leeg naast de bestaande gegevens. Zet ze eerst over:" >&2
  echo "[pg-overgang]   docker compose --profile pg-migratie run --rm pg-migratie" >&2
fi
echo "[pg-overgang] De stappen ervoor en erna staan in $zie." >&2
exit 78
