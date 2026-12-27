#!/bin/sh
# Volledige self-hosted back-up: een gevalideerde PostgreSQL-dump, de laatste
# door de app atomisch afgeronde bestandsback-up en de geldstand van de
# Rust-motor (RTG_BACKUP_MOTOR_DIR). Uitvoer staat buiten de containers in
# RTG_BACKUP_HOST_DIR (standaard ./backups).
#
# Drie enveloppen, en er is geen stille weg van de ene naar de andere:
#   hybride   klassiek EN post-quantum, ondertekend (scripts/docker/backup-envelop.sh).
#             De standaard zodra er sleutels zijn geconfigureerd. Ontbreekt er
#             iets, dan stopt de ronde; er komt GEEN klassieke set in de plaats.
#   klassiek  alleen RSA + AES-256-GCM, zoals voorheen. Alleen als het er met
#             zoveel woorden staat (RTG_BACKUP_ENVELOP=klassiek) en met een
#             waarschuwing bij elke ronde.
#   geen      onversleuteld, voor een ontwikkelmachine zonder sleutels.
#
# De sleutels van de app en de geheimen van de server zitten met opzet NIET in
# de back-up. Zonder die sleutels is een back-up na het verlies van de server
# alleen onleesbaar, dus ze horen ergens anders ook te bestaan: dat is de
# SLEUTELSET (RTG_BACKUP_SLEUTELSET=/lege/map). Hij wordt verzegeld naar dezelfde
# sleutelhouders en hoort nooit bij de back-ups te liggen. Elke ronde zegt of de
# laatst gemaakte sleutelset de sleutels van nu nog dekt.
set -eu
umask 077

: "${PGHOST:=postgres}"
: "${PGUSER:=rtg}"
: "${PGDATABASE:=rtg}"
: "${PGPASSWORD_FILE:=/run/secrets/postgres_password}"
: "${RTG_BACKUP_INTERVAL:=10800}"
: "${RTG_BACKUP_RETENTION_DAYS:=30}"
: "${RTG_BACKUP_ONCE:=0}"
: "${RTG_BACKUP_PUBLIC_CERT_FILE:=}"
: "${RTG_BACKUP_OFFSITE_DIR:=}"
: "${RTG_BACKUP_ENVELOP:=}"
: "${RTG_BACKUP_KEYS_DIR:=}"
: "${RTG_BACKUP_SIGN_DIR:=}"
: "${RTG_BACKUP_ROOT_IDS:=}"
: "${RTG_BACKUP_REGISTER_MIN:=0}"
: "${RTG_BACKUP_CHUNK_MB:=32}"
: "${RTG_BACKUP_VERIFY:=volledig}"
: "${RTG_BACKUP_RETRY_INTERVAL:=900}"
: "${RTG_BACKUP_RPO_SECONDS:=}"
: "${RTG_BACKUP_STATUS_FILE:=/backups/rtg-backup.stand}"
: "${RTG_BACKUP_KEUR:=0}"
: "${RTG_BACKUP_MOTOR_DIR:=}"
: "${RTG_BACKUP_SLEUTELSET:=}"
: "${RTG_BACKUP_GEHEIMEN_DIR:=/run/rtg-geheimen}"

ENVELOP_ROL=backup
HIER="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
if [ -r "$HIER/rtg-backup-envelop" ]; then . "$HIER/rtg-backup-envelop"
elif [ -r "$HIER/backup-envelop.sh" ]; then . "$HIER/backup-envelop.sh"
else echo "[backup] de envelop-bibliotheek ontbreekt naast dit script" >&2; exit 69
fi

geheel_getal() {
  case "$2" in ''|*[!0-9]*) echo "[backup] $1 moet een geheel getal zijn" >&2; exit 78 ;; esac
}
geheel_getal RTG_BACKUP_INTERVAL "$RTG_BACKUP_INTERVAL"
geheel_getal RTG_BACKUP_RETENTION_DAYS "$RTG_BACKUP_RETENTION_DAYS"
geheel_getal RTG_BACKUP_CHUNK_MB "$RTG_BACKUP_CHUNK_MB"
geheel_getal RTG_BACKUP_RETRY_INTERVAL "$RTG_BACKUP_RETRY_INTERVAL"
geheel_getal RTG_BACKUP_REGISTER_MIN "$RTG_BACKUP_REGISTER_MIN"
[ "$RTG_BACKUP_INTERVAL" -ge 300 ] || { echo "[backup] interval moet minstens 300 seconden zijn" >&2; exit 78; }
[ "$RTG_BACKUP_RETRY_INTERVAL" -ge 60 ] || { echo "[backup] RTG_BACKUP_RETRY_INTERVAL moet minstens 60 seconden zijn" >&2; exit 78; }
# Het afgesproken maximale gegevensverlies (RPO). Wie sneller gegevens terug
# belooft dan er sets gemaakt worden, heeft een belofte die nooit klopt.
# Afgesproken is hooguit vier uur: elke drie uur een ronde, met een uur speling
# voor de duur van een ronde en voor de leeftijd van de kopie die de app aanlevert.
[ -n "$RTG_BACKUP_RPO_SECONDS" ] || RTG_BACKUP_RPO_SECONDS=$((RTG_BACKUP_INTERVAL + 3600))
geheel_getal RTG_BACKUP_RPO_SECONDS "$RTG_BACKUP_RPO_SECONDS"
[ "$RTG_BACKUP_RPO_SECONDS" -ge "$RTG_BACKUP_INTERVAL" ] || { echo "[backup] RTG_BACKUP_RPO_SECONDS ($RTG_BACKUP_RPO_SECONDS) is korter dan het interval ($RTG_BACKUP_INTERVAL): dat maximale gegevensverlies is met deze rondes niet te halen" >&2; exit 78; }
[ "$RTG_BACKUP_CHUNK_MB" -ge 1 ] && [ "$RTG_BACKUP_CHUNK_MB" -le 1024 ] || { echo "[backup] RTG_BACKUP_CHUNK_MB moet tussen 1 en 1024 liggen" >&2; exit 78; }
case "$RTG_BACKUP_VERIFY" in volledig|licht) ;; *) echo "[backup] RTG_BACKUP_VERIFY moet volledig of licht zijn" >&2; exit 78 ;; esac
[ -r "$PGPASSWORD_FILE" ] || { echo "[backup] databasegeheim ontbreekt" >&2; exit 78; }

# Zonder uitdrukkelijke keuze: hybride zodra er iets van sleutels is opgegeven.
# Een half ingevulde configuratie eindigt dus in een stop en niet in een
# zwakkere back-up.
if [ -z "$RTG_BACKUP_ENVELOP" ]; then
  if [ -n "$RTG_BACKUP_PUBLIC_CERT_FILE" ] || [ -n "$RTG_BACKUP_KEYS_DIR" ] || [ -n "$RTG_BACKUP_SIGN_DIR" ]; then
    RTG_BACKUP_ENVELOP=hybride
  else
    RTG_BACKUP_ENVELOP=geen
  fi
fi
case "$RTG_BACKUP_ENVELOP" in
  hybride|klassiek|geen) ;;
  *) echo "[backup] RTG_BACKUP_ENVELOP moet hybride, klassiek of geen zijn" >&2; exit 78 ;;
esac
if [ -n "$RTG_BACKUP_SLEUTELSET" ] && [ "$RTG_BACKUP_ENVELOP" != hybride ]; then
  echo "[backup] een sleutelset bevat alle geheimen van de server en bestaat daarom alleen in de hybride envelop" >&2; exit 78
fi

LAATSTE_GESLAAGD='-'
STAND_GESCHREVEN=0
# Apk herschrijft dit bestand als het een pakket plaatst. In dit image is dat bij
# de bouw, dus de datum zegt tot wanneer beveiligingsupdates erin zitten.
PAKKETREGISTER=/lib/apk/db/installed
# De keuring voor een uitrol (RTG_BACKUP_KEUR=1): dezelfde startcontroles met
# het echte sleutelmateriaal, zonder iets te schrijven. De stand is op dat
# moment van de sidecar die nog draait.
if [ "$RTG_BACKUP_KEUR" = 1 ] || [ -n "$RTG_BACKUP_SLEUTELSET" ]; then STAND_GESCHREVEN=1; fi
ED_PRIVE=''; PQ_PRIVE=''; ED_ID=''; PQ_ID=''; KEM_PUB=''; KEM_ID=''; CERT_SOORT=''; CERT_ID=''

