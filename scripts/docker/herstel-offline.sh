#!/bin/sh
# HERSTEL ZONDER RTG. Dit script zit in de herstelkit en draait op een vreemde
# Linux-machine: zonder internet, zonder Docker, zonder pakketregister en zonder
# iets van RTG behalve de kit zelf. OpenSSL en PostgreSQL komen uit de kit.
#
#   sh herstel-offline.sh controleer --wortel ID:ID
#       Rekent de kit na tegen de vertrouwenskaart. Verandert niets en vraagt
#       geen beheerdersrechten; wel OpenSSL 3.0 of nieuwer op deze machine.
#
#   sudo sh herstel-offline.sh keur --wortel ID:ID --backup MAP --uit MAP
#       Zegt welke back-ups op een schijf echt en heel zijn. Vraagt geen
#       sleutelhouders en opent niets.
#
#   sudo sh herstel-offline.sh proef [STEMPEL] --wortel ID:ID --backup MAP --houders MAP --uit MAP
#       Zet een back-up echt terug, meet hoe lang dat duurt en gooit het
#       resultaat weer weg. Alleen het verslag blijft over.
#
#   sudo sh herstel-offline.sh herstel [STEMPEL] ... --sleutelset MAP
#       Hetzelfde, maar het resultaat blijft in de map van --uit staan: postgres/
#       (een gewone datamap van PostgreSQL), app/ en motor/.
#
#   sudo sh herstel-offline.sh kijk --wortel ID:ID --uit MAP
#       Opent de teruggezette database met psql, alleen-lezen, of voert uit wat
#       er op de standaardinvoer binnenkomt.
#
#   sudo sh herstel-offline.sh exporteer --wortel ID:ID --uit MAP
#       Maakt van de teruggezette database een exportbestand (rtg.dump in de map
#       van --uit), leest het terug en telt na of alle rijen erin zitten.
#
#   sudo sh herstel-offline.sh geheimen --wortel ID:ID --sleutelset MAP --houders MAP --uit MAP
#       Pakt de instellingen en geheimen van de server uit. Alleen nodig om RTG
#       zelf weer te laten draaien, niet om de gegevens terug te halen.
#
#   --wortel ID:ID       de twee wortel-ID's van de vertrouwenskaart
#   --register GETAL     het minimale registernummer van de vertrouwenskaart
#   --backup MAP         de back-up: de map van de server, of een off-site kopie
#   --houders MAP        de map waar de mappen van de aanwezige houders in staan
#   --sleutelset MAP     de sleutelset; zonder die set is een deel van de inhoud
#                        niet te lezen. --zonder-sleutelset zegt dat dat mag.
#   --sleutelmap MAP     een nieuwere sleutelmap dan die in de kit, bijvoorbeeld
#                        na een wissel van sleutelhouders
#   --klassiek BESTAND   de offline RSA-sleutel, voor een back-up van voor de
#                        hybride envelop; zo'n back-up heeft geen handtekening
#   --uit MAP            een lege map op een schijf met genoeg ruimte
#   --nagerekend SHA256  alleen als deze machine geen OpenSSL heeft: het getal
#                        dat "controleer" op een andere machine afdrukte
#
# WAT DIT SCRIPT NIET KAN BEWIJZEN: dat het zelf echt is. Een vervalste kit
# brengt een vervalst script mee. Reken de kit daarom eerst MET DE HAND na, met
# de drie regels op de vertrouwenskaart. Die kaart komt niet uit de kit.
set -eu
umask 077

KIT="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
stop() { s_code="$1"; shift; echo "[herstelkit] $*" >&2; exit "$s_code"; }
# Bij "kijk" is de uitvoer die van de database, zodat hij naar een bestand kan.
meld() { if [ "${opdracht:-}" = kijk ]; then echo "[herstelkit] $*" >&2; else echo "[herstelkit] $*"; fi; }
veld() { sed -n "s/^$2=//p" "$1" | sed -n 1p; }
# Een stempel is UTC, en de eigenaar kijkt op een Nederlandse klok.
nl_tijd() {
  nt_s="$(date -u -d "$(printf '%s\n' "$1" | sed 's/^\(....\)\(..\)\(..\)T\(..\)\(..\)\(..\)Z$/\1-\2-\3 \4:\5:\6/')" +%s 2>/dev/null)" || return 0
  TZ='CET-1CEST,M3.5.0,M10.5.0/3' date -d "@$nt_s" '+%d-%m-%Y %H:%M:%S Nederlandse tijd' 2>/dev/null || true
}
som() { sha256sum "$1" | cut -d' ' -f1; }

# ---------------------------------------------------------------------------
# DE AFGESCHERMDE RUIMTE. Alles hieronder gebeurt in een eigen naamruimte: geen
# netwerk, eigen koppelingen, eigen processen. Zodra het klaar is, is er van die
# ruimte op deze machine niets meer over dan wat in --uit is geschreven.
koppel() {
  mkdir -p "$HK_RUIMTE$2"
  mount --bind "$1" "$HK_RUIMTE$2" || stop 70 "$1 is niet te koppelen"
  [ "${3:-}" = ro ] || return 0
  mount -o remount,ro,bind "$HK_RUIMTE$2" 2>/dev/null || true
  # De back-up mag door een herstel nooit kunnen veranderen. Niet aannemen: nalezen.
  awk -v d="$HK_RUIMTE$2" '$2 == d { o = $4 } END { exit (o ~ /^ro(,|$)/) ? 0 : 1 }' /proc/mounts ||
    stop 70 "$1 is op deze machine niet alleen-lezen te koppelen"
}

