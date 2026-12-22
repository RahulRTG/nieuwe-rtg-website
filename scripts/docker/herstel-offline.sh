#!/bin/sh
# HERSTEL ZONDER RTG. Dit script zit in de herstelkit en draait op een vreemde
# Linux-machine: zonder internet, zonder Docker, zonder pakketregister en zonder
# iets van RTG behalve de kit zelf. OpenSSL en PostgreSQL komen uit de kit.
#
#   sh herstel-offline.sh controleer --wortel ID:ID
#       Rekent de kit na tegen de vertrouwenskaart. Verandert niets en vraagt
#       geen beheerdersrechten; wel OpenSSL 3.0 of nieuwer op deze machine.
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
#       Opent de teruggezette database met psql, of voert uit wat er op de
#       standaardinvoer binnenkomt.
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
  if [ "$HK_OPDRACHT" != geheimen ]; then koppel "$HK_UIT/postgres" /var/lib/postgresql/data; fi
  case "$HK_OPDRACHT" in proef|herstel)
    koppel "$HK_UIT/app" /app-data
    koppel "$HK_UIT/motor" /motor-data ;;
  esac
  exec chroot "$HK_RUIMTE" /usr/bin/env -i PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    HOME=/root LANG=en_US.utf8 TERM="${TERM:-dumb}" HK_OPDRACHT="$HK_OPDRACHT" HK_WORTEL="$HK_WORTEL" HK_REGISTER="$HK_REGISTER" \
    HK_STEMPEL="$HK_STEMPEL" HK_SLEUTELSET="$HK_SLEUTELSET" HK_KLASSIEK="$HK_KLASSIEK" HK_ZONDER_SLEUTELSET="$HK_ZONDER_SLEUTELSET" \
    /bin/sh /kit/herstel-offline.sh __binnen
fi

# Het nieuwste sleutelregister wint: dat van de back-up, van de sleutelset, van
# de kit, of een dat er apart bij is gegeven. Het nieuwste kent de intrekkingen
# en de sleutelhouders van nu, en de oude sleutels blijven erin staan. Het nummer
# kiest hier alleen WELK register; of het echt is stelt het herstel zelf vast.
kies_register() {
  hoogste=-1; keuze=''
  for bron in /kit/sleutelmap /sleutelmap "/backups/sleutels/$HK_STEMPEL.sleutels.tar" /sleutelset/sleutelmap.tar; do
    if [ -r "$bron/sleutelregister" ]; then nummer="$(veld "$bron/sleutelregister" volgnummer)"
    elif [ -f "$bron" ]; then nummer="$(tar -xOf "$bron" sleutelregister 2>/dev/null | sed -n 's/^volgnummer=//p' | sed -n 1p)"
    else continue; fi
    case "$nummer" in ''|*[!0-9]*|??????????*) continue ;; esac
    if [ "$nummer" -gt "$hoogste" ]; then hoogste="$nummer"; keuze="$bron"; fi
  done
  if [ -f "$keuze" ]; then
    (ENVELOP_ROL=herstelkit; . /usr/local/bin/rtg-backup-envelop; envelop_sleutelmap_uit_tar "$keuze" /run/sleutelregister) ||
      stop 65 "het sleutelregister bij ${keuze#/} bevat iets dat er niet in hoort"
    keuze=/run/sleutelregister
  fi
  RTG_BACKUP_KEYS_DIR="$keuze"
  export RTG_BACKUP_KEYS_DIR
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

  if [ "$HK_OPDRACHT" = geheimen ]; then
    mkdir /uit/geheimen
    rtg-backup-sleutel sleutelset-open /sleutelset /houders /uit/geheimen || { g_code=$?; rm -rf /uit/geheimen; exit "$g_code"; }
    exit 0
  fi

  PGDATA=/var/lib/postgresql/data; PGHOST=/run/postgresql; PGUSER=rtg
  export PGDATA PGHOST PGUSER
  install -d -m 0755 -o postgres -g postgres /run/postgresql
  database_aan() {
    su-exec postgres pg_ctl -w -t 120 -l /tmp/postgres.log -o "-c listen_addresses= -c unix_socket_directories=/run/postgresql" start >/dev/null ||
      { tail -n 20 /tmp/postgres.log >&2; stop 70 "PostgreSQL uit de kit start niet"; }
  }
  database_uit() { su-exec postgres pg_ctl -m fast -w -t 120 stop >/dev/null 2>&1 || true; }
  trap database_uit EXIT
  trap 'exit 143' HUP INT TERM

  if [ "$HK_OPDRACHT" = kijk ]; then
    database_aan
    if [ -t 0 ]; then
      meld "u kijkt in de teruggezette database; \\dt toont de tabellen, \\q stopt"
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
  su-exec postgres initdb -U rtg --auth-local=trust --auth-host=scram-sha-256 -E UTF8 >/tmp/initdb.log 2>&1 ||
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
  controleer|proef|herstel|kijk|geheimen) shift ;;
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
  meld "voor een machine zonder OpenSSL: --nagerekend $(som "$manifest")"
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
case "$UIT" in
  '') stop 78 "geef --uit op: een lege map op een schijf met genoeg ruimte" ;;
  *[!A-Za-z0-9/._-]*) stop 78 "--uit mag alleen letters, cijfers, / . _ en - bevatten" ;;
