#!/bin/sh
# Herstelt exact één door backup.sh gemaakte set. Dit script is opzettelijk
# destructief en daarom alleen bereikbaar via het Compose-profiel "ops", met
# twee onderling afhankelijke bevestigingswaarden.
#
# Een hybride set (scripts/docker/backup-envelop.sh) wordt eerst GEKEURD en dan
# pas geopend: de wortel-ID's van de vertrouwenskaart, het sleutelregister, de
# twee handtekeningen onder het manifest en elke byte van elk bestand. Openen
# vraagt de sleutelhouders samen; geen enkele beheerder kan het alleen.
#
# Er is geen stille weg terug naar zwakkere cryptografie. Een set die alleen
# klassiek is versleuteld wordt geweigerd, tenzij dat er met zoveel woorden bij
# staat (RTG_RESTORE_ENVELOP=klassiek).
#
# RTG_RESTORE_MODE=proef zet de set terug in een aparte proefdatabase, meet hoe
# lang dat duurt en ruimt die weer op. De echte database en de datamap blijven
# onaangeroerd. Zo is een herstelproef op echte gegevens veilig te herhalen.
#
# Ook een echt herstel bouwt eerst de hele nieuwe database en de hele nieuwe
# datamap NAAST de bestaande en wisselt pas als alles er staat. Elke uitgang
# voor die wissel laat de bestaande gegevens intact. Code 74 is de enige die
# iets anders zegt: de wissel was begonnen en is niet afgemaakt.
set -eu
umask 077

: "${PGHOST:=postgres}"
: "${PGUSER:=rtg}"
: "${PGDATABASE:=rtg}"
: "${PGPASSWORD_FILE:=/run/secrets/postgres_password}"
: "${RTG_RESTORE_STAMP:=}"
: "${RTG_RESTORE_CONFIRM:=}"
: "${RTG_RESTORE_MODE:=herstel}"
: "${RTG_RESTORE_ENVELOP:=hybride}"
: "${RTG_RESTORE_HOLDERS_DIR:=}"
: "${RTG_RESTORE_WORK_DIR:=}"
: "${RTG_BACKUP_PRIVATE_KEY_FILE:=/run/secrets/backup_private_key}"
: "${RTG_BACKUP_KEM_PRIVATE_KEY_FILE:=}"
: "${RTG_BACKUP_PRIVATE_KEY_PASS_FILE:=}"
: "${RTG_BACKUP_KEYS_DIR:=}"
: "${RTG_BACKUP_ROOT_IDS:=}"
: "${RTG_BACKUP_REGISTER_MIN:=0}"

ENVELOP_ROL=herstel
HIER="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
if [ -r "$HIER/rtg-backup-envelop" ]; then . "$HIER/rtg-backup-envelop"
elif [ -r "$HIER/backup-envelop.sh" ]; then . "$HIER/backup-envelop.sh"
else echo "[herstel] de envelop-bibliotheek ontbreekt naast dit script" >&2; exit 69
fi

case "$RTG_RESTORE_STAMP" in
  ????????T??????Z) ;;
  *) echo "[herstel] RTG_RESTORE_STAMP moet YYYYMMDDTHHMMSSZ zijn" >&2; exit 78 ;;
esac
envelop_is_stempel "$RTG_RESTORE_STAMP" || { echo "[herstel] RTG_RESTORE_STAMP moet YYYYMMDDTHHMMSSZ zijn" >&2; exit 78; }
case "$RTG_RESTORE_MODE" in
  herstel)
    [ "$RTG_RESTORE_CONFIRM" = "HERSTEL-$RTG_RESTORE_STAMP" ] || {
      echo "[herstel] bevestiging ontbreekt; verwacht HERSTEL-$RTG_RESTORE_STAMP" >&2
      exit 78
    }
    ;;
  proef)
    [ "$RTG_RESTORE_CONFIRM" = "PROEF-$RTG_RESTORE_STAMP" ] || {
      echo "[herstel] bevestiging ontbreekt; een herstelproef verwacht PROEF-$RTG_RESTORE_STAMP" >&2
      exit 78
    }
    ;;
  *) echo "[herstel] RTG_RESTORE_MODE moet herstel of proef zijn" >&2; exit 78 ;;