if [ "${1:-}" = __ruimte ]; then
  mount --make-rprivate / 2>/dev/null || true
  mount -t proc proc "$HK_RUIMTE/proc"
  mount -t tmpfs -o mode=755 tmpfs "$HK_RUIMTE/dev"
  for apparaat in null zero full random urandom tty; do
    [ -e "/dev/$apparaat" ] || continue
    true > "$HK_RUIMTE/dev/$apparaat"
    mount --bind "/dev/$apparaat" "$HK_RUIMTE/dev/$apparaat"
  done
  # Geheimen en klaartekst van sleutels bestaan alleen in werkgeheugen.
  mkdir "$HK_RUIMTE/dev/shm"
  mount -t tmpfs -o mode=1777 tmpfs "$HK_RUIMTE/dev/shm"
  mount -t tmpfs -o mode=1777,size=512m tmpfs "$HK_RUIMTE/tmp"
  mount -t tmpfs -o mode=755 tmpfs "$HK_RUIMTE/run"
  koppel "$KIT" /kit ro
  koppel "$HK_UIT" /uit
  if [ -n "$HK_BACKUP" ]; then koppel "$HK_BACKUP" /backups ro; fi
  # Elke houder komt met zijn eigen medium, en dat is vaak een eigen koppeling
  # onder deze map. Die gaat niet mee met de map erboven; daarom een voor een.
  if [ -n "$HK_HOUDERS" ]; then
    teller=0
    for houder in "$HK_HOUDERS"/*/; do
      [ -f "${houder}houder.cert.pem" ] || continue
      teller=$((teller + 1)); koppel "${houder%/}" "/houders/$teller" ro
    done
  fi
  if [ -n "$HK_SLEUTELSET" ]; then koppel "$HK_SLEUTELSET" /sleutelset ro; fi
  if [ -n "$HK_SLEUTELMAP" ]; then koppel "$HK_SLEUTELMAP" /sleutelmap ro; fi
  if [ -n "$HK_KLASSIEK" ]; then cat "$HK_KLASSIEK" > "$HK_RUIMTE/run/klassiek.pem"; fi
  case "$HK_OPDRACHT" in keur|geheimen) ;; *) koppel "$HK_UIT/postgres" /var/lib/postgresql/data ;; esac
  case "$HK_OPDRACHT" in proef|herstel)
    koppel "$HK_UIT/app" /app-data
    koppel "$HK_UIT/motor" /motor-data ;;
  esac
  exec chroot "$HK_RUIMTE" /usr/bin/env -i PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    HOME=/root LANG=en_US.utf8 TERM="${TERM:-dumb}" HK_OPDRACHT="$HK_OPDRACHT" HK_WORTEL="$HK_WORTEL" HK_REGISTER="$HK_REGISTER" \
    HK_STEMPEL="$HK_STEMPEL" HK_SLEUTELSET="$HK_SLEUTELSET" HK_KLASSIEK="$HK_KLASSIEK" HK_ZONDER_SLEUTELSET="$HK_ZONDER_SLEUTELSET" \
    /bin/sh /kit/herstel-offline.sh __binnen
fi

# Het nieuwste ECHTE sleutelregister telt: dat van de back-up, van de sleutelset,
# van de kit, of een dat er apart bij is gegeven. Het nieuwste kent de
# intrekkingen en de sleutelhouders van nu, en de oude sleutels blijven erin
# staan. Een register dat de wortel niet heeft ondertekend doet niet mee, welk
# nummer er ook op staat: anders maakt een kapot bestand elke back-up onbruikbaar.
kies_register() {
  for bron in /kit/sleutelmap /sleutelmap /sleutelset/sleutelmap.tar /backups/sleutels/"$HK_STEMPEL"*.sleutels.tar /backups/*/sleutels/*.sleutels.tar; do
    if [ -r "$bron/sleutelregister" ]; then nummer="$(veld "$bron/sleutelregister" volgnummer)"
    elif [ -f "$bron" ]; then nummer="$(tar -xOf "$bron" sleutelregister 2>/dev/null | sed -n 's/^volgnummer=//p' | sed -n 1p)"
    else continue; fi
    case "$nummer" in ''|*[!0-9]*|??????????*) continue ;; esac
    printf '%s %s\n' "$nummer" "$bron"
  done | sort -rn > /run/registers
  (
    ENVELOP_ROL=herstelkit; . /usr/local/bin/rtg-backup-envelop; envelop_werkmap soepel
    trap envelop_ruim_op EXIT
    while read -r nummer bron; do
      if [ -f "$bron" ]; then
        rm -rf /run/sleutelregister
        envelop_sleutelmap_uit_tar "$bron" /run/sleutelregister 2>/dev/null || continue
        bron=/run/sleutelregister
      fi
      if envelop_register_vertrouwd "$bron" "$HK_WORTEL" "$HK_REGISTER"; then printf '%s\n' "$bron" > /run/register-keuze; exit 0; fi
    done < /run/registers
    envelop_stop 65 "er is geen sleutelregister dat de wortel van uw kaart heeft ondertekend en dat minstens nummer $HK_REGISTER heeft. Is de kaart nieuwer dan de kit, geef dan de nieuwste sleutelmap mee met --sleutelmap."
  ) || exit $?
  RTG_BACKUP_KEYS_DIR="$(cat /run/register-keuze)"
  export RTG_BACKUP_KEYS_DIR
}

# Het aantal rijen van elke gewone tabel in database $1: "schema.tabel|aantal".
rijen_van() { (. /usr/local/bin/rtg-backup-envelop; envelop_rijen_sql) | psql -X -q -At -v ON_ERROR_STOP=1 -d "$1"; }

# Een export die niemand heeft teruggelezen kan leeg zijn, en dat blijkt pas als
# de herstelmachine al is gewist. Daarom gaat hij hier een tweede database in.
exporteer() {
  dropdb --if-exists rtg_exporttoets 2>/dev/null || true
  mkdir -p /uit/.werk
  pg_dump -Fc -f /uit/.werk/rtg.dump rtg || stop 70 "pg_dump kan de database niet uitschrijven"
  createdb rtg_exporttoets
  pg_restore --exit-on-error --no-owner --no-privileges -d rtg_exporttoets /uit/.werk/rtg.dump || stop 70 "het exportbestand is niet terug te lezen"
  rijen_van rtg > /tmp/rijen.database || stop 70 "de rijen van de database zijn niet te tellen"
  rijen_van rtg_exporttoets > /tmp/rijen.export || stop 70 "de rijen van de export zijn niet te tellen"
  cmp -s /tmp/rijen.database /tmp/rijen.export || stop 70 "in het exportbestand zitten niet dezelfde aantallen rijen als in de database"
  meld "rijen per tabel, in de database en in de export gelijk:"
  sed 's/^\(.*\)|\([0-9]*\)$/[herstelkit]   \1: \2/' /tmp/rijen.database
  meld "uitbreidingen die een andere PostgreSQL ook moet hebben: $(psql -X -At -d rtg -c "SELECT coalesce(string_agg(extname, ', ' ORDER BY extname), 'geen') FROM pg_extension WHERE extname <> 'plpgsql'")"
}

if [ "${1:-}" = __binnen ]; then
  RTG_BACKUP_ROOT_IDS="$HK_WORTEL"; RTG_BACKUP_REGISTER_MIN="$HK_REGISTER"
  export RTG_BACKUP_ROOT_IDS RTG_BACKUP_REGISTER_MIN
  # Bewijzen dat er niets van buiten nodig is, en het niet alleen beloven.
  andere="$(awk -F: 'NR > 2 { gsub(/ /, "", $1); if ($1 != "lo") print $1 }' /proc/net/dev | sed -n 1p)"
  [ -z "$andere" ] || stop 70 "de afgeschermde ruimte heeft toch een netwerk ($andere)"
  # De post-quantumhelft van de handtekening onder de kit, met de OpenSSL uit de
  # kit. Dat mag nu pas: de klassieke helft klopte al voordat er iets uit de kit
  # draaide. Het minimale registernummer geldt voor het register dat straks telt.
  RTG_BACKUP_REGISTER_MIN=0 rtg-backup-controle kit /kit >&2
  kies_register

  if [ "$HK_OPDRACHT" = keur ]; then
    k_code=0
    rtg-backup-controle sets /backups || k_code=$?
    # Het logboek van de server: er kan geen stuk uit zijn gehaald of veranderd.
    if ls /backups/uitvoeringen/*.uitvoering >/dev/null 2>&1; then rtg-backup-controle keten /backups || k_code=$?; fi
    exit "$k_code"
  fi

  if [ "$HK_OPDRACHT" = geheimen ]; then
    mkdir /uit/geheimen
    rtg-backup-sleutel sleutelset-open /sleutelset /houders /uit/geheimen || { g_code=$?; rm -rf /uit/geheimen; exit "$g_code"; }
    exit 0
  fi

  PGDATA=/var/lib/postgresql/data; PGHOST=/run/postgresql; PGUSER=rtg
  export PGDATA PGHOST PGUSER
  install -d -m 0755 -o postgres -g postgres /run/postgresql
  # PostgreSQL weigert als root te draaien. Elk argument gaat ongewijzigd door.
  als_postgres() { su -s /bin/sh -c 'exec "$0" "$@"' -- postgres "$@"; }
  database_aan() {
    als_postgres pg_ctl -w -t 120 -l /tmp/postgres.log -o "-c listen_addresses= -c unix_socket_directories=/run/postgresql" start >/dev/null ||
      { tail -n 20 /tmp/postgres.log >&2; stop 70 "PostgreSQL uit de kit start niet"; }
  }
  database_uit() { als_postgres pg_ctl -m fast -w -t 120 stop >/dev/null 2>&1 || true; }
  trap database_uit EXIT
  trap 'exit 143' HUP INT TERM

  if [ "$HK_OPDRACHT" = exporteer ]; then
    trap 'dropdb --if-exists rtg_exporttoets 2>/dev/null || true; database_uit' EXIT
    database_aan
    exporteer
    exit 0
  fi
  if [ "$HK_OPDRACHT" = kijk ]; then
    database_aan
    # Wie alleen komt kijken, kan met een tikfout niets veranderen.
    PGOPTIONS='-c default_transaction_read_only=on'; export PGOPTIONS
    if [ -t 0 ]; then
      meld "u kijkt in de teruggezette database, alleen-lezen; \\dt+ toont de tabellen, \\q stopt"
      psql -X -d rtg || true
    else
      psql -X -d rtg -At -v ON_ERROR_STOP=1
    fi
    exit 0
  fi

  # Een oudere PostgreSQL leest een nieuwere dump niet. Beter dat nu zeggen dan
  # na het openen van de back-up. Het manifest is hier nog niet nagerekend; meer
  # dan weigeren kan een vervalste regel dus niet bereiken.
  van="$(sed -n 's/^pg-dump=.*PostgreSQL) \([0-9]\{1,4\}\).*$/\1/p' "/backups/$HK_STEMPEL.manifest" 2>/dev/null | sed -n 1p)"
  heeft="$(pg_restore --version | awk '{ split($NF, v, "."); print v[1] }')"
  if [ -n "$van" ] && [ "$van" -gt "$heeft" ]; then
    stop 69 "deze back-up komt uit PostgreSQL $van en deze kit heeft PostgreSQL $heeft. Gebruik de herstelkit uit de tijd van de back-up."
  fi

  chown -R postgres:postgres "$PGDATA"; chmod 0700 "$PGDATA"
  als_postgres initdb -U rtg --auth-local=trust --auth-host=scram-sha-256 -E UTF8 >/tmp/initdb.log 2>&1 ||
    { tail -n 20 /tmp/initdb.log >&2; stop 70 "PostgreSQL uit de kit kan geen nieuwe datamap maken"; }
  database_aan
  createdb rtg
  # Alleen de eigen, lokale verbinding is toegelaten; er hoort geen wachtwoord bij.
  true > /run/geen-wachtwoord
  if [ "$HK_OPDRACHT" = proef ]; then RTG_RESTORE_MODE=proef; RTG_RESTORE_CONFIRM="PROEF-$HK_STEMPEL"
  else RTG_RESTORE_MODE=herstel; RTG_RESTORE_CONFIRM="HERSTEL-$HK_STEMPEL"; fi
  RTG_RESTORE_STAMP="$HK_STEMPEL"; RTG_BACKUP_MOTOR_DIR=/motor-data
  RTG_RESTORE_WORK_DIR=/uit/.werk; PGPASSWORD_FILE=/run/geen-wachtwoord; PGDATABASE=rtg
  export RTG_RESTORE_MODE RTG_RESTORE_CONFIRM RTG_RESTORE_STAMP RTG_BACKUP_MOTOR_DIR RTG_RESTORE_WORK_DIR PGPASSWORD_FILE PGDATABASE
  if [ -n "$HK_KLASSIEK" ]; then
    RTG_RESTORE_ENVELOP=klassiek; RTG_BACKUP_PRIVATE_KEY_FILE=/run/klassiek.pem
    export RTG_RESTORE_ENVELOP RTG_BACKUP_PRIVATE_KEY_FILE
  else
    RTG_RESTORE_HOLDERS_DIR=/houders; export RTG_RESTORE_HOLDERS_DIR
  fi
  if [ -n "$HK_SLEUTELSET" ]; then RTG_RESTORE_SLEUTELSET_DIR=/sleutelset; export RTG_RESTORE_SLEUTELSET_DIR; fi
  if [ "$HK_ZONDER_SLEUTELSET" = 1 ]; then RTG_RESTORE_SLEUTELS=behoud; export RTG_RESTORE_SLEUTELS; fi
  mkdir -p /uit/.werk
  rtg-herstel || exit $?
  # Zo verwachten de containers van RTG het: de app en de motor draaien als 1000.
  if [ "$HK_OPDRACHT" = herstel ]; then chown -R 1000:1000 /app-data /motor-data; fi
  exit 0
fi

# ---------------------------------------------------------------------------
# HIER BEGINT HET VOOR WIE HET AANROEPT.
opdracht="${1:-}"
case "$opdracht" in
  controleer|keur|proef|herstel|kijk|exporteer|geheimen) shift ;;
  *) awk 'NR > 1 { if (!/^#/) exit; sub(/^# ?/, ""); print }' "$0"; exit 64 ;;
esac
WORTEL=''; REGISTER=0; BACKUP=''; HOUDERS=''; SLEUTELSET=''; SLEUTELMAP=''; KLASSIEK=''; UIT=''; NAGEREKEND=''; STEMPEL=''; ZONDER_SLEUTELSET=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --zonder-sleutelset) ZONDER_SLEUTELSET=1; shift; continue ;;
    [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z) STEMPEL="$1"; shift; continue ;;
  esac
  [ "$#" -ge 2 ] || stop 64 "$1 is geen bekende optie of mist zijn waarde; zie LEESMIJ.md"
  case "$1" in
    --wortel) WORTEL="$2" ;;
    --register) REGISTER="$2" ;;
    --backup) BACKUP="$2" ;;
    --houders) HOUDERS="$2" ;;
    --sleutelset) SLEUTELSET="$2" ;;
    --sleutelmap) SLEUTELMAP="$2" ;;
    --klassiek) KLASSIEK="$2" ;;
    --uit) UIT="$2" ;;
    --nagerekend) NAGEREKEND="$2" ;;
    *) stop 64 "$1 is geen bekende optie; zie LEESMIJ.md" ;;
  esac
  shift 2
done

begin="$(date -u +%s)"
printf '%s\n' "$WORTEL" | grep -Eqx '[0-9a-f]{64}:[0-9a-f]{64}' ||
  stop 78 "geef --wortel met de twee wortel-ID's van de vertrouwenskaart: 64 tekens, een dubbele punt, 64 tekens. De kaart zit met opzet niet in de kit."
case "$REGISTER" in ''|*[!0-9]*) stop 78 "--register moet het minimale registernummer van de vertrouwenskaart zijn" ;; esac
TIJDELIJK="$(mktemp -d)"
trap 'rm -rf -- "$TIJDELIJK"' EXIT
trap 'exit 143' HUP INT TERM

# 1. IS DE KIT ECHT? Alles hier gebeurt met gereedschap van DEZE machine; uit de
#    kit is nog niets uitgevoerd behalve dit script.
manifest="$KIT/KIT.manifest"
[ -r "$manifest" ] && [ "$(sed -n 1p "$manifest")" = 'RTG-HERSTELKIT 1' ] || stop 66 "naast dit script staat geen KIT.manifest van een herstelkit"
if [ -n "$NAGEREKEND" ]; then
  [ "$(som "$manifest")" = "$NAGEREKEND" ] ||
    stop 65 "KIT.manifest is niet het bestand dat op de andere machine is nagerekend. GEBRUIK DEZE KIT NIET."
  meld "KIT.manifest is het bestand dat u op een andere machine hebt nagerekend"
else
  versie="$(openssl version 2>/dev/null || true)"
  case "$versie" in
    'OpenSSL '[3-9].*|'OpenSSL '[1-9][0-9].*) ;;
    *) stop 69 "deze machine heeft geen OpenSSL 3.0 of nieuwer (gevonden: ${versie:-niets}). Draai 'sh herstel-offline.sh controleer' op een andere machine en geef het getal dat daar uitkomt hier op met --nagerekend." ;;
  esac
  [ "$(openssl pkey -pubin -in "$KIT/sleutelmap/wortel.ed25519.pub" -outform DER 2>/dev/null | sha256sum | cut -d' ' -f1)" = "${WORTEL%%:*}" ] ||
    stop 65 "de wortelsleutel in deze kit is NIET die van uw vertrouwenskaart. GEBRUIK DEZE KIT NIET."
  [ -r "$manifest.sig.ed25519" ] || stop 65 "deze kit is nooit ondertekend. GEBRUIK DEZE KIT NIET."
  openssl pkeyutl -verify -pubin -inkey "$KIT/sleutelmap/wortel.ed25519.pub" -rawin -in "$manifest" -sigfile "$manifest.sig.ed25519" >/dev/null 2>&1 ||
    stop 65 "de handtekening onder KIT.manifest klopt niet. GEBRUIK DEZE KIT NIET."
fi
sed -n 's/^bestand=\([0-9a-f]\{64\}\) \(.*\)$/\1  \2/p' "$manifest" > "$TIJDELIJK/lijst"
[ -s "$TIJDELIJK/lijst" ] || stop 65 "KIT.manifest noemt geen bestanden"
if grep -Eq '  (/|.*\.\.)' "$TIJDELIJK/lijst"; then stop 65 "KIT.manifest noemt een pad buiten de kit"; fi
if ! (cd "$KIT" && sha256sum -c "$TIJDELIJK/lijst") > "$TIJDELIJK/uitslag" 2>/dev/null; then
  stop 65 "de kit is beschadigd of gewijzigd bij $(grep -v ': OK$' "$TIJDELIJK/uitslag" | sed -n 1p | cut -d: -f1). GEBRUIK DEZE KIT NIET."
fi
{ sed 's/^[0-9a-f]\{64\}  //' "$TIJDELIJK/lijst"; printf '%s\n' KIT.manifest KIT.manifest.sig.ed25519 KIT.manifest.sig.slhdsa256s; } > "$TIJDELIJK/namen"
vreemd="$(cd "$KIT" && find . ! -type d | sed 's|^\./||' | grep -vxF -f "$TIJDELIJK/namen" | sed -n 1p || true)"
[ -z "$vreemd" ] || stop 65 "de kit bevat iets dat niemand heeft ondertekend: $vreemd. GEBRUIK DEZE KIT NIET."
meld "kit $(veld "$manifest" kit): $(wc -l < "$TIJDELIJK/lijst" | tr -d ' ') bestanden kloppen met het ondertekende manifest"
if [ "$opdracht" = controleer ]; then
  [ -n "$NAGEREKEND" ] || meld "ondertekend door de wortel van uw vertrouwenskaart (Ed25519)"
  for pakket in "$KIT"/sleutelmap/pakketten/*/pakket; do
    [ -r "$pakket" ] || continue
    meld "een back-up gaat open met $(veld "$pakket" nodig) van deze sleutelhouders: $(sed -n 's/^houder=[0-9]* \([^ ]*\) .*/\1/p' "$pakket" | tr '\n' ' ')"
  done | sort -u
  meld "de post-quantumhandtekening (SLH-DSA) controleren 'proef' en 'herstel' vanzelf, met de OpenSSL uit de kit"
  meld "herstelt u op een andere machine, dan hoort daar achter elke opdracht: --nagerekend $(som "$manifest")"
  meld "dat getal is de uitkomst van 'sha256sum KIT.manifest'; het moet op beide machines hetzelfde zijn"
  exit 0
