#!/usr/bin/env bash
# Zet de database over van PostgreSQL 16 naar 19: eenmalig, door een mens gestart.
#
#   docker compose --profile pg-migratie run --rm pg-migratie
#
# WAT HET DOET. De oude server (16) draait op het oude volume en wordt alleen
# GELEZEN. In deze container start een PostgreSQL 19 op het nieuwe volume, die
# alleen op zijn eigen socket luistert: niemand anders kan erbij zolang het
# overzetten loopt. De inhoud gaat in een stroom van de ene naar de andere
# (pg_dump 19 leest 16; dat is de door PostgreSQL voorgeschreven richting), er
# komt dus geen onversleutelde dump op schijf te staan.
#
# WANNEER HET KLAAR IS. Pas als de inhoud, de reeksen en het hele schema aan
# beide kanten gelijk zijn, het databasegeheim over het netwerk toegang geeft en
# 19 netjes is afgesloten, schrijft het de markering die de overgangswacht
# (pg-overgang.sh) leest. Zonder markering start PostgreSQL 19 niet.
#
# WAT HET NOOIT WIST. Een PostgreSQL 19-database die niet van een eigen,
# afgebroken poging is. Zo'n poging laat het bezig-merk achter; alleen als dat
# er staat, begint een herhaling met het leegmaken van de versiemap.
#
# WAT HET NIET DOET. Het stopt de app niet en start hem niet: dat doet de mens
# die migreert. Het weigert wel als er nog iemand met de oude database verbonden is.
#
# UITGANGEN. Alleen 0 betekent: overgezet en gemarkeerd. 78 = geweigerd voor er
# iets is geschreven; 75 = er loopt al een overzetting; 65 = 16 en 19
# verschillen; 70 = PostgreSQL 19 kwam niet op, liet de app niet binnen of sloot
# niet netjes af. Elke andere code is een fout onderweg.
set -Eeuo pipefail
umask 077

: "${RTG_PG_OUD_HOST:=postgres16}"
: "${PGUSER:=rtg}"
: "${PGDATABASE:=rtg}"
: "${PGPASSWORD_FILE:=/run/secrets/postgres_password}"
: "${RTG_PG_NIEUW_DIR:=/var/lib/postgresql}"
: "${RTG_PG_BRON_MAJOR:=16}"
: "${RTG_PG_DOEL_MAJOR:=19}"
: "${RTG_PG_WACHT_SECONDEN:=120}"

merk="$RTG_PG_NIEUW_DIR/.rtg-pg16-naar-19"
bezig="$merk.bezig"
versiemap="$RTG_PG_NIEUW_DIR/$RTG_PG_DOEL_MAJOR"
export PGDATA="$versiemap/docker"
werk="$(mktemp -d)"
server_pid=""
begonnen=0

zeg() { echo "[pg-migratie] $*"; }
weiger() { echo "[pg-migratie] GEWEIGERD: $1" >&2; exit "${2:-78}"; }

# INT = fast shutdown: netjes, zonder op sessies te wachten. Geeft terug hoe de
# server eindigde.
stop_server() {
  local pid="$server_pid" uit=0
  [ -n "$pid" ] || return 0
  server_pid=""
  kill -INT "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || uit=$?
  return "$uit"
}
opruimen() {
  code=$?
  stop_server || true
  rm -rf "$werk"
  [ "$code" -ne 0 ] || return 0
  if [ "$begonnen" -eq 0 ]; then
    echo "[pg-migratie] NIET BEGONNEN (code $code). Deze poging heeft niets geschreven." >&2
  elif [ -e "$merk" ]; then
    echo "[pg-migratie] ONDERBROKEN NA DE MARKERING (code $code). De gegevens zijn overgezet; PostgreSQL 19 is nu de bron. Start PostgreSQL 16 niet opnieuw." >&2
  else
    echo "[pg-migratie] NIET AFGEROND (code $code). Het oude volume is niet aangeraakt; PostgreSQL 19 start niet zonder markering. Opnieuw draaien is veilig en begint met een leeg doel." >&2
  fi
}
trap opruimen EXIT

