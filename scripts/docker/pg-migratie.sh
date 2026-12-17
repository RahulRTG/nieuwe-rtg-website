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
# WANNEER HET KLAAR IS. Pas als tabellen, rijen, inhoud, reeksen, kolommen,
# indexen en beperkingen aan beide kanten gelijk zijn, schrijft het de markering die de
# overgangswacht (pg-overgang.sh) leest. Zonder markering start PostgreSQL 19
# niet. Mislukt er iets, dan is het oude volume niet aangeraakt en mag dit
# gewoon opnieuw.
#
# WAT HET NIET DOET. Het stopt de app niet en start hem niet: dat doet de mens
# die migreert. Het weigert wel als er nog iemand met de oude database verbonden is.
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
werk="$(mktemp -d)"
server_pid=""

zeg() { echo "[pg-migratie] $*"; }
weiger() { echo "[pg-migratie] GEWEIGERD: $1" >&2; exit "${2:-78}"; }

stop_server() {
  [ -n "$server_pid" ] || return 0
  if kill -0 "$server_pid" 2>/dev/null; then
    kill -INT "$server_pid" 2>/dev/null || true   # INT = fast shutdown: netjes, zonder op sessies te wachten
    wait "$server_pid" 2>/dev/null || true
  fi
  server_pid=""
}
opruimen() {
  code=$?
  stop_server
  rm -rf "$werk"
  if [ "$code" -ne 0 ]; then
    echo "[pg-migratie] NIET AFGEROND (code $code). Het oude volume is niet aangeraakt; PostgreSQL 19 start niet zonder markering. Opnieuw draaien is veilig." >&2
  fi
}
trap opruimen EXIT

[ ! -e "$merk" ] || weiger "deze installatie is al gemigreerd ($(head -n 1 "$merk")). PostgreSQL 19 is nu de bron; opnieuw overzetten zou nieuwere gegevens overschrijven."
[ -r "$PGPASSWORD_FILE" ] || weiger "databasegeheim ontbreekt ($PGPASSWORD_FILE)"
PGPASSWORD="$(tr -d '\r\n' < "$PGPASSWORD_FILE")"
export PGUSER PGDATABASE PGPASSWORD

oud() { psql --no-psqlrc --quiet --host="$RTG_PG_OUD_HOST" --dbname="$PGDATABASE" --tuples-only --no-align -v ON_ERROR_STOP=1 "$@"; }
nieuw() { psql --no-psqlrc --quiet --dbname="$PGDATABASE" --tuples-only --no-align -v ON_ERROR_STOP=1 "$@"; }

# ---- 1. De bron: echt 16, bereikbaar, en niemand anders verbonden ----------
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

# Wat een dump met --no-owner niet meeneemt, mag er dan ook niet zijn: extra
# rollen en instellingen per database of rol zouden stil verdwijnen.
rollen="$(oud --command="select string_agg(rolname, ', ' order by rolname) from pg_roles where rolname !~ '^pg_' and rolname <> current_user")"
[ -z "$rollen" ] || weiger "de oude database kent extra rollen ($rollen). Die gaan niet mee met dit pad; zet ze eerst met de hand over of verwijder ze."
instellingen="$(oud --command='select count(*) from pg_db_role_setting')"
[ "$instellingen" = "0" ] || weiger "de oude database heeft $instellingen instelling(en) per database of rol (ALTER DATABASE/ROLE ... SET). Die gaan niet mee met dit pad."

zeg "bron: PostgreSQL $bron_num op $RTG_PG_OUD_HOST, niemand anders verbonden"

# ---- 2. Het doel: PostgreSQL 19 op het nieuwe volume, alleen de eigen socket --
# De entrypoint van het image maakt de gegevensmap aan precies zoals de
# gewone databaseservice dat zou doen (zelfde gebruiker, wachtwoord en
# databasenaam), en voert daarna de server zelf uit: zijn proces-id blijft
# dat van de entrypoint. Daaraan is de echte server te onderscheiden van de
# tijdelijke die tijdens het aanmaken even draait.
# Met het gewone masker: de entrypoint maakt als root de versiemap aan en
# gaat daarna verder als postgres, die er dan wel doorheen moet kunnen.
( umask 022; exec docker-entrypoint.sh postgres -c listen_addresses='' ) > "$werk/server.log" 2>&1 &
server_pid=$!
klaar=0
for _ in $(seq 1 "$RTG_PG_WACHT_SECONDEN"); do
  kill -0 "$server_pid" 2>/dev/null || break
  pidbestand="$(find "$RTG_PG_NIEUW_DIR" -maxdepth 3 -name postmaster.pid 2>/dev/null | head -n 1)"
  if [ -n "$pidbestand" ] && [ "$(head -n 1 "$pidbestand" 2>/dev/null)" = "$server_pid" ] \
     && pg_isready --dbname=postgres >/dev/null 2>&1; then klaar=1; break; fi
  sleep 1
done
if [ "$klaar" != "1" ]; then
  sed 's/^/[pg-migratie]   /' "$werk/server.log" >&2 || true
  weiger "PostgreSQL $RTG_PG_DOEL_MAJOR kwam niet op in het nieuwe volume" 70
fi
doel_num="$(psql --no-psqlrc --dbname=postgres --tuples-only --no-align --command='SHOW server_version_num')"
zeg "doel: PostgreSQL $doel_num op het nieuwe volume, alleen bereikbaar vanuit deze container"

# Het doel is nog nooit in gebruik geweest (er is geen markering), dus wat er
# van een afgebroken poging in staat mag weg.
dropdb --if-exists --force "$PGDATABASE"
createdb "$PGDATABASE"