esac
case "$RTG_RESTORE_ENVELOP" in
  hybride|klassiek|geen) ;;
  *) echo "[herstel] RTG_RESTORE_ENVELOP moet hybride, klassiek of geen zijn" >&2; exit 78 ;;
esac
case "$RTG_BACKUP_REGISTER_MIN" in ''|*[!0-9]*) echo "[herstel] RTG_BACKUP_REGISTER_MIN moet een geheel getal zijn" >&2; exit 78 ;; esac
[ -r "$PGPASSWORD_FILE" ] || { echo "[herstel] databasegeheim ontbreekt" >&2; exit 78; }
begin="$(date -u +%s)"

dump="/backups/postgres/$RTG_RESTORE_STAMP.dump"
app="/backups/app/$RTG_RESTORE_STAMP.tar.gz"
som="/backups/$RTG_RESTORE_STAMP.sha256"

# Wat voor set is dit? Dat bepaalt de set zelf niet alleen: wie het manifest en
# de delen weghaalt en er een klassiek bestand voor in de plaats legt, krijgt
# hieronder een weigering en geen herstel.
soort=''
for kandidaat in "/backups/$RTG_RESTORE_STAMP.manifest" "$dump.pq.kem" "$dump.pq.0001"; do
  if [ -e "$kandidaat" ]; then soort=hybride; fi
done
if [ -z "$soort" ]; then
  if [ -r "$dump.cms" ]; then soort=klassiek
  elif [ -r "$dump" ]; then soort=geen
  else echo "[herstel] PostgreSQL-dump ontbreekt: $dump" >&2; exit 66
  fi
fi
if [ "$soort" != "$RTG_RESTORE_ENVELOP" ]; then
  case "$soort" in
    hybride) echo "[herstel] set $RTG_RESTORE_STAMP is een hybride set en wordt niet als '$RTG_RESTORE_ENVELOP' behandeld" >&2 ;;
    klassiek) echo "[herstel] set $RTG_RESTORE_STAMP is alleen klassiek versleuteld (RSA) en draagt geen handtekening; hij wordt niet stilzwijgend teruggezet. Kies dit uitdrukkelijk met RTG_RESTORE_ENVELOP=klassiek." >&2 ;;
    *) echo "[herstel] set $RTG_RESTORE_STAMP is niet versleuteld en draagt geen handtekening; hij wordt niet stilzwijgend teruggezet. Kies dit uitdrukkelijk met RTG_RESTORE_ENVELOP=geen." >&2 ;;
  esac
  exit 78
fi
[ -r "$som" ] || { echo "[herstel] controlesom ontbreekt of is niet leesbaar: $som" >&2; exit 66; }

stage="${RTG_RESTORE_WORK_DIR:-/tmp}/rtg-herstel-$RTG_RESTORE_STAMP"
app_nieuw=/app-data/.rtg-herstel-nieuw
wissel=0
nieuwe_db=''
ruim_op() {
  ro_rc=$?
  trap - EXIT
  if [ "$ro_rc" -ne 0 ]; then
    if [ "$wissel" -eq 1 ]; then
      echo "[herstel] HALVERWEGE AFGEBROKEN: de wissel naar set $RTG_RESTORE_STAMP was begonnen en is niet af. Start de app niet; draai dit herstel opnieuw." >&2
      ro_rc=74
    else
      # Voor de wissel is alles nog naast de bestaande gegevens gebeurd.
      if [ -n "$nieuwe_db" ]; then dropdb --if-exists --force "$nieuwe_db" 2>/dev/null || true; fi
      if [ -d "$app_nieuw" ]; then rm -rf -- "$app_nieuw" || true; fi
    fi
  fi
  # De ontsleutelde dump en het uitgepakte archief zijn klaartekst.
  case "$stage" in */rtg-herstel-????????T??????Z) rm -rf -- "$stage" ;; esac
  envelop_ruim_op
  exit "$ro_rc"
}
trap ruim_op EXIT
trap 'exit 143' HUP INT TERM