fi

# 2. KAN HET OP DEZE MACHINE?
[ "$(uname -s)" = Linux ] || stop 69 "dit werkt alleen op Linux"
[ "$(id -u)" -eq 0 ] || stop 77 "'$opdracht' vraagt beheerdersrechten; zet er sudo voor"
[ "$(uname -m)" = "$(veld "$manifest" architectuur)" ] ||
  stop 69 "deze kit is voor $(veld "$manifest" architectuur) en deze machine is $(uname -m)"
for gereedschap in unshare mount chroot tar gzip awk find tee; do
  command -v "$gereedschap" >/dev/null 2>&1 || stop 69 "op deze machine ontbreekt $gereedschap"
done
absoluut() {
  [ -n "$2" ] || stop 78 "geef $1 op; zie LEESMIJ.md"
  [ -d "$2" ] && ls "$2" >/dev/null 2>&1 || stop 66 "$1: $2 is geen leesbare map"
  (CDPATH='' cd -- "$2" && pwd -P)
}
# Zowel de naam die u typt als de plek waar die echt naar wijst.
uit_naam() {
  case "$UIT" in
    '') stop 78 "geef --uit op: een lege map op een schijf met genoeg ruimte" ;;
    *[!A-Za-z0-9/._-]*) stop 78 "--uit mag alleen letters, cijfers, / . _ en - bevatten, en dit is $UIT" ;;
  esac
}
uit_naam
# "kijk" en "exporteer" werken op wat "herstel" heeft achtergelaten.
case "$opdracht" in kijk|exporteer) na_herstel=1 ;; *) na_herstel=0; mkdir -p "$UIT" ;; esac
UIT="$(absoluut --uit "$UIT")"; uit_naam
oudere=''
if [ "$na_herstel" = 1 ]; then
  [ -f "$UIT/postgres/PG_VERSION" ] || stop 66 "$UIT bevat geen teruggezette database; doe eerst 'herstel'"
  [ "$opdracht" = kijk ] || [ ! -e "$UIT/rtg.dump" ] || stop 73 "$UIT/rtg.dump bestaat al; verplaats dat bestand eerst"
  BACKUP=''; HOUDERS=''; SLEUTELSET=''; SLEUTELMAP=''; KLASSIEK=''