# ---- 0. Een tegelijk --------------------------------------------------------
# Het slot ligt op de map van het nieuwe volume zelf; er komt geen bestand bij.
# Het geldt tussen alle containers op deze host, en de kernel laat het los zodra
# het laatste proces van deze poging weg is, ook na een SIGKILL. Pas met het slot
# in de hand telt de blik op de markering: een andere poging kan haar anders net
# daarna nog zetten.
exec 9<"$RTG_PG_NIEUW_DIR"
flock -n 9 || weiger "er loopt al een overzetting naar dit volume, in een andere container. Wacht tot die klaar is, of stop die container en begin opnieuw." 75
[ ! -e "$merk" ] || weiger "deze installatie is al gemigreerd ($(head -n 1 "$merk")). PostgreSQL 19 is nu de bron; opnieuw overzetten zou nieuwere gegevens overschrijven."
if [ -e "$versiemap" ] && [ ! -e "$bezig" ]; then
  weiger "in het nieuwe volume staat al een PostgreSQL $RTG_PG_DOEL_MAJOR-database die niet van een afgebroken migratie is. Die wordt niet gewist. Kies eerst zelf welke van de twee databases de bron is (PRODUCTION.md, 'Van PostgreSQL 16 naar 19')."
fi

[ -r "$PGPASSWORD_FILE" ] || weiger "databasegeheim ontbreekt ($PGPASSWORD_FILE)"
PGPASSWORD="$(tr -d '\r\n' < "$PGPASSWORD_FILE")"
export PGUSER PGDATABASE PGPASSWORD

oud() { psql --no-psqlrc --quiet --host="$RTG_PG_OUD_HOST" --dbname="$PGDATABASE" --tuples-only --no-align -v ON_ERROR_STOP=1 "$@"; }
nieuw() { psql --no-psqlrc --quiet --dbname="$PGDATABASE" --tuples-only --no-align -v ON_ERROR_STOP=1 "$@"; }

# ---- 1. De bron: echt 16, bereikbaar, gevuld, en niemand anders verbonden ---
pg_isready --host="$RTG_PG_OUD_HOST" --dbname="$PGDATABASE" >/dev/null \
  || weiger "de oude database ($RTG_PG_OUD_HOST) is niet bereikbaar"
bron_num="$(oud --command='SHOW server_version_num')"
case "$bron_num" in ''|*[!0-9]*) weiger "de versie van de oude database is niet vast te stellen" ;; esac
[ "$((bron_num / 10000))" = "$RTG_PG_BRON_MAJOR" ] \
  || weiger "de bron is PostgreSQL $((bron_num / 10000)), niet $RTG_PG_BRON_MAJOR; dit pad is alleen voor $RTG_PG_BRON_MAJOR naar $RTG_PG_DOEL_MAJOR"
doel_major="$(postgres --version | awk '{split($NF, v, "."); print v[1]}')"
[ "$doel_major" = "$RTG_PG_DOEL_MAJOR" ] \
  || weiger "dit image draait PostgreSQL $doel_major, niet $RTG_PG_DOEL_MAJOR"

anderen() {
  oud --command="select count(*) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'"
}
[ "$(anderen)" = "0" ] \
  || weiger "er is nog iemand met de oude database verbonden. Stop eerst de app en de back-up (docker compose stop), en draai dit opnieuw."

# Een bron zonder tabellen is geen bron: leeg vergeleken met leeg is altijd gelijk.
tel_tabellen="select count(*) from pg_tables where schemaname not in ('pg_catalog', 'information_schema')"
bron_tabellen="$(oud --command="$tel_tabellen")"
[ "$bron_tabellen" != "0" ] \
  || weiger "de oude database $PGDATABASE heeft geen enkele tabel; er valt niets over te zetten. Is dat zoals het hoort, haal dan het oude volume weg (PRODUCTION.md); PostgreSQL 19 begint dan vers."