# De stand is een signaal en geen bewijs: hij is niet ondertekend. Het bewijs
# staat in /backups/uitvoeringen. Dit bestand is er zodat de healthcheck en de
# bewaking in een oogopslag zien of de laatste ronde is gelukt en hoe oud de
# laatste goede set is.
schrijf_stand() {
  ss_tekst="$(envelop_tekst "$3")"
  if [ "$1" = geslaagd ]; then LAATSTE_GESLAAGD="$2"
  elif [ "$LAATSTE_GESLAAGD" = '-' ] && [ -r "$RTG_BACKUP_STATUS_FILE" ]; then
    ss_oud="$(sed -n 's/^laatste-geslaagd=//p' "$RTG_BACKUP_STATUS_FILE" | sed -n 1p)"
    if envelop_is_stempel "$ss_oud"; then LAATSTE_GESLAAGD="$ss_oud"; fi
  fi
  ss_sleutelset="$(sed -n 1p "$ENVELOP_WERK/sleutelset.stand" 2>/dev/null || true)"
  [ -n "$ss_sleutelset" ] || ss_sleutelset='- -'
  ss_omgeving="$(sed -n 1p "$ENVELOP_WERK/sleutelset.omgeving" 2>/dev/null || true)"
  {
    printf '%s\n' "$ENVELOP_STAND_KOP"
    printf 'bijgewerkt=%s\n' "$(envelop_nu)"
    printf 'envelop=%s\n' "$RTG_BACKUP_ENVELOP"
    printf 'laatste-poging=%s\n' "$2"
    printf 'laatste-uitslag=%s\n' "$1"
    printf 'laatste-geslaagd=%s\n' "$LAATSTE_GESLAAGD"
    printf 'app-van=%s\n' "$(sed -n 1p "$ENVELOP_WERK/app.van" 2>/dev/null || echo -)"
    printf 'interval=%s\n' "$RTG_BACKUP_INTERVAL"
    printf 'grens=%s\n' "$RTG_BACKUP_RPO_SECONDS"
    printf 'sleutelset=%s\nsleutelset-stempel=%s\n' "${ss_sleutelset% *}" "${ss_sleutelset#* }"
    # De sidecar kent de sleutels uit env.productie niet en vergelijkt ze dus ook
    # niet. Dat doet de app, met deze controlegetallen; "-" is: niet vastgelegd.
    printf 'sleutelset-omgeving=%s\n' "${ss_omgeving:--}"
    printf 'pakketten-van=%s\n' "$(date -u -r "$PAKKETREGISTER" +%Y%m%dT%H%M%SZ 2>/dev/null || echo onbekend)"
    printf 'reden=%s\n' "$ss_tekst"
  } > "$RTG_BACKUP_STATUS_FILE.nieuw" 2>/dev/null &&
    # Leesbaar voor de app, die hem alleen-lezen ziet; er staat niets geheims in.
    chmod 644 "$RTG_BACKUP_STATUS_FILE.nieuw" 2>/dev/null &&
    mv "$RTG_BACKUP_STATUS_FILE.nieuw" "$RTG_BACKUP_STATUS_FILE" 2>/dev/null ||
    envelop_waarschuw "de stand is niet weg te schrijven naar $RTG_BACKUP_STATUS_FILE"
  STAND_GESCHREVEN=1
}

bij_einde() {
  be_rc=$?
  trap - EXIT
  if [ "$be_rc" -ne 0 ] && [ "$STAND_GESCHREVEN" -eq 0 ] && [ -d /backups ]; then
    be_reden="$(sed -n 1p "$ENVELOP_WERK/reden" 2>/dev/null || true)"
    schrijf_stand mislukt '-' "${be_reden:-de back-upsidecar is gestopt met code $be_rc}"
  fi
  envelop_ruim_op
  exit "$be_rc"
}
trap bij_einde EXIT
trap 'exit 143' HUP INT TERM