else
  [ -z "$(ls -A "$UIT")" ] || stop 73 "$UIT is niet leeg; geef een lege map"
  if [ "$opdracht" = keur ]; then
    HOUDERS=''; SLEUTELSET=''; KLASSIEK=''
  elif [ -n "$KLASSIEK" ]; then
    [ "$opdracht" != geheimen ] && [ -f "$KLASSIEK" ] && [ -r "$KLASSIEK" ] ||
      stop 66 "--klassiek: $KLASSIEK is geen leesbaar bestand, of past niet bij '$opdracht'"
    HOUDERS=''; SLEUTELSET=''
  else
    HOUDERS="$(absoluut --houders "$HOUDERS")"
    ls "$HOUDERS"/*/houder.cert.pem >/dev/null 2>&1 ||
      stop 78 "in $HOUDERS staat geen map van een sleutelhouder. Geef de map waar hun mappen in staan; elk daarvan bevat onder meer houder.cert.pem."
  fi
  if [ -n "$SLEUTELSET" ] || [ "$opdracht" = geheimen ]; then SLEUTELSET="$(absoluut --sleutelset "$SLEUTELSET")"; fi
  if [ -n "$SLEUTELMAP" ]; then SLEUTELMAP="$(absoluut --sleutelmap "$SLEUTELMAP")"; fi
  if [ "$opdracht" = geheimen ]; then BACKUP=''; else BACKUP="$(absoluut --backup "$BACKUP")"; fi
  if [ "$opdracht" = herstel ] && [ -z "$SLEUTELSET$KLASSIEK" ] && [ "$ZONDER_SLEUTELSET" = 0 ]; then
    stop 78 "geef --sleutelset op. Zonder de sleutelset is een deel van de inhoud daarna niet te lezen; is dat de bedoeling, zeg dat dan met --zonder-sleutelset."
  fi
  for bron in "$KIT" "$BACKUP" "$HOUDERS" "$SLEUTELSET"; do
    [ -n "$bron" ] || continue
    case "$UIT/" in "$bron"/*) stop 78 "--uit ligt in $bron; kies een plek daarbuiten" ;; esac
  done
fi
if [ -n "$BACKUP" ]; then
  # De map van de server heeft de manifesten bovenin, een off-site kopie heeft
  # een map per back-up. Een klassieke back-up heeft alleen een controlesomlijst.
  if [ -n "$KLASSIEK" ] || [ "$opdracht" = keur ]; then soort=sha256; else soort=manifest; fi
  (cd "$BACKUP" && find . -maxdepth 2 -name "*.$soort") |
    sed -n "s|^\./\(.*/\)\{0,1\}\([0-9]\{8\}T[0-9]\{6\}Z\)\.$soort\$|\2 \1|p" | sort -r > "$TIJDELIJK/sets"
  [ -s "$TIJDELIJK/sets" ] || stop 66 "in $BACKUP staat geen back-up (een bestand dat eindigt op .$soort)"
  nieuwste="$(sed -n '1s/ .*//p' "$TIJDELIJK/sets")"
  # Wat de server zelf voor het laatst goed noemde. Dit briefje is niet
  # ondertekend; het is een reden om verder te zoeken en geen bewijs.
  gemeld="$(sed -n 's/^laatste-geslaagd=\([0-9]\{8\}T[0-9]\{6\}Z\)$/\1/p' "$BACKUP/rtg-backup.stand" 2>/dev/null | sed -n 1p)"
  if [ -n "$gemeld" ] && [ "$(printf '%s\n%s\n' "$gemeld" "$nieuwste" | sort | tail -n 1)" != "$nieuwste" ]; then
    meld "LET OP: de server maakte na $nieuwste nog een back-up, $gemeld, en die staat niet op deze schijf. Zoek hem op de andere locatie."
  fi
  if [ "$opdracht" = keur ]; then STEMPEL=''
  else
    [ -n "$STEMPEL" ] || STEMPEL="$nieuwste"
    grep -q "^$STEMPEL " "$TIJDELIJK/sets" ||
      stop 66 "back-up $STEMPEL staat niet in $BACKUP. Wel: $(cut -d' ' -f1 "$TIJDELIJK/sets" | sort -ru | head -n 10 | tr '\n' ' ')"
    submap="$(sed -n "s/^$STEMPEL //p" "$TIJDELIJK/sets" | sed -n 1p)"
    [ -z "$submap" ] || BACKUP="$BACKUP/${submap%/}"
    oudere="$(cut -d' ' -f1 "$TIJDELIJK/sets" | sort -ru | awk -v s="$STEMPEL" '($0 "") < (s "")' | head -n 5 | tr '\n' ' ')"
    meld "back-up $STEMPEL ($(nl_tijd "$STEMPEL")) uit $BACKUP"
    # Na de ceremonie draagt elke back-up een handtekening. Een nieuwere zonder kan
    # iedereen erbij hebben gezet die bij de schijf kon.
    ceremonie="$(sed -n 's/^sleutel=teken-klassiek [^ ]* [^ ]* [^ ]* \([0-9TZ]*\) .*$/\1/p' "$KIT/sleutelmap/sleutelregister" | sort | sed -n 1p)"
    if [ -n "$KLASSIEK" ] && [ "$(printf '%s\n%s\n' "$ceremonie" "$STEMPEL" | sort | tail -n 1)" = "$STEMPEL" ]; then
      meld "LET OP: back-up $STEMPEL is van na de sleutelceremonie ($(nl_tijd "$ceremonie")) en heeft geen handtekening. Iedereen die bij deze schijf kon, kan hem hebben gemaakt. Neem liever een back-up met een manifest; 'keur' wijst ze aan."
    fi
  fi