# Wat een dump van deze ene database met --no-owner niet meeneemt, mag er dan ook
# niet zijn: andere databases, extra rollen en instellingen per database of rol
# zouden stil verdwijnen. ALTER SYSTEM gaat ook niet mee, maar daar hangen geen
# gegevens aan: dat meldt het script aan het eind, zonder de waarden (daar kan
# een geheim in staan).
databases="$(oud --command="select string_agg(datname, ', ' order by datname) from pg_database where datname not in ('postgres', 'template0', 'template1', current_database())")"
[ -z "$databases" ] || weiger "in de oude server staan nog andere databases ($databases). Die gaan niet mee met dit pad. Bewaar ze met pg_dump, haal ze uit de oude server (drop database) en zet ze na de overgang terug op PostgreSQL $RTG_PG_DOEL_MAJOR."
los="$(oud --dbname=postgres --command="$tel_tabellen")"
[ "$los" = "0" ] \
  || weiger "in de database postgres van de oude server staan eigen tabellen. Die gaan niet mee met dit pad; alleen $PGDATABASE wordt overgezet. Bewaar ze met pg_dump en haal ze daar weg."
rollen="$(oud --command="select string_agg(rolname, ', ' order by rolname) from pg_roles where rolname !~ '^pg_' and rolname <> current_user")"
[ -z "$rollen" ] || weiger "de oude database kent extra rollen ($rollen). Die gaan niet mee met dit pad. Noteer ze met hun rechten, haal ze uit de oude database (reassign owned by ... to $PGUSER; drop owned by ...; drop role ...) en maak ze na de overgang op PostgreSQL $RTG_PG_DOEL_MAJOR opnieuw aan. De opdrachten staan in PRODUCTION.md."
instellingen="$(oud --command='select count(*) from pg_db_role_setting')"
[ "$instellingen" = "0" ] || weiger "de oude database heeft $instellingen instelling(en) per database of rol (ALTER DATABASE/ROLE ... SET). Die gaan niet mee met dit pad. Noteer ze (\\drds in psql), haal ze weg (ALTER DATABASE/ROLE ... RESET ALL) en zet ze na de overgang opnieuw."
systeem="$(oud --command="select string_agg(distinct name, ', ') from pg_file_settings where sourcefile like '%/postgresql.auto.conf'")"

zeg "bron: PostgreSQL $bron_num op $RTG_PG_OUD_HOST, niemand anders verbonden"

# ---- 2. Het doel: een schone PostgreSQL 19, alleen de eigen socket ----------
# Het bezig-merk staat op schijf voor de cluster er is. Wordt deze poging dan
# afgebroken, op welk moment ook, dan weet de volgende dat de versiemap van haar
# is, en begint zij met een lege. Een half aangemaakte cluster hergebruiken kan
# niet: de entrypoint kijkt alleen of PG_VERSION bestaat en slaat dan alles over,
# ook de netwerkregel waar de app door naar binnen komt.
begonnen=1
: > "$bezig"
sync
rm -rf "$versiemap"