houders='-'
# Eerst ALLES valideren en uitpakken; pas daarna raakt dit script de database
# en de datamap aan. De sha256-regels zijn relatief aan /backups, zodat dezelfde
# set ook in de write-once off-site map zelfstandig te verifiëren is.
if [ "$soort" = hybride ]; then
  envelop_openssl_poort soepel
  envelop_werkmap soepel
  if [ -n "$RTG_BACKUP_KEYS_DIR" ]; then
    [ -d "$RTG_BACKUP_KEYS_DIR" ] || envelop_stop 78 "RTG_BACKUP_KEYS_DIR is geen map"
    sleutelmap="$RTG_BACKUP_KEYS_DIR"
  else
    # De set draagt zijn eigen momentopname van de sleutelmap mee. Die is op dit
    # punt nog niet vertrouwd; dat wordt hij pas door de wortel-ID's hieronder.
    sleutelmap="$ENVELOP_WERK/sleutelmap"
    envelop_sleutelmap_uit_tar "/backups/sleutels/$RTG_RESTORE_STAMP.sleutels.tar" "$sleutelmap" ||
      envelop_stop 65 "de momentopname van de sleutelmap in set $RTG_RESTORE_STAMP ontbreekt of bevat iets onverwachts; geef de sleutelmap op met RTG_BACKUP_KEYS_DIR"
  fi
  [ -n "$RTG_BACKUP_ROOT_IDS" ] ||
    envelop_stop 78 "RTG_BACKUP_ROOT_IDS ontbreekt: neem de twee wortel-ID's over van de vertrouwenskaart. Zonder die kaart is niet vast te stellen dat deze set en deze sleutels echt zijn."
  envelop_register_vertrouwd "$sleutelmap" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN" ||
    envelop_stop 65 "het sleutelregister is niet te vertrouwen: $ENVELOP_REDEN"
  envelop_controleer_set /backups "$RTG_RESTORE_STAMP" volledig ||
    envelop_stop 65 "set $RTG_RESTORE_STAMP is afgekeurd: $ENVELOP_REDEN"
  envelop_meld "set $RTG_RESTORE_STAMP is echt en ongeschonden (register $ENVELOP_REGISTER_NR, handtekeningen $ENVELOP_ED_ALG + ML-DSA-87, elke byte gecontroleerd)"

  wz="$RTG_BACKUP_PRIVATE_KEY_PASS_FILE"
  if [ -n "$RTG_RESTORE_HOLDERS_DIR" ]; then
    [ -d "$RTG_RESTORE_HOLDERS_DIR" ] || envelop_stop 78 "RTG_RESTORE_HOLDERS_DIR is geen map"
    pakket="$sleutelmap/pakketten/$ENVELOP_ONTVANGER_PQ"
    [ -r "$pakket/pakket" ] || envelop_stop 66 "er is geen sleutelpakket voor de envelopsleutel van set $RTG_RESTORE_STAMP"
    envelop_pakket_open "$pakket" "$RTG_RESTORE_HOLDERS_DIR" "$ENVELOP_WERK/sleutels" || envelop_stop 78 "$ENVELOP_REDEN"
    klassiek_prive="$ENVELOP_WERK/sleutels/envelop.prive.pem"
    pq_prive="$ENVELOP_WERK/sleutels/envelop.kem.prive.pem"
    houders="$ENVELOP_HOUDERS"
    wz=''
    envelop_meld "het sleutelpakket is geopend door: $houders"
  else
    klassiek_prive="$RTG_BACKUP_PRIVATE_KEY_FILE"
    pq_prive="$RTG_BACKUP_KEM_PRIVATE_KEY_FILE"
    [ -s "$klassiek_prive" ] && [ -n "$pq_prive" ] && [ -s "$pq_prive" ] ||
      envelop_stop 78 "een hybride set vraagt de sleutelhouders (RTG_RESTORE_HOLDERS_DIR) of BEIDE privesleutels (RTG_BACKUP_PRIVATE_KEY_FILE en RTG_BACKUP_KEM_PRIVATE_KEY_FILE); met alleen de klassieke sleutel gaat hij niet open"
  fi
  [ "$(envelop_id_prive "$klassiek_prive" "$wz")" = "$ENVELOP_ONTVANGER_KLASSIEK" ] ||
    envelop_stop 78 "de klassieke privesleutel hoort niet bij set $RTG_RESTORE_STAMP (of de wachtzin klopt niet)"
  [ "$(envelop_id_prive "$pq_prive" "$wz")" = "$ENVELOP_ONTVANGER_PQ" ] ||
    envelop_stop 78 "de post-quantum privesleutel hoort niet bij set $RTG_RESTORE_STAMP (of de wachtzin klopt niet)"

  # De ontsleutelde bestanden zijn zo groot als de set zelf. Past dat niet in
  # de werkmap, dan stopt het hier, voor er iets is aangeraakt.
  mkdir -p "$stage"
  nodig_kb="$(find /backups/postgres /backups/app -maxdepth 1 -type f -name "$RTG_RESTORE_STAMP.*.pq.*" -exec du -k {} + 2>/dev/null | awk '{ n += $1 } END { print int(n) }')"
  vrij_kb="$(df -k "$stage" | awk 'NR == 2 { print int($4) }')"
  case "$nodig_kb:$vrij_kb" in *[!0-9:]*|:*|*:) nodig_kb=0; vrij_kb=1 ;; esac
  [ "$vrij_kb" -gt $((nodig_kb + nodig_kb / 4 + 65536)) ] ||
    envelop_stop 73 "de werkmap $stage heeft $((vrij_kb / 1024)) MiB vrij en deze set vraagt ongeveer $(((nodig_kb + nodig_kb / 4 + 65536) / 1024)) MiB; wijs met RTG_RESTORE_WORK_DIR een map met genoeg ruimte aan (de klaartekst staat daar dan tijdelijk)"
  if ! envelop_is_tmpfs "${RTG_RESTORE_WORK_DIR:-/tmp}"; then
    envelop_waarschuw "de werkmap ${RTG_RESTORE_WORK_DIR:-/tmp} is geen werkgeheugen; de ontsleutelde set staat tijdelijk op die schijf en wordt na afloop verwijderd"
  fi

  ontsleuteld_dump="$stage/database.dump"
  envelop_open_delen "$dump.pq" "$ENVELOP_DB_DELEN" "$klassiek_prive" "$pq_prive" "$ontsleuteld_dump" "$wz" ||
    envelop_stop 65 "de databasedump van $RTG_RESTORE_STAMP gaat niet open; er is niets aangeraakt"
  dump="$ontsleuteld_dump"
  if [ "$ENVELOP_APP_DELEN" -gt 0 ]; then
    ontsleuteld_app="$stage/app.tar.gz"
    envelop_open_delen "$app.pq" "$ENVELOP_APP_DELEN" "$klassiek_prive" "$pq_prive" "$ontsleuteld_app" "$wz" ||
      envelop_stop 65 "het app-archief van $RTG_RESTORE_STAMP gaat niet open; er is niets aangeraakt"
    app="$ontsleuteld_app"
  else
    app="$stage/geen-app-archief"
  fi
  # De privesleutels van de envelop hebben hun werk gedaan.
  envelop_wis "$ENVELOP_WERK/sleutels/envelop.prive.pem" "$ENVELOP_WERK/sleutels/envelop.kem.prive.pem"