fi

# 3. UITPAKKEN EN DRAAIEN.
RUIMTE="$UIT/.omgeving"
gelukt=0
opruimen() {
  # Zou er tegen de verwachting in nog iets gekoppeld zijn, dan wist dit nooit
  # door een koppeling heen.
  if grep -q " $UIT/" /proc/mounts; then
    echo "[herstelkit] er is nog iets gekoppeld onder $UIT; er wordt niets opgeruimd" >&2
  else
    rm -rf -- "$RUIMTE" "$UIT/.werk"
    if [ "$na_herstel" = 0 ] && [ "$gelukt" != 1 ]; then rm -rf -- "$UIT/postgres" "$UIT/app" "$UIT/motor"; fi
  fi
  rm -rf -- "$TIJDELIJK"
  # Afgebroken bij een wachtzin: laat geen scherm achter dat niets meer toont.
  if [ -t 0 ]; then stty echo 2>/dev/null || true; fi
}
trap opruimen EXIT
# Dit wordt binnen de ruimte de wortelmap, en daar draait PostgreSQL niet als
# root. De map erboven ($UIT) blijft dicht voor anderen op deze machine.
mkdir -m 0755 "$RUIMTE"
tar --numeric-owner -xpzf "$KIT/omgeving.tar.gz" -C "$RUIMTE" || stop 73 "de omgeving uit de kit is niet uit te pakken in $UIT (is er 1 GB vrij, en is het een gewone Linux-schijf?)"
case "$opdracht" in proef|herstel) mkdir "$UIT/postgres" "$UIT/app" "$UIT/motor" ;; esac
HK_RUIMTE="$RUIMTE"; HK_UIT="$UIT"; HK_OPDRACHT="$opdracht"; HK_WORTEL="$WORTEL"; HK_REGISTER="$REGISTER"
HK_BACKUP="$BACKUP"; HK_HOUDERS="$HOUDERS"; HK_SLEUTELSET="$SLEUTELSET"; HK_SLEUTELMAP="$SLEUTELMAP"; HK_KLASSIEK="$KLASSIEK"
HK_STEMPEL="$STEMPEL"; HK_ZONDER_SLEUTELSET="$ZONDER_SLEUTELSET"
export HK_RUIMTE HK_UIT HK_OPDRACHT HK_WORTEL HK_REGISTER HK_BACKUP HK_HOUDERS HK_SLEUTELSET HK_SLEUTELMAP HK_KLASSIEK HK_STEMPEL HK_ZONDER_SLEUTELSET
unshare -m -n -i -p -f true 2>/dev/null ||
  stop 69 "deze machine staat geen afgeschermde ruimte toe (unshare); gebruik een gewone Linux-server of virtuele machine"