# De entrypoint van het image maakt de gegevensmap aan precies zoals de
# gewone databaseservice dat zou doen (zelfde gebruiker, wachtwoord en
# databasenaam), en voert daarna de server zelf uit: zijn proces-id blijft
# dat van de entrypoint. Daaraan is de echte server te onderscheiden van de
# tijdelijke die tijdens het aanmaken even draait.
# Met het gewone masker: de entrypoint maakt als root de versiemap aan en
# gaat daarna verder als postgres, die er dan wel doorheen moet kunnen.
start_server() {
  ( umask 022; exec docker-entrypoint.sh postgres -c listen_addresses="$1" ) > "$werk/server.log" 2>&1 &
  server_pid=$!
  for _ in $(seq 1 "$((RTG_PG_WACHT_SECONDEN * 5))"); do
    kill -0 "$server_pid" 2>/dev/null || break
    if [ "$(head -n 1 "$PGDATA/postmaster.pid" 2>/dev/null)" = "$server_pid" ] \
       && pg_isready --dbname=postgres >/dev/null 2>&1; then return 0; fi
    sleep 0.2
  done
  sed 's/^/[pg-migratie]   /' "$werk/server.log" >&2 || true
  weiger "PostgreSQL $RTG_PG_DOEL_MAJOR kwam niet op in het nieuwe volume" 70
}
# Netjes afgesloten is wat de gegevensmap er zelf over zegt. Een server die
# onderweg sneuvelde of zijn laatste checkpoint niet kwijt kon, laat een andere
# stand achter.
sluit_netjes() {
  local uit=0 stand
  stop_server || uit=$?
  stand="$(LC_ALL=C pg_controldata "$PGDATA" | sed -n 's/^Database cluster state: *//p')"
  if [ "$uit" -ne 0 ] || [ "$stand" != "shut down" ]; then
    sed 's/^/[pg-migratie]   /' "$werk/server.log" >&2 || true
    weiger "PostgreSQL $RTG_PG_DOEL_MAJOR sloot niet netjes af (code $uit, stand '$stand'). Is er nog ruimte op het volume?" 70
  fi
}

start_server ''
doel_num="$(nieuw --command='SHOW server_version_num')"
zeg "doel: PostgreSQL $doel_num op het nieuwe volume, alleen bereikbaar vanuit deze container"

# ---- 3. Overzetten in een stroom ------------------------------------------
zeg "overzetten ..."
pg_dump --host="$RTG_PG_OUD_HOST" --dbname="$PGDATABASE" --format=custom --no-password \
  | pg_restore --exit-on-error --no-owner --no-privileges --dbname="$PGDATABASE"