else
  if [ "$soort" = klassiek ]; then
    echo "[herstel] waarschuwing: set $RTG_RESTORE_STAMP is alleen klassiek versleuteld en niet ondertekend; herstel op uitdrukkelijk verzoek" >&2
  else
    echo "[herstel] waarschuwing: set $RTG_RESTORE_STAMP is niet versleuteld en niet ondertekend; herstel op uitdrukkelijk verzoek" >&2
  fi
  [ -r "$dump.cms" ] && dump="$dump.cms"
  [ -r "$app.cms" ] && app="$app.cms"
  [ -r "$dump" ] || { echo "[herstel] PostgreSQL-dump ontbreekt: $dump" >&2; exit 66; }
  (cd /backups && sha256sum -c "$(basename "$som")")
  mkdir -p "$stage"
  if [ "${dump##*.}" = "cms" ]; then
    command -v openssl >/dev/null 2>&1 || { echo "[herstel] OpenSSL ontbreekt" >&2; exit 69; }
    [ -r "$RTG_BACKUP_PRIVATE_KEY_FILE" ] || { echo "[herstel] offline back-upprivesleutel ontbreekt" >&2; exit 78; }
    ontsleuteld_dump="$stage/database.dump"
    openssl cms -decrypt -binary -inform DER -in "$dump" -inkey "$RTG_BACKUP_PRIVATE_KEY_FILE" -out "$ontsleuteld_dump"
    dump="$ontsleuteld_dump"
    if [ -r "$app" ]; then
      ontsleuteld_app="$stage/app.tar.gz"
      openssl cms -decrypt -binary -inform DER -in "$app" -inkey "$RTG_BACKUP_PRIVATE_KEY_FILE" -out "$ontsleuteld_app"
      app="$ontsleuteld_app"
    fi
  fi