esac
[ "$opdracht" = kijk ] || mkdir -p "$UIT"
UIT="$(absoluut --uit "$UIT")"
oudere=''
if [ "$opdracht" = kijk ]; then
  [ -f "$UIT/postgres/PG_VERSION" ] || stop 66 "$UIT bevat geen teruggezette database; doe eerst 'herstel'"
  BACKUP=''; HOUDERS=''; SLEUTELSET=''; SLEUTELMAP=''; KLASSIEK=''
else
  [ -z "$(ls -A "$UIT")" ] || stop 73 "$UIT is niet leeg; geef een lege map"
  if [ -n "$KLASSIEK" ]; then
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
  if [ -n "$KLASSIEK" ]; then soort=sha256; else soort=manifest; fi
  (cd "$BACKUP" && find . -maxdepth 2 -name "*.$soort") |
    sed -n "s|^\./\(.*/\)\{0,1\}\([0-9]\{8\}T[0-9]\{6\}Z\)\.$soort\$|\2 \1|p" | sort -r > "$TIJDELIJK/sets"
  [ -s "$TIJDELIJK/sets" ] || stop 66 "in $BACKUP staat geen back-up (een bestand dat eindigt op .$soort)"
  [ -n "$STEMPEL" ] || STEMPEL="$(sed -n '1s/ .*//p' "$TIJDELIJK/sets")"
  grep -q "^$STEMPEL " "$TIJDELIJK/sets" ||
    stop 66 "back-up $STEMPEL staat niet in $BACKUP. Wel: $(cut -d' ' -f1 "$TIJDELIJK/sets" | sort -ru | head -n 10 | tr '\n' ' ')"
  submap="$(sed -n "s/^$STEMPEL //p" "$TIJDELIJK/sets" | sed -n 1p)"
  [ -z "$submap" ] || BACKUP="$BACKUP/${submap%/}"
  oudere="$(cut -d' ' -f1 "$TIJDELIJK/sets" | sort -ru | awk -v s="$STEMPEL" '($0 "") < (s "")' | head -n 5 | tr '\n' ' ')"
  meld "back-up $STEMPEL uit $BACKUP"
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
    if [ "$opdracht" != kijk ] && [ "$gelukt" != 1 ]; then rm -rf -- "$UIT/postgres" "$UIT/app" "$UIT/motor"; fi
  fi
  rm -rf -- "$TIJDELIJK"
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
# Wat er gezegd wordt gaat naar het scherm EN naar het verslag, met de naam die
# de map op deze machine heeft. De uitslag gaat langs een eigen bestand: achter
# een pijp telt alleen die van het laatste programma.
{
  s=0; unshare -m -n -i -p -f sh "$KIT/herstel-offline.sh" __ruimte || s=$?
  echo "$s" > "$TIJDELIJK/status"
} | sed "s|/uit/|$UIT/|g" | tee "$TIJDELIJK/uitvoer"
status="$(cat "$TIJDELIJK/status" 2>/dev/null || echo 70)"
verslag="$(sed -n 's/^\[herstel\] verslag: //p' "$TIJDELIJK/uitvoer" | tail -n 1)"
[ "$status" -ne 0 ] || [ -n "$verslag" ] || [ "$opdracht" = geheimen ] || status=70
if [ "$status" -ne 0 ]; then
  echo "[herstelkit] NIET GELUKT (code $status); in $UIT blijft niets achter en de back-up is niet veranderd." >&2
  case "$status:$oudere" in
    65:?*|66:?*) echo "[herstelkit] ligt het aan deze back-up zelf, probeer dan een oudere: $oudere" >&2 ;;
  esac
  exit "$status"
fi

if [ "$opdracht" = geheimen ]; then exit 0; fi

klaar="$(date -u +%s)"
{
  echo 'RTG-HERSTELVERSLAG 1'
  echo "kit=$(veld "$manifest" kit)"
  echo "gemaakt=$(date -u +%Y%m%dT%H%M%SZ)"
  echo "totaal-seconden=$((klaar - begin))"
  echo "machine=$(uname -s) $(uname -m)"
  echo "netwerk=geen"
  printf '%s\n' "$verslag" | tr ' ' '\n'
} > "$UIT/herstelverslag.txt"
if [ "$opdracht" = herstel ]; then gelukt=1; fi
meld "GELUKT in $((klaar - begin)) seconden, zonder netwerk en zonder iets van RTG behalve deze kit"
meld "verslag: $UIT/herstelverslag.txt"
if [ "$opdracht" = herstel ]; then
  meld "teruggezet: $UIT/postgres (PostgreSQL $(cat "$UIT/postgres/PG_VERSION")), $UIT/app en $UIT/motor"
  meld "bekijken: sudo sh herstel-offline.sh kijk --wortel $WORTEL --uit $UIT"
else
  meld "regel voor het logboek van de server (.release/herstelproeven.txt):"
  echo "$(date -u +%Y%m%dT%H%M%SZ) $verslag kit=$(veld "$manifest" kit)"
fi