if [ "$opdracht" = kijk ]; then
  status=0; unshare -m -n -i -p -f sh "$KIT/herstel-offline.sh" __ruimte || status=$?
  exit "$status"
fi
# Regel voor regel naar het scherm, meteen: een groot herstel duurt lang, en wie
# niets ziet gaat iets anders proberen. Met de naam die de map op DEZE machine
# heeft, en zonder de regels die voor een server van RTG zijn bedoeld.
toon() {
  while IFS= read -r t_regel; do
    case "$t_regel" in
      '[herstel] compleet: '*|'[herstel] het grootboek is teruggezet: '*) continue ;;
      *' /uit/'*) t_regel="$(printf '%s\n' "$t_regel" | sed "s| /uit/| $UIT/|g")" ;;
    esac
    printf '%s\n' "$t_regel"
  done
}
# De uitslag gaat langs een eigen bestand: achter een pijp telt alleen die van
# het laatste programma. Beide uitvoerstromen gaan samen, anders staat de reden
# van een fout niet waar iemand hem zoekt.
{
  s=0; unshare -m -n -i -p -f sh "$KIT/herstel-offline.sh" __ruimte 2>&1 || s=$?
  echo "$s" > "$TIJDELIJK/status"
} | toon | tee "$TIJDELIJK/uitvoer"
status="$(cat "$TIJDELIJK/status" 2>/dev/null || echo 70)"
verslag="$(sed -n 's/^\[herstel\] verslag: //p' "$TIJDELIJK/uitvoer" | tail -n 1)"
case "$opdracht" in proef|herstel) [ "$status" -ne 0 ] || [ -n "$verslag" ] || status=70 ;; esac