fi

pg_restore --list "$dump" >/dev/null
uitpak="$stage/app-data"
mkdir -p "$uitpak"
if [ -r "$app" ]; then
  tar -tzf "$app" >/dev/null
  tar -tzf "$app" | while IFS= read -r naam; do
    case "$naam" in /*|../*|*/../*|*/..) echo "[herstel] onveilig pad in app-archief: $naam" >&2; exit 65 ;; esac
  done
  # Controleer typen VOOR extractie. Een symlink die eerst wordt uitgepakt kan
  # anders een later archiefitem buiten de tijdelijke map laten schrijven.
  # Alleen gewone bestanden en mappen horen in een RTG-app-back-up; links,
  # devices, sockets en andere speciale typen worden allemaal geweigerd.
  tar -tvzf "$app" | while IFS= read -r regel; do
    case "$regel" in
      -*) ;;
      d*) ;;
      *) echo "[herstel] onveilig bestandstype in app-archief: ${regel%% *}" >&2; exit 65 ;;
    esac
  done
  tar -xzf "$app" -C "$uitpak"
  # Tweede verdedigingslaag voor tar-varianten met afwijkende lijstuitvoer.
  if find "$uitpak" -type l -print -quit | grep -q .; then
    echo "[herstel] symlinks in app-archief worden geweigerd" >&2
    exit 65
  fi
  [ -f "$uitpak/.complete" ] || { echo "[herstel] app-back-up mist .complete" >&2; exit 65; }
fi

PGPASSWORD="$(tr -d '\r\n' < "$PGPASSWORD_FILE")"
export PGHOST PGUSER PGDATABASE PGPASSWORD
pg_isready -d postgres >/dev/null

# Controleer de echte doelserver vóór dropdb. Een nieuwere client kan een
# geldige dump lezen en toch SQL uitsturen die de oude server niet kent.
client_major="$(pg_restore --version | awk '{split($NF, v, "."); print v[1]}')"
server_versie="$(psql --no-psqlrc --tuples-only --no-align --dbname=postgres --command='SHOW server_version_num')"
case "$client_major:$server_versie" in
  *[!0-9:]*|:*|*:) echo "[herstel] PostgreSQL-versies niet vast te stellen" >&2; exit 78 ;;
esac
server_major="$((server_versie / 10000))"
[ "$client_major" = "$server_major" ] || {
  echo "[herstel] client-major $client_major verschilt van database-major $server_major; bestaande database blijft intact" >&2
  exit 78
}

oude_db="${PGDATABASE}_voor_herstel"
db_bestaat() {
  [ "$(psql --no-psqlrc --tuples-only --no-align --dbname=postgres --command="SELECT count(*) FROM pg_database WHERE datname = '$1'")" = 1 ]
}
hernoem_db() { psql --no-psqlrc --quiet --dbname=postgres --set=ON_ERROR_STOP=1 --command="ALTER DATABASE \"$1\" RENAME TO \"$2\"" >/dev/null; }
if [ "$RTG_RESTORE_MODE" = proef ]; then
  nieuwe_db="${PGDATABASE}_herstelproef"
  echo "[herstel] controles geslaagd; herstelproef van $RTG_RESTORE_STAMP in de aparte database $nieuwe_db (de echte database blijft onaangeroerd)"
else
  nieuwe_db="${PGDATABASE}_herstel_nieuw"
  # Een eerdere, halverwege afgebroken wissel: de database van voor dat herstel
  # staat er nog onder zijn andere naam. Die is dan de bestaande database.
  if ! db_bestaat "$PGDATABASE" && db_bestaat "$oude_db"; then hernoem_db "$oude_db" "$PGDATABASE"; fi
  echo "[herstel] controles geslaagd; herstel $RTG_RESTORE_STAMP start"