# De ontvangers en de ondertekensleutels komen niet uit losse instellingen maar
# uit het sleutelregister dat de wortel heeft ondertekend. Wie op de
# back-upserver een certificaat verwisselt, krijgt dus geen back-up naar zijn
# eigen sleutel: de ronde stopt.
laad_sleutels() {
  [ -n "$RTG_BACKUP_KEYS_DIR" ] && [ -d "$RTG_BACKUP_KEYS_DIR" ] ||
    envelop_stop 78 "de hybride envelop vraagt RTG_BACKUP_KEYS_DIR (de sleutelmap van de sleutelceremonie); er wordt GEEN klassieke back-up in de plaats gemaakt"
  [ -n "$RTG_BACKUP_SIGN_DIR" ] && [ -d "$RTG_BACKUP_SIGN_DIR" ] ||
    envelop_stop 78 "de hybride envelop vraagt RTG_BACKUP_SIGN_DIR (de ondertekensleutels van de back-upserver)"
  for ls_map in "$RTG_BACKUP_KEYS_DIR" "$RTG_BACKUP_SIGN_DIR"; do
    case "$ls_map/" in
      /backups/*) envelop_stop 78 "$ls_map ligt in de back-upopslag; sleutels en back-ups horen gescheiden" ;;
    esac
    if [ -n "$RTG_BACKUP_OFFSITE_DIR" ]; then
      case "$ls_map/" in
        "$RTG_BACKUP_OFFSITE_DIR"/*) envelop_stop 78 "$ls_map ligt in de off-site opslag; sleutels en back-ups horen gescheiden" ;;
      esac
    fi
  done
  if grep -rlq 'PRIVATE KEY' "$RTG_BACKUP_KEYS_DIR" 2>/dev/null; then
    envelop_stop 78 "de sleutelmap bevat een privesleutel; daar hoort alleen publiek materiaal"
  fi
  envelop_register_vertrouwd "$RTG_BACKUP_KEYS_DIR" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN" ||
    envelop_stop 78 "het sleutelregister is niet te vertrouwen: $ENVELOP_REDEN"

  [ -n "$RTG_BACKUP_PUBLIC_CERT_FILE" ] && [ -r "$RTG_BACKUP_PUBLIC_CERT_FILE" ] ||
    envelop_stop 78 "publieke back-upcertificaat ontbreekt"
  envelop_geen_prive_in "$RTG_BACKUP_PUBLIC_CERT_FILE" "het back-upcertificaat"
  CERT_SOORT="$(envelop_cert_soort "$RTG_BACKUP_PUBLIC_CERT_FILE")" ||
    envelop_stop 78 "het back-upcertificaat is geen RSA-certificaat van minstens $ENVELOP_KLASSIEK_MIN_BITS bits"
  CERT_ID="$(envelop_id_cert "$RTG_BACKUP_PUBLIC_CERT_FILE")" || envelop_stop 78 "het back-upcertificaat is niet te lezen"
  ls_actief="$(envelop_register_actief envelop-klassiek)" ||
    envelop_stop 78 "het sleutelregister noemt niet precies een actieve klassieke envelopsleutel"
  [ "$ls_actief" = "$CERT_SOORT $CERT_ID" ] ||
    envelop_stop 78 "het back-upcertificaat is niet de klassieke envelopsleutel die het sleutelregister als actief noemt"
  ls_actief="$(envelop_register_actief envelop-postquantum)" ||
    envelop_stop 78 "het sleutelregister noemt niet precies een actieve post-quantum envelopsleutel"
  [ "${ls_actief%% *}" = "$ENVELOP_KEM" ] || envelop_stop 78 "de actieve post-quantum envelopsleutel is geen $ENVELOP_KEM"
  KEM_ID="${ls_actief#* }"
  KEM_PUB="$RTG_BACKUP_KEYS_DIR/sleutels/$KEM_ID.pub"
  [ -r "$KEM_PUB" ] && [ "$(envelop_soort_publiek "$KEM_PUB")" = "$ENVELOP_KEM Public-Key:" ] &&
    [ "$(envelop_id_publiek "$KEM_PUB")" = "$KEM_ID" ] ||
    envelop_stop 78 "de publieke $ENVELOP_KEM-sleutel van het register ontbreekt in de sleutelmap of draagt een ander ID"
  if [ ! -r "$RTG_BACKUP_KEYS_DIR/pakketten/$KEM_ID/pakket" ]; then
    envelop_waarschuw "er is geen sleutelpakket voor de actieve envelop: herstel hangt dan aan wie de privesleutels zelf bewaart"
  fi

  ED_PRIVE="$RTG_BACKUP_SIGN_DIR/teken.ed25519.prive.pem"
  PQ_PRIVE="$RTG_BACKUP_SIGN_DIR/teken.mldsa87.prive.pem"
  [ -r "$ED_PRIVE" ] && [ -r "$PQ_PRIVE" ] ||
    envelop_stop 78 "de ondertekensleutels ontbreken in RTG_BACKUP_SIGN_DIR; zonder handtekening wordt er geen back-up gemaakt"
  ED_ID="$(envelop_id_prive "$ED_PRIVE")" || envelop_stop 78 "de Ed25519-ondertekensleutel is niet te lezen"
  PQ_ID="$(envelop_id_prive "$PQ_PRIVE")" || envelop_stop 78 "de ML-DSA-87-ondertekensleutel is niet te lezen"
  ls_actief="$(envelop_register_actief teken-klassiek)" || ls_actief=''
  [ "$ls_actief" = "$ENVELOP_ED_ALG $ED_ID" ] ||
    envelop_stop 78 "de Ed25519-ondertekensleutel is niet de sleutel die het sleutelregister als actief noemt"
  ls_actief="$(envelop_register_actief teken-postquantum)" || ls_actief=''
  [ "$ls_actief" = "ML-DSA-87 $PQ_ID" ] ||
    envelop_stop 78 "de ML-DSA-87-ondertekensleutel is niet de sleutel die het sleutelregister als actief noemt"
  [ -r "$RTG_BACKUP_KEYS_DIR/sleutels/$ED_ID.pub" ] && [ -r "$RTG_BACKUP_KEYS_DIR/sleutels/$PQ_ID.pub" ] ||
    envelop_stop 78 "de publieke ondertekensleutels ontbreken in de sleutelmap"
}

case "$RTG_BACKUP_ENVELOP" in
  hybride)
    envelop_openssl_poort strikt
    envelop_werkmap strikt
    envelop_zelftest
    laad_sleutels
    envelop_meld "hybride envelop $ENVELOP_SUITE; OpenSSL $ENVELOP_OPENSSL; register $ENVELOP_REGISTER_NR; delen van $RTG_BACKUP_CHUNK_MB MiB"
    ;;
  klassiek)
    command -v openssl >/dev/null 2>&1 || { echo "[backup] OpenSSL ontbreekt; versleutelde back-up kan niet starten" >&2; exit 69; }
    [ -n "$RTG_BACKUP_PUBLIC_CERT_FILE" ] && [ -r "$RTG_BACKUP_PUBLIC_CERT_FILE" ] || { echo "[backup] publieke back-upcertificaat ontbreekt" >&2; exit 78; }
    openssl x509 -in "$RTG_BACKUP_PUBLIC_CERT_FILE" -noout >/dev/null 2>&1 || {
      echo "[backup] publieke back-upcertificaat is ongeldig" >&2; exit 78;
    }
    envelop_werkmap soepel
    ;;
  geen)
    envelop_werkmap soepel
    ;;
esac
if [ "$RTG_BACKUP_KEUR" = 1 ]; then
  for keur_map in /backups ${RTG_BACKUP_OFFSITE_DIR:+"$RTG_BACKUP_OFFSITE_DIR"}; do
    envelop_beschrijfbaar "$keur_map" ||
      envelop_stop 78 "$keur_map is voor deze container (uid $(id -u)) niet te beschrijven; elke back-up zou mislukken"
  done
  if [ "$RTG_BACKUP_ENVELOP" = hybride ] && [ -n "$RTG_BACKUP_MOTOR_DIR" ]; then
    [ "$(envelop_geld_veld "$RTG_BACKUP_MOTOR_DIR/state.json" formaat)" = "$ENVELOP_GELD_FORMAAT" ] ||
      envelop_stop 78 "de geldstand van de motor ($RTG_BACKUP_MOTOR_DIR/state.json) is niet te lezen of heeft een onbekend formaat; elke back-up zou het grootboek missen"
  fi
  echo "[backup] keuring geslaagd: envelop $RTG_BACKUP_ENVELOP is met deze sleutels te maken; er is niets geschreven"
  exit 0
fi
PGPASSWORD="$(tr -d '\r\n' < "$PGPASSWORD_FILE")"
export PGHOST PGUSER PGDATABASE PGPASSWORD

mkdir -p /backups/postgres /backups/app /backups/geld /backups/sleutels
chmod 700 /backups /backups/postgres /backups/app /backups/geld /backups/sleutels 2>/dev/null || true

# Een ronde tegelijk. Een handmatige `live:backup` naast de sidecar wacht hier,
# zodat de een nooit de tijdelijke bestanden van de ander opruimt en de keten
# van bewijsstukken niet vertakt.
slot_nemen() {
  command -v flock >/dev/null 2>&1 || { envelop_waarschuw "flock ontbreekt; rondes worden niet tegen elkaar beschermd"; return 0; }
  exec 9>/backups/.rtg-backup.slot
  sn_n=0
  until flock -n 9; do
    sn_n=$((sn_n + 1))
    [ "$sn_n" -le 240 ] || envelop_stop 75 "een andere back-upronde houdt het slot al twintig minuten vast"
    sleep 5
  done
}
# De accolades horen erbij. Een omleiding bij een kale exec blijft staan, en dan
# is de sidecar na de eerste ronde al zijn waarschuwingen kwijt.
slot_los() { { exec 9>&-; } 2>/dev/null || true; }

stempels() {
  { ls /backups 2>/dev/null; ls /backups/postgres 2>/dev/null; ls /backups/app 2>/dev/null; ls /backups/geld 2>/dev/null; ls /backups/sleutels 2>/dev/null; } |
    sed -n 's/^\([0-9]\{8\}T[0-9]\{6\}Z\)\..*$/\1/p' | sort -u
}

verwijder_set() {
  rm -f "/backups/postgres/$1".dump* "/backups/app/$1".tar.gz* "/backups/geld/$1".json.pq* "/backups/sleutels/$1.sleutels.tar" \
    "/backups/$1.sha256" "/backups/$1.manifest" "/backups/$1.manifest.sig.ed25519" "/backups/$1.manifest.sig.mldsa87"
}

# Resten van een hard afgebroken vorige ronde kunnen juist nog plaintext zijn.
# Het slot hierboven maakt dat geen enkele .tmp bij een levende tweede taak hoort.
ruim_resten() {
  find /backups/postgres /backups/app /backups/geld /backups/sleutels -maxdepth 1 -type f -name '.*.tmp' -exec rm -f {} \;
  find /backups -maxdepth 1 -type f -name '.*.nieuw*' -exec rm -f {} \;
  # Het manifest is het laatste dat verschijnt. Een hybride set zonder manifest
  # is dus nooit af geweest en is ook nooit off-site gezet.
  for rr_s in $(stempels); do
    if [ -e "/backups/$rr_s.manifest" ]; then continue; fi
    rr_half=0
    for rr_f in "/backups/postgres/$rr_s.dump.pq."* "/backups/app/$rr_s.tar.gz.pq."* "/backups/geld/$rr_s.json.pq."* \
      "/backups/sleutels/$rr_s.sleutels.tar" "/backups/$rr_s.manifest.sig."*; do
      if [ -e "$rr_f" ]; then rr_half=1; fi
    done
    if [ "$rr_half" -eq 1 ]; then
      envelop_waarschuw "onvolledige set $rr_s van een afgebroken ronde wordt opgeruimd"
      verwijder_set "$rr_s"
    fi
  done
}

# Opschonen gaat per set en op de stempel, niet per bestand op wijzigingstijd:
# een set verdwijnt heel of blijft heel. Dit loopt alleen na een geslaagde
# ronde, dus er is altijd een nieuwere set dan wat hier weggaat.
# Acht sets per dag een maand lang bewaren kost acht keer zoveel ruimte. Daarom
# blijven ze alleen van de laatste twee dagen allemaal staan. Van een dag daarvoor
# blijft de laatste set, en een andere gaat pas weg als die byte voor byte klopt en
# alles heeft wat de andere ook heeft: een ronde zonder de bestanden van de app of
# zonder de geldstand maakt ook een geldige set, en mag een volledige niet verdringen.
opschonen() {
  os_grens="$(date -u -d "@$(($(date -u +%s) - RTG_BACKUP_RETENTION_DAYS * 86400))" +%Y%m%dT%H%M%SZ 2>/dev/null)" || return 0
  envelop_is_stempel "$os_grens" || return 0
  for os_s in $(stempels); do
    if envelop_voor "$os_s" "$os_grens"; then verwijder_set "$os_s"; fi
  done
  os_dicht="$(date -u -d "@$(($(date -u +%s) - 2 * 86400))" +%Y%m%d 2>/dev/null)" || return 0
  os_vorige=''; os_dag=''
  for os_s in $(stempels | sort -r); do
    [ "${os_s%%T*}" -lt "$os_dicht" ] || continue
    if [ "${os_s%%T*}" != "$os_dag" ]; then os_dag="${os_s%%T*}"; os_vorige="$os_s"; os_goed=''; continue; fi
    if [ -z "$os_goed" ]; then
      os_goed=ja; set_heel "$os_vorige" || os_goed=nee
    fi
    if [ "$os_goed" = ja ] && set_dekt "$os_vorige" "$os_s"; then verwijder_set "$os_s"; continue; fi
    if [ "$os_goed" = nee ]; then envelop_waarschuw "set $os_vorige klopt niet; daarom blijft ook $os_s van die dag staan"; fi
    os_vorige="$os_s"; os_goed=''
  done
}
# Heeft set $1 een app-archief en een geldstand als set $2 die heeft?
set_dekt() {
  for sd_soort in app geld; do
    if [ -n "$(find "/backups/$sd_soort" -maxdepth 1 -name "$2.*" 2>/dev/null)" ] &&
      [ -z "$(find "/backups/$sd_soort" -maxdepth 1 -name "$1.*" 2>/dev/null)" ]; then return 1; fi
  done
}
set_heel() {
  if [ -r "/backups/$1.manifest" ]; then envelop_controleer_set /backups "$1" volledig
  else [ -r "/backups/$1.sha256" ] && envelop_som_klopt /backups "$1.sha256"; fi
}

kopieer_offsite() {
  stempel="$1"; som="/backups/$stempel.sha256"
  [ -n "$RTG_BACKUP_OFFSITE_DIR" ] || return 0
  [ "$RTG_BACKUP_OFFSITE_DIR" != "/backups" ] || envelop_stop 78 "off-site doel is gelijk aan de lokale back-upmap"
  mkdir -p "$RTG_BACKUP_OFFSITE_DIR"
  tijdelijk="$RTG_BACKUP_OFFSITE_DIR/.${stempel}.$$"
  doel="$RTG_BACKUP_OFFSITE_DIR/$stempel"
  [ ! -e "$doel" ] || envelop_stop 73 "off-site set $stempel bestaat al; overschrijven geweigerd"
  rm -rf "$tijdelijk"
  mkdir -p "$tijdelijk/postgres" "$tijdelijk/app" "$tijdelijk/geld" "$tijdelijk/sleutels"
  while read -r ko_hash ko_pad; do
    [ -n "$ko_hash" ] || continue
    cp "/backups/$ko_pad" "$tijdelijk/$ko_pad"
  done < "$som"
  cp "$som" "$tijdelijk/$(basename "$som")"
  if [ -r "/backups/$stempel.manifest" ]; then
    cp "/backups/$stempel.manifest" "/backups/$stempel.manifest.sig.ed25519" "/backups/$stempel.manifest.sig.mldsa87" "$tijdelijk/"
  fi
  if [ -r "$tijdelijk/$stempel.manifest" ]; then
    # De kopie wordt gekeurd zoals een herstel hem keurt: handtekeningen,
    # register en elke byte. Pas daarna krijgt hij zijn definitieve naam.
    envelop_controleer_set "$tijdelijk" "$stempel" volledig ||
      envelop_stop 74 "de off-site kopie van $stempel doorstaat de controle niet: $ENVELOP_REDEN"
  else
    (cd "$tijdelijk" && sha256sum -c "$(basename "$som")" >/dev/null) ||
      envelop_stop 74 "de off-site kopie van $stempel wijkt af van de controlesom"
  fi
  printf '%s\n' "$stempel" > "$tijdelijk/.complete"
  find "$tijdelijk" -type f -exec chmod 400 {} \; 2>/dev/null || true
  chmod 500 "$tijdelijk" 2>/dev/null || true
  mv "$tijdelijk" "$doel"
  # Deze boom wordt nooit door RTG opgeschoond. Het opslagplatform hoort hier
  # zelf WORM/Object Lock/retention op af te dwingen.
  echo "[backup] off-site write-once kopie: $doel"
}

# Is de off-site plek echt niet te wissen? Dat hoeft niemand te geloven: het
# proefbestand van de VORIGE ronde wordt hier weggehaald, of niet. Mag het weg,
# dan is de onveranderbaarheid vanaf deze server niet aangetoond. Bij opslag met
# versies (Object Lock) kan de oude versie er dan nog zijn; dat ziet alleen de
# opslagdienst zelf.
wisproef_offsite() {
  WISPROEF=geen-off-site
  [ -n "$RTG_BACKUP_OFFSITE_DIR" ] || return 0
  wp_f="$RTG_BACKUP_OFFSITE_DIR/.wisproef"
  if [ -e "$wp_f" ]; then
    if rm -f "$wp_f" 2>/dev/null && [ ! -e "$wp_f" ]; then
      WISPROEF=wissen-lukte
      envelop_waarschuw "een bestand op de off-site plek is vanaf deze server te wissen; ga bij de opslagdienst na dat retentie of Object Lock de oude versie bewaart"
    else WISPROEF=wissen-geweigerd
    fi
  else WISPROEF=nog-niet-gemeten
  fi
  if [ ! -e "$wp_f" ]; then printf '%s\n' "$1" 2>/dev/null > "$wp_f" || true; fi
}

# Elk bewijsstuk krijgt een kopie op de write-once plek. De keten ziet zelf niet
# dat het NIEUWSTE stuk is weggehaald; een kopie buiten de server wel.
kopieer_bewijs_offsite() {
  [ -n "$RTG_BACKUP_OFFSITE_DIR" ] && [ -d /backups/uitvoeringen ] || return 0
  mkdir -p "$RTG_BACKUP_OFFSITE_DIR/uitvoeringen" || return 1
  for kb_f in /backups/uitvoeringen/*; do
    [ -f "$kb_f" ] || continue
    kb_doel="$RTG_BACKUP_OFFSITE_DIR/uitvoeringen/$(basename "$kb_f")"
    if [ ! -e "$kb_doel" ]; then cp "$kb_f" "$kb_doel" && chmod 400 "$kb_doel" 2>/dev/null || return 1; fi
  done
}

som_bytes() {
  sb_totaal=0; sb_i=1
  while [ "$sb_i" -le "$2" ]; do
    sb_totaal=$((sb_totaal + $(envelop_bytes "$1.$(printf '%04d' "$sb_i")")))
    sb_i=$((sb_i + 1))
  done
  printf '%s\n' "$sb_totaal"
}

# Kwam er niets, dan ligt het aan de database en niet aan de envelop. Het alarm
# hoort de echte reden te noemen.
toets_dump() {
  true > "$ENVELOP_WERK/dump.begonnen"
  pg_restore --list "$1" >/dev/null 2>&1 || { true > "$ENVELOP_WERK/dump.inhoud"; return 1; }
}

# De dump, en het aantal rijen op PRECIES hetzelfde moment. psql houdt een
# momentopname open, telt daarin en start pg_dump met diezelfde momentopname; wat
# er intussen wordt geschreven telt in geen van beide. Het getal komt in het
# ondertekende manifest, zodat een herstel jaren later iets heeft om zich aan te
# meten dat niet uit datzelfde herstel komt. Of pg_dump slaagde staat in bron.rc.
bron_dump() {
  {
    printf '%s\n' 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;' \
      'SELECT pg_export_snapshot() AS momentopname \gset' '\setenv ENVELOP_MOMENTOPNAME :momentopname' "\\o $ENVELOP_WERK/rijen"
    envelop_rijen_sql
    printf '%s\n' '\o' "\\! pg_dump --snapshot=\"\$ENVELOP_MOMENTOPNAME\" --format=custom --compress=6 --no-owner --no-privileges; echo \$? > $ENVELOP_WERK/bron.rc" 'COMMIT;'
  } | psql --no-psqlrc --quiet --tuples-only --no-align --set=ON_ERROR_STOP=1
}

# De laatste dagback-up die de app heeft afgerond, in $app_bron. Leeg betekent
# "nog geen gemaakt". Is het volume of de map niet te lezen, dan is dat iets heel
# anders: elke set mist dan alles van de app. Zo ging het in de gewone
# zelfhost-opstelling: root zonder rechten kwam niet in de map van de app, en de
# ronde zei alleen dat er "nog geen" back-up was. `ls` en geen `test -r`: de
# laatste zegt voor root altijd ja, ook als het lezen daarna mislukt. En eerst
# het volume zelf, want achter een dichte map "bestaat" er ook niets.
zoek_appdag() {
  app_bron=''; echo '-' > "$ENVELOP_WERK/app.van"
  [ -d /app-data ] || return 0
  ls /app-data >/dev/null 2>&1 || return 1
  [ -d /app-data/backups ] || return 0
  # De app ruimt oude dagen op; verdwijnt er net een, dan struikelt find daar een
  # keer over. Blijft het misgaan, dan is er een dag niet te lezen.
  za_f="$(find /app-data/backups -mindepth 2 -maxdepth 2 -name .complete -type f 2>/dev/null)" || {
    sleep 2
    za_f="$(find /app-data/backups -mindepth 2 -maxdepth 2 -name .complete -type f 2>/dev/null)" || return 1
  }
  if [ -z "$za_f" ]; then return 0; fi
  app_bron="$(dirname "$(printf '%s\n' "$za_f" | sort | tail -n 1)")"
  # Van wanneer is die kopie? Het begin van de ronde van de app, of bij een oudere
  # versie het einde. 2026-12-27T13:05:09.123Z wordt 20261227T130509Z.
  za_t="$(sed -n 's/.*"begin":"\([^"]*\)".*/\1/p' "$app_bron/.complete" 2>/dev/null)"
  [ -n "$za_t" ] || za_t="$(sed -n 's/.*"klaar":"\([^"]*\)".*/\1/p' "$app_bron/.complete" 2>/dev/null)"
  za_t="$(printf '%s' "${za_t%%.*}" | tr -d ':-')Z"
  if envelop_is_stempel "$za_t"; then printf '%s\n' "$za_t" > "$ENVELOP_WERK/app.van"; fi
}
ENVELOP_APPDAG_DICHT='de dagback-up van de app is niet te lezen (rechten op /app-data), de bestanden van de app zitten niet in deze set'

# De automatische controle na elke ronde: van ELKE bewaarde set, hier en
# off-site, de handtekeningen, het register en (bij "volledig") elke byte, en
# daarna de keten van bewijsstukken. Dit vraagt geen privesleutel.
# Alles narekenen gebeurt een keer per dag, in de eerste ronde van die dag. In de
# andere rondes geldt "elke byte" voor de set van die ronde en blijft de keten
# liggen. Vindt de grote ronde iets, dan is de volgende weer een grote: zo wordt
# de stand niet vanzelf groen zolang het niet is opgelost.
# Een set onder een ingetrokken ONDERTEKENsleutel is niet beschadigd maar ook
# niet meer te vertrouwen: hij telt apart, wordt elke ronde genoemd en gaat bij
# herstel niet door. Hij maakt de ronde niet rood, want onveranderbare off-site
# opslag kan hem niet weghalen en dan zou de stand nooit meer groen worden.
va_ingetrokken() {
  VA_INGETROKKEN=$((VA_INGETROKKEN + 1))
  echo "[backup] INGETROKKEN $1: $ENVELOP_REDEN; deze set wordt bij herstel geweigerd" >&2
}

# Een set van voor de hybride envelop draagt geen handtekening. Hij telt apart,
# zodat niemand hem voor een gecontroleerde set aanziet. Is hij van NA de
# ceremonie, dan staat dat er elke ronde bij. Rood wordt de ronde er niet van, om
# dezelfde reden als hierboven.
va_ongetekend() {
  VA_OUD=$((VA_OUD + 1))
  if envelop_ongetekend_verdacht "$2"; then envelop_waarschuw "$1 $2 $ENVELOP_VERDACHT"; fi
}

verifieer_alles() {
  VA_GOED=0; VA_AFGEKEURD=0; VA_OUD=0; VA_INGETROKKEN=0; VA_REDEN=''; VA_CONTROLE="$RTG_BACKUP_VERIFY"
  va_dag="$(date -u +%Y%m%d)"; va_groot=1
  if [ "$RTG_BACKUP_VERIFY" = volledig ] && [ "$(sed -n 1p "$ENVELOP_WERK/groot.dag" 2>/dev/null || true)" = "$va_dag" ]; then
    va_groot=0; VA_CONTROLE=nieuwste-volledig
  fi
  for va_s in $(stempels); do
    va_wijze="$RTG_BACKUP_VERIFY"
    if [ "$va_groot" = 0 ] && [ "$va_s" != "$stempel" ]; then va_wijze=licht; fi
    if [ -r "/backups/$va_s.manifest" ]; then
      ENVELOP_INGETROKKEN=0
      if envelop_controleer_set /backups "$va_s" "$va_wijze"; then VA_GOED=$((VA_GOED + 1))
      elif [ "$ENVELOP_INGETROKKEN" = 1 ]; then va_ingetrokken "set $va_s"
      else VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="set $va_s: $ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
      fi
    elif [ -r "/backups/$va_s.sha256" ]; then
      va_ongetekend set "$va_s"
      if [ "$va_groot" = 1 ] && ! envelop_som_klopt /backups "$va_s.sha256"; then
        VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="oude set $va_s: $ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
      fi
    fi
  done
  if [ -n "$RTG_BACKUP_OFFSITE_DIR" ] && [ -d "$RTG_BACKUP_OFFSITE_DIR" ]; then
    # De off-site map groeit zonder einde: hier wordt nooit iets verwijderd.
    # Elke byte narekenen gebeurt daarom voor de sets binnen de bewaartermijn
    # (die zijn uit de lokale kopie te herstellen als er iets mis is), en van een
    # dag die hier al is uitgedund alleen voor de laatste. Van de andere sets
    # worden handtekeningen, register en volledigheid gecontroleerd.
    va_grens="$(date -u -d "@$(($(date -u +%s) - RTG_BACKUP_RETENTION_DAYS * 86400))" +%Y%m%dT%H%M%SZ 2>/dev/null)" || va_grens=''
    va_laatste="$(for va_map in "$RTG_BACKUP_OFFSITE_DIR"/*/; do basename "$va_map"; done | sort -r | awk -F T '!($1 in d) { d[$1]; print }')"
    for va_map in "$RTG_BACKUP_OFFSITE_DIR"/*/; do
      va_s="$(basename "$va_map")"
      envelop_is_stempel "$va_s" || continue
      [ -r "$va_map.complete" ] || continue
      va_wijze="$RTG_BACKUP_VERIFY"
      if envelop_is_stempel "$va_grens" && envelop_voor "$va_s" "$va_grens"; then va_wijze=licht; fi
      if [ ! -e "/backups/$va_s.sha256" ] && ! printf '%s\n' "$va_laatste" | grep -qx "$va_s"; then va_wijze=licht; fi
      # de off-site set van deze ronde is bij het kopieren al byte voor byte gekeurd
      if [ "$va_groot" = 0 ]; then va_wijze=licht; fi
      if [ -r "$va_map$va_s.manifest" ]; then
        ENVELOP_INGETROKKEN=0
        if envelop_controleer_set "${va_map%/}" "$va_s" "$va_wijze"; then VA_GOED=$((VA_GOED + 1))
        elif [ "$ENVELOP_INGETROKKEN" = 1 ]; then va_ingetrokken "off-site set $va_s"
        else VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="off-site set $va_s: $ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
        fi
      else
        va_ongetekend 'off-site set' "$va_s"
        if [ "$va_wijze" != licht ] && ! envelop_som_klopt "${va_map%/}" "$va_s.sha256"; then
          VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="oude off-site set $va_s: $ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
        fi
      fi
    done
  fi
  if [ "$va_groot" = 1 ] && ! envelop_controleer_keten /backups; then
    VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="$ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
  fi
  if [ "$VA_AFGEKEURD" -ne 0 ]; then rm -f "$ENVELOP_WERK/groot.dag"; return 1; fi
  if [ "$va_groot" = 1 ]; then printf '%s\n' "$va_dag" > "$ENVELOP_WERK/groot.dag"; fi
}

# verzegel_gekeurd BASIS WAT BRON LEZER
#   BRON schrijft de klaartekst en gaat rechtstreeks de envelop in. LEZER keurt
#   in dezelfde gang: hij krijgt via een FIFO in het werkgeheugen precies de
#   bytes die worden verzegeld. Het aantal delen staat daarna in $ENVELOP_WERK/delen.
verzegel_gekeurd() {
  ENVELOP_TOETS_EERSTE=''
  rm -f "$ENVELOP_WERK/lezer.fifo" "$ENVELOP_WERK/lezer.rc"
  mkfifo "$ENVELOP_WERK/lezer.fifo"
  (
    vg_rc=0
    "$4" "$ENVELOP_WERK/lezer.fifo" >/dev/null 2>&1 || vg_rc=$?
    printf '%s\n' "$vg_rc" > "$ENVELOP_WERK/lezer.rc"
  ) &
  vg_pid=$!
  {
    vg_rc=0
    "$3" || vg_rc=$?
    printf '%s\n' "$vg_rc" > "$ENVELOP_WERK/bron.rc"
  } | tee "$ENVELOP_WERK/lezer.fifo" | envelop_verzegel_stroom "$1" "$RTG_BACKUP_PUBLIC_CERT_FILE" "$KEM_PUB" "$RTG_BACKUP_CHUNK_MB" ||
    envelop_stop 70 "$2 is niet te verzegelen"
  wait "$vg_pid" || true
  rm -f "$ENVELOP_WERK/lezer.fifo"
  [ "$(cat "$ENVELOP_WERK/bron.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "$2 is niet te maken"
  [ "$(cat "$ENVELOP_WERK/lezer.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "$2 is niet terug te lezen"
}
bron_app() { tar -czf - -C "$app_bron" .; }
lezer_app() { tar -tzf "$1"; }
# De motor vervangt zijn stand in een keer (schrijven, dan hernoemen). Een keer
# openen en doorlezen geeft dus altijd een hele stand, ook terwijl hij draait.
bron_geld() { cat "$RTG_BACKUP_MOTOR_DIR/state.json"; }
lezer_geld() { tail -c 1024 "$1" > "$ENVELOP_WERK/geld.staart"; }

# De momentopname van de sleutelmap: alleen publiek materiaal en de verzegelde
# sleutelpakketten. Hij wordt meteen gekeurd zoals een herstel dat doet.
momentopname() {
  tar -cf "$1" -C "$RTG_BACKUP_KEYS_DIR" sleutelregister sleutelregister.sig.ed25519 sleutelregister.sig.slhdsa256s \
    wortel.ed25519.pub wortel.slhdsa256s.pub sleutels pakketten 2>/dev/null ||
    envelop_stop 70 "de sleutelmap is niet mee te nemen in de set (ontbreekt de map sleutels of pakketten?)"
  rm -rf "$ENVELOP_WERK/momentopname"
  envelop_sleutelmap_uit_tar "$1" "$ENVELOP_WERK/momentopname" ||
    envelop_stop 70 "de sleutelmap bevat bestanden die er niet in horen; een herstel zou deze momentopname weigeren"
  rm -rf "$ENVELOP_WERK/momentopname"
}

# De regels die elk manifest deelt: welke envelop, naar wie en door wie getekend.
manifest_kop() {
  printf '%s\n' "$1"
  printf 'stempel=%s\n' "$2"
  printf 'envelop=%s\n' "$ENVELOP_SUITE"
  printf 'ontvanger-klassiek=%s:%s\n' "$CERT_SOORT" "$CERT_ID"
  printf 'ontvanger-postquantum=%s:%s\n' "$ENVELOP_KEM" "$KEM_ID"
  printf 'teken-klassiek=%s:%s\n' "$ENVELOP_ED_ALG" "$ED_ID"
  printf 'teken-postquantum=ML-DSA-87:%s\n' "$PQ_ID"
  printf 'register=%s\n' "$ENVELOP_REGISTER_NR"
  printf 'openssl=%s\n' "$ENVELOP_OPENSSL"
}

# Dekt de laatst gemaakte sleutelset de sleutels van NU? Vergeleken wordt met het
# ondertekende bewijsstuk daarvan: elk sleutelbestand van de app en de sleutel
# waarmee de motor zijn geldstand op dit moment verzegelt. De sleutels uit
# env.productie vergelijkt de app (zie schrijf_stand).
# sleutelset_stand MOTORSLEUTEL -> "<gedekt|verouderd|ontbreekt> <stempel|->"
sleutelset_stand() {
  st_stuk=''
  for st_f in /backups/uitvoeringen/*-sleutelset.uitvoering; do
    if [ -r "$st_f" ] && [ "$(envelop_veld "$st_f" uitslag)" = geslaagd ]; then st_stuk="$st_f"; fi
  done
  if [ -z "$st_stuk" ]; then echo 'ontbreekt -'; return 0; fi
  envelop_omgeving_veld "$st_stuk" > "$ENVELOP_WERK/sleutelset.omgeving"
  cp "$ENVELOP_WERK/sleutels.nu" "$ENVELOP_WERK/sleutels.eis"
  if [ "$1" != '-' ]; then printf 'motor-sleutel=%s\n' "$1" >> "$ENVELOP_WERK/sleutels.eis"; fi
  if [ -z "$(envelop_regels_missen "$ENVELOP_WERK/sleutels.eis" "$st_stuk")" ]; then st_uit=gedekt; else st_uit=verouderd; fi
  printf '%s %s\n' "$st_uit" "$(envelop_veld "$st_stuk" stempel)"
}

ronde_hybride() {
  stempel="$1"
  laad_sleutels
  rh_begin="$(date -u +%s)"
  rh_vrij="$(envelop_werk_vrij_mb)"
  case "$rh_vrij" in ''|*[!0-9]*) rh_vrij=0 ;; esac
  [ "$rh_vrij" -ge $((RTG_BACKUP_CHUNK_MB + 8)) ] ||
    envelop_stop 73 "de werkmap heeft $rh_vrij MiB vrij en een deel vraagt $RTG_BACKUP_CHUNK_MB MiB; verklein RTG_BACKUP_CHUNK_MB of vergroot de tmpfs"

  # De dump stroomt rechtstreeks de envelop in; er staat geen klaartekst op de
  # back-upschijf. Het eerste deel bevat de inhoudsopgave en wordt gekeurd
  # voordat er iets wordt verzegeld.
  pg_basis="/backups/postgres/${stempel}.dump.pq"
  ENVELOP_TOETS_EERSTE=toets_dump
  rm -f "$ENVELOP_WERK/bron.rc" "$ENVELOP_WERK/rijen" "$ENVELOP_WERK/dump.begonnen" "$ENVELOP_WERK/dump.inhoud"
  if ! bron_dump | envelop_verzegel_stroom "$pg_basis" "$RTG_BACKUP_PUBLIC_CERT_FILE" "$KEM_PUB" "$RTG_BACKUP_CHUNK_MB"; then
    # Elke oorzaak vraagt iets anders van wie dit leest. Zonder bron.rc is psql niet tot pg_dump gekomen.
    [ -e "$ENVELOP_WERK/bron.rc" ] || envelop_stop 70 "de database is niet te lezen (host $PGHOST); er is geen back-up gemaakt"
    [ ! -e "$ENVELOP_WERK/dump.inhoud" ] || envelop_stop 70 "de inhoudsopgave van de databasedump past niet in een deel van $RTG_BACKUP_CHUNK_MB MiB; verhoog RTG_BACKUP_CHUNK_MB"
    [ -e "$ENVELOP_WERK/dump.begonnen" ] || envelop_stop 70 "pg_dump gaf niets terug (host $PGHOST); er is geen back-up gemaakt"
    envelop_stop 70 "de databasedump is niet te verzegelen; de melding hierboven zegt waarom (is de back-upschijf vol?)"
  fi
  [ "$(cat "$ENVELOP_WERK/bron.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "pg_dump is mislukt; er wordt geen halve dump bewaard"
  rh_db="$(cat "$ENVELOP_WERK/delen")"
  rh_rijen="$(envelop_rijen_som "$ENVELOP_WERK/rijen")"

  rh_app=0
  app_basis="/backups/app/${stempel}.tar.gz.pq"
  rh_onvolledig=''
  zoek_appdag || rh_onvolledig="$ENVELOP_APPDAG_DICHT"
  if [ -n "$app_bron" ]; then
    verzegel_gekeurd "$app_basis" "het app-archief" bron_app lezer_app
    rh_app="$(cat "$ENVELOP_WERK/delen")"
  elif [ -z "$rh_onvolledig" ]; then
    echo "[backup] waarschuwing: nog geen atomisch afgeronde app-back-up gevonden" >&2
  fi

  # De geldstand van de motor, NA de databasedump. Een grootboek dat iets nieuwer
  # is dan de database werkt de app zelf bij: de motor is leidend en een
  # herhaalde boeking telt niet dubbel. Een ouder grootboek zou betalingen kwijt
  # zijn die in de database wel staan.
  rh_geld=0; rh_genesis='-'; rh_gsleutel='-'
  geld_basis="/backups/geld/${stempel}.json.pq"
  if [ -z "$RTG_BACKUP_MOTOR_DIR" ]; then
    envelop_waarschuw "RTG_BACKUP_MOTOR_DIR is niet gezet; de geldstand van de motor zit NIET in deze set"
  elif ! head -c 1 "$RTG_BACKUP_MOTOR_DIR/state.json" >/dev/null 2>&1; then
    rh_onvolledig="${rh_onvolledig:+$rh_onvolledig, }de geldstand van de motor ontbreekt of is niet te lezen"
  else
    verzegel_gekeurd "$geld_basis" "de geldstand" bron_geld lezer_geld
    if [ "$(envelop_geld_veld "$ENVELOP_WERK/geld.staart" formaat)" = "$ENVELOP_GELD_FORMAAT" ]; then
      rh_genesis="$(envelop_geld_veld "$ENVELOP_WERK/geld.staart" genesisId)"
      rh_gsleutel="$(envelop_geld_veld "$ENVELOP_WERK/geld.staart" keyId)"
    fi
    if [ "${rh_genesis:--}" != '-' ] && [ "${rh_gsleutel:--}" != '-' ]; then rh_geld="$(cat "$ENVELOP_WERK/delen")"
    else
      rh_genesis='-'; rh_gsleutel='-'
      rh_onvolledig="${rh_onvolledig:+$rh_onvolledig, }de geldstand van de motor heeft een formaat dat deze back-up niet kent"
      rm -f "/backups/geld/.${stempel}.json.pq."*
    fi
    if [ -e "$RTG_BACKUP_MOTOR_DIR/kluis.json" ]; then
      envelop_waarschuw "de motor heeft ook een recordkluis (kluis.json); niets in RTG gebruikt die en hij zit niet in deze set"
    fi
  fi

  # Van de sleutelbestanden van de app gaan alleen controlegetallen mee.
  envelop_sleutelbestanden /app-data > "$ENVELOP_WERK/sleutels.nu" ||
    rh_onvolledig="${rh_onvolledig:+$rh_onvolledig, }$ENVELOP_REDEN"

  # De set draagt een momentopname van de sleutelmap mee, zodat hij ook over
  # jaren nog te controleren en te openen is.
  rh_tar="/backups/sleutels/.${stempel}.sleutels.tar.tmp"
  momentopname "$rh_tar"

  envelop_publiceer "$pg_basis" "$rh_db" || envelop_stop 70 "de delen van de databasedump zijn niet te publiceren"
  if [ "$rh_app" -gt 0 ]; then
    envelop_publiceer "$app_basis" "$rh_app" || envelop_stop 70 "de delen van het app-archief zijn niet te publiceren"
  fi
  if [ "$rh_geld" -gt 0 ]; then
    envelop_publiceer "$geld_basis" "$rh_geld" || envelop_stop 70 "de delen van de geldstand zijn niet te publiceren"
  fi
  mv "$rh_tar" "/backups/sleutels/${stempel}.sleutels.tar"

  rh_som="/backups/.${stempel}.sha256.nieuw"
  (
    cd /backups
    rh_i=1
    while [ "$rh_i" -le "$rh_db" ]; do sha256sum "postgres/${stempel}.dump.pq.$(printf '%04d' "$rh_i")"; rh_i=$((rh_i + 1)); done
    sha256sum "postgres/${stempel}.dump.pq.kem"
    rh_i=1
    while [ "$rh_i" -le "$rh_app" ]; do sha256sum "app/${stempel}.tar.gz.pq.$(printf '%04d' "$rh_i")"; rh_i=$((rh_i + 1)); done
    if [ "$rh_app" -gt 0 ]; then sha256sum "app/${stempel}.tar.gz.pq.kem"; fi
    rh_i=1
    while [ "$rh_i" -le "$rh_geld" ]; do sha256sum "geld/${stempel}.json.pq.$(printf '%04d' "$rh_i")"; rh_i=$((rh_i + 1)); done
    if [ "$rh_geld" -gt 0 ]; then sha256sum "geld/${stempel}.json.pq.kem"; fi
    sha256sum "sleutels/${stempel}.sleutels.tar"
  ) > "$rh_som"

  rh_m="/backups/.${stempel}.manifest.nieuw"
  {
    manifest_kop "$ENVELOP_MANIFEST_KOP" "$stempel"
    printf 'database-delen=%s\napp-delen=%s\n' "$rh_db" "$rh_app"
    printf 'geld-delen=%s\ngeld-genesis=%s\ngeld-sleutel=%s\n' "$rh_geld" "$rh_genesis" "$rh_gsleutel"
    printf 'deel-mb=%s\n' "$RTG_BACKUP_CHUNK_MB"
    printf 'pg-dump=%s\n' "$(envelop_tekst "$(pg_dump --version)")"
    printf 'rijen=%s\n' "$rh_rijen"
    cat "$ENVELOP_WERK/sleutels.nu"
    printf 'sha256-lijst=%s\n' "$(envelop_sha256 "$rh_som")"
  } > "$rh_m"
  envelop_teken teken "$rh_m" "$ED_PRIVE" "$PQ_PRIVE" || envelop_stop 70 "het manifest is niet te ondertekenen; de set wordt niet gepubliceerd"
  # Het manifest verschijnt als laatste: tot dat moment is de set niet af.
  mv "$rh_m.sig.ed25519" "/backups/${stempel}.manifest.sig.ed25519"
  mv "$rh_m.sig.mldsa87" "/backups/${stempel}.manifest.sig.mldsa87"
  mv "$rh_som" "/backups/${stempel}.sha256"
  mv "$rh_m" "/backups/${stempel}.manifest"
  envelop_controleer_set /backups "$stempel" licht ||
    envelop_stop 70 "de zojuist gemaakte set doorstaat zijn eigen controle niet: $ENVELOP_REDEN"

  kopieer_offsite "$stempel"
  wisproef_offsite "$stempel"
  opschonen

  rh_uitslag=geslaagd; rh_rc=0; rh_tekst="hybride set gemaakt en gecontroleerd"
  if ! verifieer_alles; then rh_uitslag=afwijking; rh_rc=65; rh_tekst="set gemaakt, maar de controle vond een afwijking: $VA_REDEN"
  elif [ -n "$rh_onvolledig" ]; then rh_uitslag=afwijking; rh_rc=65; rh_tekst="set gemaakt, maar niet volledig: $rh_onvolledig"
  elif [ "$VA_INGETROKKEN" -gt 0 ]; then rh_tekst="$rh_tekst; $VA_INGETROKKEN oudere sets dragen een ingetrokken ondertekensleutel en worden bij herstel geweigerd"
  fi
  rh_sleutelset="$(sleutelset_stand "$rh_gsleutel")"
  printf '%s\n' "$rh_sleutelset" > "$ENVELOP_WERK/sleutelset.stand"
  case "$rh_sleutelset" in
    gedekt*) ;;
    verouderd*) envelop_waarschuw "de laatste sleutelset (${rh_sleutelset#* }) dekt de sleutels van nu niet meer; maak een nieuwe" ;;
    *) envelop_waarschuw "er is nog nooit een sleutelset gemaakt; gaat deze server verloren, dan is geen enkele back-up meer te lezen" ;;
  esac
  {
    printf 'envelop=%s\n' "$ENVELOP_SUITE"
    printf 'duur-seconden=%s\n' "$(($(date -u +%s) - rh_begin))"
    printf 'database-delen=%s\ndatabase-bytes=%s\n' "$rh_db" "$(som_bytes "$pg_basis" "$rh_db")"
    printf 'app-delen=%s\napp-bytes=%s\n' "$rh_app" "$(som_bytes "$app_basis" "$rh_app")"
    printf 'geld-delen=%s\ngeld-bytes=%s\n' "$rh_geld" "$(som_bytes "$geld_basis" "$rh_geld")"
    printf 'sleutelset=%s\n' "$rh_sleutelset"
    printf 'off-site=%s\noff-site-wisproef=%s\n' "$(if [ -n "$RTG_BACKUP_OFFSITE_DIR" ]; then echo ja; else echo nee; fi)" "$WISPROEF"
    printf 'controle=%s\nsets-goed=%s\nsets-afgekeurd=%s\nsets-zonder-handtekening=%s\nsets-ingetrokken-sleutel=%s\n' \
      "$VA_CONTROLE" "$VA_GOED" "$VA_AFGEKEURD" "$VA_OUD" "$VA_INGETROKKEN"
    if [ "$va_groot" = 1 ]; then printf 'bewijsstukken=%s\n' "${ENVELOP_STUKKEN:-0}"; fi
    printf 'app-van=%s\n' "$(sed -n 1p "$ENVELOP_WERK/app.van")"
  } > "$ENVELOP_WERK/metingen"
  envelop_uitvoering /backups backup "$stempel" "$rh_uitslag" "$rh_tekst" "$ED_PRIVE" "$PQ_PRIVE" "$ED_ID" "$PQ_ID" "$ENVELOP_WERK/metingen" ||
    envelop_stop 70 "het bewijsstuk van deze uitvoering is niet te ondertekenen"
  kopieer_bewijs_offsite || { rh_uitslag=afwijking; rh_rc=65; rh_tekst="het bewijsstuk is niet naar de off-site plek gekopieerd"; }
  printf '%s\n' "$rh_tekst" > "$ENVELOP_WERK/reden"
  if [ "$rh_rc" -eq 0 ]; then
    echo "[backup] controle: $VA_GOED sets goed, $VA_OUD zonder handtekening, $VA_INGETROKKEN onder een ingetrokken sleutel, $VA_AFGEKEURD afgekeurd"
    echo "[backup] compleet: $stempel (hybride envelop $ENVELOP_SUITE: AES-256-GCM, $CERT_SOORT + $ENVELOP_KEM; ondertekend $ENVELOP_ED_ALG + ML-DSA-87)"
  else
    echo "[backup] set $stempel is gemaakt, maar: $rh_tekst" >&2
  fi
  return "$rh_rc"
}

# De sleutelset: alles wat een NIEUWE server nodig heeft om de back-ups te kunnen
# lezen. Dat zijn de sleutelbestanden uit de datamap en de geheimen van de server
# (losse bestanden onder RTG_BACKUP_GEHEIMEN_DIR). Dezelfde envelop, dezelfde
# sleutelhouders en dezelfde handtekeningen als een back-up, maar een andere
# plek: ligt hij naast de back-ups, dan is er niets gescheiden.
maak_sleutelset() {
  stempel="$1"; ms_doel="$RTG_BACKUP_SLEUTELSET"
  for ms_f in /backups /app-data ${RTG_BACKUP_OFFSITE_DIR:+"$RTG_BACKUP_OFFSITE_DIR"}; do
    case "$ms_doel/" in "$ms_f"/*) envelop_stop 78 "$ms_doel ligt onder $ms_f; een sleutelset hoort nooit bij de back-ups of de gegevens" ;; esac
  done
  envelop_beschrijfbaar "$ms_doel" || envelop_stop 78 "RTG_BACKUP_SLEUTELSET ($ms_doel) is geen beschrijfbare map"
  [ -z "$(ls -A "$ms_doel")" ] || envelop_stop 73 "$ms_doel is niet leeg; geef elke sleutelset een eigen, lege map"

  ms_werk="$ENVELOP_WERK/set"
  mkdir -p "$ms_werk/app" "$ms_werk/server"
  envelop_sleutelbestanden /app-data > "$ENVELOP_WERK/sleutels.nu" || envelop_stop 78 "$ENVELOP_REDEN"
  for ms_naam in $(sed -n 's/^sleutelbestand=\([^ ]*\) .*/\1/p' "$ENVELOP_WERK/sleutels.nu" | sort -u); do
    cp "/app-data/$ms_naam" "$ms_werk/app/$ms_naam" || envelop_stop 70 "sleutelbestand $ms_naam is niet te kopieren"
  done
  for ms_f in "$RTG_BACKUP_GEHEIMEN_DIR"/*; do
    [ -f "$ms_f" ] || continue
    ms_naam="$(basename "$ms_f")"
    case "$ms_naam" in *[!A-Za-z0-9._-]*) envelop_stop 78 "een geheim met een onverwachte naam past niet in de sleutelset" ;; esac
    cp "$ms_f" "$ms_werk/server/$ms_naam" || envelop_stop 78 "$ms_naam is niet te lezen; de sleutelset zou onvolledig zijn"
  done
  (cd "$ms_werk" && find app server -type f | sort | sed 's/^/inhoud=/') > "$ENVELOP_WERK/set.inhoud"
  grep -q '^inhoud=server/' "$ENVELOP_WERK/set.inhoud" ||
    envelop_stop 78 "er zijn geen geheimen van de server gevonden onder $RTG_BACKUP_GEHEIMEN_DIR; gebruik npm run live:sleutelset"
  cp "$ENVELOP_WERK/sleutels.nu" "$ENVELOP_WERK/set.dekking"
  if [ -r "$ms_werk/server/motor_state_key" ]; then
    sed -n 's/^\([A-Za-z0-9._-]\{1,40\}\):[0-9A-Fa-f]\{64\}$/motor-sleutel=\1/p' "$ms_werk/server/motor_state_key" >> "$ENVELOP_WERK/set.dekking"
  fi
  if [ -r "$ms_werk/server/env.productie" ]; then
    envelop_omgevingssleutels "$ms_werk/server/env.productie" >> "$ENVELOP_WERK/set.dekking" ||
      envelop_stop 70 "de controlegetallen van de sleutels in env.productie zijn niet te berekenen"
  else
    envelop_waarschuw "env.productie zit niet in deze sleutelset; de opslagsleutel en de kluissleutel dan ook niet"
  fi
  # Een sleutelset die de geldstand van nu niet opent, is niet compleet.
  if [ -n "$RTG_BACKUP_MOTOR_DIR" ] && [ -r "$RTG_BACKUP_MOTOR_DIR/state.json" ]; then
    ms_k="$(envelop_geld_veld "$RTG_BACKUP_MOTOR_DIR/state.json" keyId)"
    grep -qxF "motor-sleutel=$ms_k" "$ENVELOP_WERK/set.dekking" ||
      envelop_stop 78 "de sleutel waarmee de motor zijn geldstand verzegelt ($ms_k) zit niet in motor_state_key; de sleutelset zou onvolledig zijn"
  fi

  ENVELOP_TOETS_EERSTE=''
  {
    ms_rc=0
    tar -cf - -C "$ms_werk" app server || ms_rc=$?
    printf '%s\n' "$ms_rc" > "$ENVELOP_WERK/bron.rc"
  } | envelop_verzegel_stroom "$ms_doel/sleutelset.pq" "$RTG_BACKUP_PUBLIC_CERT_FILE" "$KEM_PUB" "$RTG_BACKUP_CHUNK_MB" ||
    envelop_stop 70 "de sleutelset is niet te verzegelen"
  [ "$(cat "$ENVELOP_WERK/bron.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "de sleutelset is niet te maken"
  find "$ms_werk" -type f | while IFS= read -r ms_f; do envelop_wis "$ms_f"; done
  rm -rf "$ms_werk"
  ms_n="$(cat "$ENVELOP_WERK/delen")"
  envelop_publiceer "$ms_doel/sleutelset.pq" "$ms_n" || envelop_stop 70 "de sleutelset is niet te publiceren"
  momentopname "$ms_doel/sleutelmap.tar"
  ms_m="$ms_doel/sleutelset.manifest"
  {
    manifest_kop "$ENVELOP_SLEUTELSET_KOP" "$stempel"
    printf 'delen=%s\n' "$ms_n"
    (cd "$ms_doel" && sha256sum sleutelset.pq.* sleutelmap.tar) | sed 's/^\([0-9a-f]\{64\}\)  /bestand=\1 /'
    cat "$ENVELOP_WERK/set.inhoud" "$ENVELOP_WERK/set.dekking"
  } > "$ms_m"
  envelop_teken teken "$ms_m" "$ED_PRIVE" "$PQ_PRIVE" || envelop_stop 70 "het manifest van de sleutelset is niet te ondertekenen"
  envelop_controleer_sleutelset "$ms_doel" || envelop_stop 70 "de zojuist gemaakte sleutelset doorstaat zijn eigen controle niet: $ENVELOP_REDEN"
  slot_nemen
  cat "$ENVELOP_WERK/set.inhoud" "$ENVELOP_WERK/set.dekking" > "$ENVELOP_WERK/metingen"
  envelop_uitvoering /backups sleutelset "$stempel" geslaagd "sleutelset gemaakt en gecontroleerd" "$ED_PRIVE" "$PQ_PRIVE" "$ED_ID" "$PQ_ID" "$ENVELOP_WERK/metingen" ||
    envelop_stop 70 "het bewijsstuk van deze sleutelset is niet te ondertekenen"
  kopieer_bewijs_offsite || envelop_waarschuw "het bewijsstuk is niet naar de off-site plek gekopieerd; de volgende ronde probeert het opnieuw"
  echo "[backup] sleutelset $stempel is gemaakt met $(grep -c . "$ENVELOP_WERK/set.inhoud") bestanden en staat in $ms_doel"
  echo "[backup] bewaar hem buiten deze server EN gescheiden van de back-ups; hij gaat alleen open met de sleutelhouders samen"
}

versleutel() {
  bron="$1"; doel="$2"
  openssl cms -encrypt -binary -aes-256-gcm -in "$bron" -out "$doel" -outform DER "$RTG_BACKUP_PUBLIC_CERT_FILE"
  openssl cms -cmsout -inform DER -in "$doel" -noout >/dev/null
  rm -f "$bron"
}

# De envelop van voor de hybride: alleen RSA, of helemaal geen versleuteling.
# Ongewijzigd gelaten zodat een bestaande opstelling blijft werken, maar nooit
# zonder dat het er staat en nooit zonder waarschuwing.
ronde_klassiek() {
  stempel="$1"
  if [ "$RTG_BACKUP_ENVELOP" = klassiek ]; then
    envelop_waarschuw "ALLEEN KLASSIEK versleuteld (RSA): wie deze set nu kopieert, kan hem later met een kwantumcomputer lezen. Zet RTG_BACKUP_ENVELOP=hybride na de sleutelceremonie."
  else
    envelop_waarschuw "deze back-up is NIET versleuteld; alleen bedoeld voor een ontwikkelmachine"
  fi
  if [ -n "$RTG_BACKUP_MOTOR_DIR" ]; then
    envelop_waarschuw "de geldstand van de motor zit NIET in deze set; alleen de hybride envelop neemt het grootboek mee"
  fi
  pg_tmp="/backups/postgres/.${stempel}.dump.tmp"
  pg_doel="/backups/postgres/${stempel}.dump"
  app_tmp=""
  app_doel=""

  rm -f "$pg_tmp"
  pg_dump --format=custom --compress=6 --no-owner --no-privileges --file="$pg_tmp"
  pg_restore --list "$pg_tmp" >/dev/null
  if [ "$RTG_BACKUP_ENVELOP" = klassiek ]; then
    pg_doel="$pg_doel.cms"
    versleutel "$pg_tmp" "$pg_doel"
  else
    mv "$pg_tmp" "$pg_doel"
  fi

  rk_tekst="set gemaakt met envelop $RTG_BACKUP_ENVELOP"; rk_rc=0
  zoek_appdag || { rk_tekst="set gemaakt, maar niet volledig: $ENVELOP_APPDAG_DICHT"; rk_rc=65; }
  if [ -n "$app_bron" ]; then
    app_tmp="/backups/app/.${stempel}.tar.gz.tmp"
    app_doel="/backups/app/${stempel}.tar.gz"
    rm -f "$app_tmp"
    tar -czf "$app_tmp" -C "$app_bron" .
    tar -tzf "$app_tmp" >/dev/null
    if [ "$RTG_BACKUP_ENVELOP" = klassiek ]; then
      app_doel="$app_doel.cms"
      versleutel "$app_tmp" "$app_doel"
    else
      mv "$app_tmp" "$app_doel"
    fi
    (cd /backups && sha256sum "postgres/$(basename "$pg_doel")" "app/$(basename "$app_doel")") > "/backups/${stempel}.sha256"
  else
    if [ "$rk_rc" -eq 0 ]; then echo "[backup] waarschuwing: nog geen atomisch afgeronde app-back-up gevonden" >&2; fi
    (cd /backups && sha256sum "postgres/$(basename "$pg_doel")") > "/backups/${stempel}.sha256"
  fi

  kopieer_offsite "$stempel"
  opschonen
  label=""
  if [ "$RTG_BACKUP_ENVELOP" = klassiek ]; then label=" (AES-256-GCM versleuteld)"; fi
  printf '%s\n' "$rk_tekst" > "$ENVELOP_WERK/reden"
  if [ "$rk_rc" -eq 0 ]; then echo "[backup] compleet: $stempel$label"
  else echo "[backup] $stempel$label: $rk_tekst" >&2; fi
  return "$rk_rc"
}

if [ -n "$RTG_BACKUP_SLEUTELSET" ]; then
  maak_sleutelset "$(envelop_nu)"
  exit 0
fi

wachttijd() {
  wt_over=$(($1 + RTG_BACKUP_INTERVAL - $2))
  if [ "$wt_over" -lt 60 ]; then wt_over=60; fi
  if [ "$wt_over" -gt "$RTG_BACKUP_INTERVAL" ]; then wt_over="$RTG_BACKUP_INTERVAL"; fi
  echo "$wt_over"
}

while :; do
  ronde_begin="$(date -u +%s)"
  slot_nemen
  ruim_resten
  # De stempel wordt pas onder het slot genomen en is nooit die van een
  # bestaande set: twee rondes kunnen dus niet in elkaars bestanden schrijven.
  stempel_nu="$(envelop_nu)"
  while [ -e "/backups/$stempel_nu.sha256" ] || [ -e "/backups/$stempel_nu.manifest" ]; do
    sleep 1
    stempel_nu="$(envelop_nu)"
  done
  rm -f "$ENVELOP_WERK/reden" "$ENVELOP_WERK/sleutelset.stand" "$ENVELOP_WERK/sleutelset.omgeving"
  # De ronde draait in een subshell met een eigen set -e: een fout breekt de
  # ronde af, niet de sidecar. Zo kan de mislukking worden vastgelegd en
  # gemeld, en volgt er een nieuwe poging.
  set +e
  (
    set -e
    if [ "$RTG_BACKUP_ENVELOP" = hybride ]; then ronde_hybride "$stempel_nu"; else ronde_klassiek "$stempel_nu"; fi
  )
  ronde_rc=$?
  set -e
  ronde_reden="$(sed -n 1p "$ENVELOP_WERK/reden" 2>/dev/null || true)"
  case "$ronde_rc" in
    0) schrijf_stand geslaagd "$stempel_nu" "$ronde_reden" ;;
    65) schrijf_stand afwijking "$stempel_nu" "$ronde_reden" ;;
    *)
      [ -n "$ronde_reden" ] || ronde_reden="de ronde is afgebroken met code $ronde_rc"
      echo "[backup] MISLUKT: $ronde_reden" >&2
      ruim_resten
      if [ "$RTG_BACKUP_ENVELOP" = hybride ]; then
        # Ook een mislukking krijgt een ondertekend bewijsstuk in de keten. De
        # sleutels kunnen sinds de start van de sidecar zijn vervangen; daarom
        # worden ze hier opnieuw gelezen. Passen ze niet bij elkaar, dan komt er
        # geen stuk: een verkeerd stuk zou de keten blijvend breken.
        (
          laad_sleutels
          envelop_uitvoering /backups backup "$stempel_nu" mislukt "$ronde_reden" "$ED_PRIVE" "$PQ_PRIVE" "$ED_ID" "$PQ_ID"
        ) ||
          envelop_waarschuw "de mislukking is niet als bewijsstuk vast te leggen"
        kopieer_bewijs_offsite || true
      fi
      schrijf_stand mislukt "$stempel_nu" "$ronde_reden"
      ;;
  esac
  slot_los
  if [ "$RTG_BACKUP_ONCE" = "1" ]; then exit "$ronde_rc"; fi
  # Van begin tot begin: een lange ronde schuift de volgende niet op. Duurt een
  # ronde langer dan het interval, dan is er toch even rust.
  wacht="$(wachttijd "$ronde_begin" "$(date -u +%s)")"
  case "$ronde_rc" in 0|65) ;; *) wacht="$RTG_BACKUP_RETRY_INTERVAL" ;; esac
  sleep "$wacht" &
  wait $! || true
done