# ---- 3. Overzetten in een stroom ------------------------------------------
zeg "overzetten ..."
pg_dump --host="$RTG_PG_OUD_HOST" --dbname="$PGDATABASE" --format=custom --no-password \
  | pg_restore --exit-on-error --no-owner --no-privileges --dbname="$PGDATABASE"

# ---- 4. Vergelijken: dezelfde vragen aan beide kanten ----------------------
# Vaste sessie-instellingen, zodat tijd, getallen en bytes aan beide kanten
# hetzelfde worden uitgeschreven; vaste sortering (COLLATE "C"), zodat de
# volgorde niet van de landinstelling van de server afhangt.
vaststellen="set timezone = 'UTC'; set datestyle = 'ISO'; set extra_float_digits = 3; set bytea_output = 'hex'; set intervalstyle = 'postgres';"
som_sql="$vaststellen
select format('select %L || ''|'' || count(*) || ''|'' || coalesce(md5(string_agg(t::text, E''\\n'' order by t::text collate \"C\")), ''leeg'') from %I.%I t',
  schemaname || '.' || tablename, schemaname, tablename)
from pg_tables where schemaname not in ('pg_catalog', 'information_schema') order by schemaname, tablename \\gexec"
# De bouw als FEITEN uit de catalogus (naam, soort, kolommen), niet als
# uitgeschreven definities: die tekst verschilt per versie. PostgreSQL 18 en
# later bewaren NOT NULL bovendien als benoemde beperking (soort n); 16 doet
# dat niet. NOT NULL wordt daarom per kolom vergeleken en soort n blijft hier weg.
buiten="('pg_catalog', 'information_schema', 'pg_toast')"
bouw_sql="$vaststellen
select 'reeks|' || schemaname || '.' || sequencename || '|' || coalesce(last_value::text, 'ongebruikt') from pg_sequences order by 1;
select 'kolom|' || table_schema || '.' || table_name || '.' || column_name || '|' || udt_name || '|' || is_nullable
  from information_schema.columns where table_schema not in $buiten order by 1;
select 'index|' || n.nspname || '.' || c.relname || '|' || t.relname || '|' || i.indisunique::text || '|' || i.indisprimary::text || '|' ||
    (select string_agg(coalesce(a.attname, '(uitdrukking)'), ',' order by k.ord)
       from unnest(i.indkey) with ordinality k(attnum, ord)
       left join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum)
  from pg_index i join pg_class c on c.oid = i.indexrelid join pg_class t on t.oid = i.indrelid
  join pg_namespace n on n.oid = c.relnamespace where n.nspname not in $buiten order by 1;
select 'beperking|' || n.nspname || '.' || coalesce(t.relname, '-') || '.' || c.conname || '|' || c.contype::text || '|' ||
    coalesce((select string_agg(a.attname, ',' order by k.ord)
       from unnest(c.conkey) with ordinality k(attnum, ord)
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum), '')
  from pg_constraint c join pg_namespace n on n.oid = c.connamespace left join pg_class t on t.oid = c.conrelid
  where n.nspname not in $buiten and c.contype <> 'n' order by 1;
select 'uitbreiding|' || extname from pg_extension where extname <> 'plpgsql' order by 1;"

printf '%s\n' "$som_sql" | oud > "$werk/inhoud.oud"
printf '%s\n' "$som_sql" | nieuw > "$werk/inhoud.nieuw"
printf '%s\n' "$bouw_sql" | oud > "$werk/bouw.oud"
printf '%s\n' "$bouw_sql" | nieuw > "$werk/bouw.nieuw"

if ! diff "$werk/inhoud.oud" "$werk/inhoud.nieuw" > "$werk/verschil.inhoud"; then
  sed 's/^/[pg-migratie]   /' "$werk/verschil.inhoud" >&2
  weiger "de inhoud verschilt tussen 16 en 19 (tabel|rijen|som hierboven). Is er tijdens het overzetten nog geschreven?" 65
fi
if ! diff "$werk/bouw.oud" "$werk/bouw.nieuw" > "$werk/verschil.bouw"; then
  sed 's/^/[pg-migratie]   /' "$werk/verschil.bouw" >&2
  weiger "reeksen, kolommen, indexen, beperkingen of uitbreidingen verschillen tussen 16 en 19" 65
fi
[ "$(anderen)" = "0" ] || weiger "tijdens het overzetten heeft iemand met de oude database verbonden; de vergelijking is niet meer te vertrouwen." 65

tabellen="$(wc -l < "$werk/inhoud.oud" | tr -d ' ')"
rijen="$(awk -F'|' '{n += $2} END {print n + 0}' "$werk/inhoud.oud")"
zeg "gelijk aan beide kanten: $tabellen tabel(len), $rijen rij(en), en $(wc -l < "$werk/bouw.oud" | tr -d ' ') feit(en) over reeksen, kolommen, indexen en beperkingen"

# ---- 5. Afronden -----------------------------------------------------------
vacuumdb --analyze-only --dbname="$PGDATABASE" >/dev/null
stop_server
{
  echo "afgerond op $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "van PostgreSQL $bron_num naar $doel_num"
  echo "$tabellen tabellen, $rijen rijen, inhoud per tabel vergeleken"
} > "$merk.tmp"
chmod 0644 "$merk.tmp"
mv "$merk.tmp" "$merk"
sync

zeg "AFGEROND. PostgreSQL 19 heeft de gegevens; het oude volume staat er onaangeroerd naast."
zeg "Daarna: docker compose --profile pg-migratie rm --stop --force postgres16 && docker compose up -d (de live-route doet dit zelf)"