if [ "$opdracht" = keur ] && { [ "$status" -eq 0 ] || [ "$status" -eq 65 ]; }; then
  goede="$(sed -n 's/^\[controle\] goed  *\([0-9]\{8\}T[0-9]\{6\}Z\) .*/\1/p' "$TIJDELIJK/uitvoer" | sort | tail -n 1)"
  if [ -n "$goede" ]; then meld "de nieuwste goede back-up op deze schijf: $goede ($(nl_tijd "$goede")). Keur ook de andere schijf en neem de nieuwste van de twee."
  else meld "op deze schijf staat geen back-up die echt en heel is. Keur de andere schijf."; fi
  # Een latere set die niet goed is, is pech of geknoei. Het logboek van de server zegt welke het is.
  later="$(sed -n 's/^\[controle\] \(AFGEKEURD\|VERDACHT\|INGETROKKEN\)  *\([0-9]\{8\}T[0-9]\{6\}Z\) .*/\2/p' "$TIJDELIJK/uitvoer" | sort -u | awk -v g="$goede" '$0 > g' | tr '\n' ' ')"
  [ -z "$later" ] || meld "LET OP: met een latere stempel staan hier ook back-ups die NIET goed zijn: ${later}Neem die niet. Bewaar deze schijf zoals hij is en meld het de eigenaar; het kan geknoei zijn."
  getekend="$(sed -n 's/^\[controle\] laatste geslaagde back-up volgens dat logboek: //p' "$TIJDELIJK/uitvoer" | tail -n 1)"
  if [ -z "$getekend" ]; then :
  elif [ "$getekend" = "$goede" ]; then meld "volgens het ondertekende logboek op deze schijf heeft de server daarna geen back-up meer gemaakt."
  elif [ -z "$goede" ] || [ "$(printf '%s\n%s\n' "$getekend" "$goede" | sort | tail -n 1)" = "$getekend" ]; then
    meld "volgens het ondertekende logboek op deze schijf maakte de server ook nog back-up $getekend ($(nl_tijd "$getekend")). Zoek die op de andere schijf."
  fi
  exit "$status"