fi
dropdb --if-exists --force "$nieuwe_db"
createdb "$nieuwe_db"
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$nieuwe_db" "$dump"
tabellen="$(psql --no-psqlrc --tuples-only --no-align --dbname="$nieuwe_db" \
  --command="SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')")"
database_bytes="$(envelop_bytes "$dump")"
app_bytes=0
if [ -r "$app" ]; then app_bytes="$(envelop_bytes "$app")"; fi

if [ "$RTG_RESTORE_MODE" = proef ]; then
  dropdb --if-exists --force "$nieuwe_db"
else
  # Eerst staat ook de nieuwe datamap compleet op dezelfde schijf; een volle
  # schijf of een leesfout stopt dus hier, met de bestaande gegevens intact.
  rm -rf -- "$app_nieuw"
  if [ -r "$app" ]; then
    mkdir "$app_nieuw"
    cp -a "$uitpak"/. "$app_nieuw"/
    # Wat hieronder blijft staan, wordt ook nooit door de back-up vervangen.
    rm -rf -- "$app_nieuw/backups" "$app_nieuw/tls" "$app_nieuw"/*.key "$app_nieuw"/*.ring
  fi
  dropdb --if-exists --force "$oude_db"

  # De wissel. Vanaf hier is de set leidend; afbreken geeft code 74.
  wissel=1
  if db_bestaat "$PGDATABASE"; then
    psql --no-psqlrc --quiet --dbname=postgres --command="SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$PGDATABASE' AND pid <> pg_backend_pid()" >/dev/null
    # Lukt deze eerste stap niet (een schrijver die meteen terugkomt), dan is er
    # nog niets gewisseld en hoort dat ook zo te heten.
    hernoem_db "$PGDATABASE" "$oude_db" || { wissel=0; echo "[herstel] de bestaande database is nog in gebruik; stop eerst alles wat erin schrijft" >&2; exit 75; }
  fi
  if ! hernoem_db "$nieuwe_db" "$PGDATABASE"; then
    # Alleen de naam is veranderd; zet hem terug en er is niets gebeurd.
    if db_bestaat "$oude_db" && hernoem_db "$oude_db" "$PGDATABASE"; then wissel=0; fi
    echo "[herstel] de nieuwe database is niet op zijn plek te zetten" >&2
    exit 70
  fi
  if [ -d "$app_nieuw" ]; then
    # De back-up bevat alleen expliciet toegestane runtimebestanden en -mappen.
    # De map backups blijft staan; zo wist herstel nooit zijn eigen bron.
    # Sleutelmateriaal blijft ook staan: de sleutels van de app zitten met opzet
    # NIET in de back-up (PRODUCTION.md), dus wie ze hier wist, zet gegevens terug
    # die daarna niemand meer kan ontsleutelen.
    find /app-data -mindepth 1 -maxdepth 1 ! -name backups ! -name '*.key' ! -name '*.ring' ! -name tls ! -name "$(basename "$app_nieuw")" -exec rm -rf -- {} +
    find "$app_nieuw" -mindepth 1 -maxdepth 1 -exec mv -f -- {} /app-data/ \;
    rmdir "$app_nieuw"
  fi
  wissel=0
  dropdb --if-exists --force "$oude_db" || envelop_waarschuw "de database van voor het herstel staat er nog als $oude_db; verwijder hem met dropdb"
fi

# Een regel die een mens kan lezen en een script kan uitlezen: dit is de
# gemeten hersteltijd (RTO) van deze set op deze machine.
echo "[herstel] verslag: stempel=$RTG_RESTORE_STAMP wijze=$RTG_RESTORE_MODE envelop=$soort duur-seconden=$(($(date -u +%s) - begin)) database-bytes=$database_bytes app-bytes=$app_bytes tabellen=$tabellen sleutelhouders=$houders"
if [ "$RTG_RESTORE_MODE" = proef ]; then
  echo "[herstel] proef geslaagd: $RTG_RESTORE_STAMP is terug te zetten; er is niets overschreven"
else
  echo "[herstel] compleet: $RTG_RESTORE_STAMP; start de app en controleer /api/ready, inloggen en een echte naam"
fi