# ---- 4. Vergelijken: dezelfde vragen aan beide kanten ----------------------
# DE INHOUD: per tabel het aantal rijen en een som over de rijen. Elke rij krijgt
# haar eigen md5, en twee stukken daarvan worden als getal opgeteld. Zo hangt de
# som niet van de volgorde af, en hoeft de tabel nergens als een geheel in het
# geheugen: aaneengeplakt liep een tabel boven 1 GB tegen de grens die PostgreSQL
# aan een tekst stelt. Een gewijzigde, een ontbrekende en een dubbele rij geven
# elk een andere som. Verder de stand van elke reeks, en de grote objecten.
# Vaste sessie-instellingen, zodat tijd, getallen en bytes aan beide kanten
# hetzelfde worden uitgeschreven; row(t.*) en niet t, want bij een tabel met een
# kolom die ook t heet zou dat alleen die kolom zijn.
inhoud_sql() { cat <<'SQL'
set timezone = 'UTC'; set datestyle = 'ISO'; set extra_float_digits = 3; set bytea_output = 'hex'; set intervalstyle = 'postgres';
select format($$select %L || count(*) || '|' || coalesce(sum(('x' || substr(h, 1, 15))::bit(60)::bigint), 0) || '-' || coalesce(sum(('x' || substr(h, 16, 15))::bit(60)::bigint), 0)
  from (select md5(row(t.*)::text) as h from %I.%I t) rij$$, 'tabel|' || n.nspname || '.' || c.relname || '|', n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p', 'm') and c.relispopulated and c.relpersistence <> 't' and n.nspname not in ('pg_catalog', 'information_schema')
order by n.nspname collate "C", c.relname collate "C" \gexec
select format($$select %L || last_value || '|' || is_called from %I.%I$$, 'reeks|' || n.nspname || '.' || c.relname || '|', n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'S' and c.relpersistence <> 't' and n.nspname not in ('pg_catalog', 'information_schema')
order by n.nspname collate "C", c.relname collate "C" \gexec
select 'grote objecten|' || count(*) || '|' || coalesce(sum(('x' || substr(md5(lo_get(oid)), 1, 15))::bit(60)::bigint), 0) from pg_largeobject_metadata;
SQL
}
# DE BOUW: het hele schema zoals dezelfde pg_dump 19 het van beide servers leest:
# kolommen, standaardwaarden, indexen met hun voorwaarde, beperkingen, functies en
# triggers. Met een client aan beide kanten blijven er twee versieverschillen
# over. De regels met de serverversie gaan eruit. En NOT NULL is sinds 18 een
# benoemde beperking, waarvan pg_dump de naam noemt als die is afgekapt; 16 kent
# die naam niet, dus die gaat eruit en de NOT NULL zelf blijft staan.
bouw() {
  pg_dump "$@" --dbname="$PGDATABASE" --schema-only --no-owner --no-privileges --restrict-key=vergelijking --no-password \
    | sed -E -e '/^-- Dumped (from|by) /d' -e 's/ CONSTRAINT ("([^"]|"")+"|[^" ]+) NOT NULL/ NOT NULL/'
}

inhoud_sql | oud > "$werk/inhoud.oud"
inhoud_sql | nieuw > "$werk/inhoud.nieuw"
bouw --host="$RTG_PG_OUD_HOST" > "$werk/bouw.oud"
bouw > "$werk/bouw.nieuw"

if ! diff "$werk/inhoud.oud" "$werk/inhoud.nieuw" > "$werk/verschil.inhoud"; then
  sed -n '/^[-+][a-z]/s/^/[pg-migratie]   /p' "$werk/verschil.inhoud" >&2
  weiger "de inhoud verschilt tussen 16 en 19 (tabel|rijen|som hierboven; - is 16, + is 19). Is er tijdens het overzetten nog geschreven?" 65
fi
if ! diff "$werk/bouw.oud" "$werk/bouw.nieuw" > "$werk/verschil.bouw"; then
  sed 's/^/[pg-migratie]   /' "$werk/verschil.bouw" >&2
  weiger "het schema verschilt tussen 16 en 19 (hierboven; - is 16, + is 19)" 65
fi
[ "$(anderen)" = "0" ] || weiger "tijdens het overzetten heeft iemand met de oude database verbonden; de vergelijking is niet meer te vertrouwen." 65

tabellen="$(grep -c '^tabel|' "$werk/inhoud.oud")"
rijen="$(awk -F'|' '/^tabel\|/ {n += $(NF - 1)} END {print n + 0}' "$werk/inhoud.oud")"
zeg "gelijk aan beide kanten: $tabellen tabel(len), $rijen rij(en), elke reeks en het hele schema"

# ---- 5. Afronden -----------------------------------------------------------
vacuumdb --analyze-only --dbname="$PGDATABASE" >/dev/null
sluit_netjes
# De deur waar de app door komt. Hierboven liep alles over de eigen socket, en die
# vraagt geen wachtwoord: een cluster waar de app niet in kan, zou daar gelijk
# uitkomen. De server start dus nog een keer, nu op het adres van deze container,
# en require_auth eist dat er echt om het wachtwoord is gevraagd.
start_server "$(hostname)"
PGREQUIREAUTH=scram-sha-256 nieuw --host="$(hostname)" --command='select 1' >/dev/null \
  || weiger "het databasegeheim geeft over het netwerk geen toegang tot PostgreSQL $RTG_PG_DOEL_MAJOR; de app zou er niet in komen." 70
sluit_netjes
{
  echo "afgerond op $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "van PostgreSQL $bron_num naar $doel_num"
  echo "$tabellen tabellen, $rijen rijen, inhoud per tabel vergeleken"
} > "$merk.tmp"
chmod 0644 "$merk.tmp"
mv "$merk.tmp" "$merk"
sync
rm -f "$bezig"

zeg "AFGEROND. PostgreSQL $RTG_PG_DOEL_MAJOR heeft de gegevens; het oude volume staat er onaangeroerd naast."
[ -z "$systeem" ] || zeg "LET OP: op de oude server stonden instellingen van ALTER SYSTEM ($systeem). Die zijn niet meegegaan; zet ze op PostgreSQL $RTG_PG_DOEL_MAJOR opnieuw als je ze nog wilt."
zeg "Daarna: docker compose --profile pg-migratie rm --stop --force postgres16 && docker compose up -d (de live-route doet dit zelf)"