fi
if [ "$status" -ne 0 ]; then
  reden="$(grep -v 'waarschuwing: ' "$TIJDELIJK/uitvoer" | sed -n 's/^\[[a-z]*\] //p' | tail -n 1)"
  # Een code die niet van ons is, komt van een programma dat zelf omviel. De laatste regel van
  # onze scripts gaat dan over iets dat nog goed ging.
  case "$status" in 6[4-9]|7[0-8]) ;; *) reden="een programma stopte onverwacht met code $status; zijn melding staat hierboven"; status=70 ;; esac
  echo "[herstelkit] NIET GELUKT (code $status): $reden" >&2
  if [ "$na_herstel" = 1 ]; then echo "[herstelkit] de teruggezette gegevens in $UIT zijn er nog" >&2
  else echo "[herstelkit] in $UIT blijft niets achter en de back-up is niet veranderd" >&2; fi
  case "$opdracht:$status" in proef:65|herstel:65|proef:66|herstel:66)
    echo "[herstelkit] ligt het aan deze back-up, probeer dan eerst dezelfde back-up van de andere locatie: zelfde opdracht, met de bovenste map van die schijf achter --backup" >&2
    [ -z "$oudere" ] || echo "[herstelkit] pas als die ook niet goed is een oudere, en dan is alles van daarna kwijt: $oudere" >&2 ;;
  esac
  exit "$status"
fi

if [ "$opdracht" = geheimen ]; then
  meld "de geheimen staan in $UIT/geheimen; wis die map zodra alles op zijn plek staat"
  exit 0
fi
if [ "$opdracht" = exporteer ]; then
  mv "$UIT/.werk/rtg.dump" "$UIT/rtg.dump"
  meld "klaar: $UIT/rtg.dump ($(wc -c < "$UIT/rtg.dump" | tr -d ' ') bytes, sha256 $(som "$UIT/rtg.dump"))"
  meld "dit bestand is NIET versleuteld. Inlezen in een andere PostgreSQL: createdb rtg && pg_restore --no-owner --exit-on-error -d rtg rtg.dump"
  exit 0
fi

klaar="$(date -u +%s)"
{
  echo 'RTG-HERSTELVERSLAG 1'
  echo "kit=$(veld "$manifest" kit)"
  # Twee kits kunnen dezelfde naam dragen. Hiermee is na te gaan welke het was.
  echo "kit-manifest-sha256=$(som "$manifest")"
  echo "wortel=$WORTEL"
  echo "gemaakt=$(date -u +%Y%m%dT%H%M%SZ)"
  echo "totaal-seconden=$((klaar - begin))"
  echo "machine=$(uname -s) $(uname -m)"
  echo "back-up-uit=$BACKUP"
  echo "netwerk=geen"
  printf '%s\n' "$verslag" | tr ' ' '\n'
  echo "stempel-nederlandse-tijd=$(nl_tijd "$STEMPEL")"
  # Voor wie RTG weer start: hier moeten RTG_MOTOR_EXPECT_GENESIS en motor_state_key bij horen.
  [ -n "$KLASSIEK" ] || sed -n '/^geld-genesis=/p; /^geld-sleutel=/p' "$BACKUP/$STEMPEL.manifest"
  echo "uitslag=GELUKT"
} > "$UIT/herstelverslag.txt"
if [ "$opdracht" = herstel ]; then gelukt=1; fi
meld "GELUKT in $((klaar - begin)) seconden, zonder netwerk en zonder iets van RTG behalve deze kit"
meld "verslag: $UIT/herstelverslag.txt"
if [ "$opdracht" = herstel ]; then
  meld "teruggezet: $UIT/postgres (PostgreSQL $(cat "$UIT/postgres/PG_VERSION")), $UIT/app en $UIT/motor. Alles daarin is nu onversleuteld."
  for wat in kijk exporteer; do meld "$wat: ${SUDO_USER:+sudo }sh herstel-offline.sh $wat --wortel $WORTEL${NAGEREKEND:+ --nagerekend $NAGEREKEND} --uit $UIT"; done
else
  meld "bestaat de server van RTG nog, geef de beheerder dan deze regel voor .release/herstelproeven.txt; anders kunt u hem overslaan:"
  echo "$(date -u +%Y%m%dT%H%M%SZ) $verslag kit=$(veld "$manifest" kit)"
fi
