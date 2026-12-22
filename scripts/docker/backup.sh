#!/bin/sh
# Volledige self-hosted back-up: een gevalideerde PostgreSQL-dump plus de
# laatste door de app atomisch afgeronde bestandsback-up. Uitvoer staat buiten
# de containers in RTG_BACKUP_HOST_DIR (standaard ./backups).
#
# Drie enveloppen, en er is geen stille weg van de ene naar de andere:
#   hybride   klassiek EN post-quantum, ondertekend (scripts/docker/backup-envelop.sh).
#             De standaard zodra er sleutels zijn geconfigureerd. Ontbreekt er
#             iets, dan stopt de ronde; er komt GEEN klassieke set in de plaats.
#   klassiek  alleen RSA + AES-256-GCM, zoals voorheen. Alleen als het er met
#             zoveel woorden staat (RTG_BACKUP_ENVELOP=klassiek) en met een
#             waarschuwing bij elke ronde.
#   geen      onversleuteld, voor een ontwikkelmachine zonder sleutels.
set -eu
umask 077

: "${PGHOST:=postgres}"
: "${PGUSER:=rtg}"
: "${PGDATABASE:=rtg}"
: "${PGPASSWORD_FILE:=/run/secrets/postgres_password}"
: "${RTG_BACKUP_INTERVAL:=86400}"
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
: "${RTG_BACKUP_STATUS_FILE:=/backups/rtg-backup.stand}"
: "${RTG_BACKUP_KEUR:=0}"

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

LAATSTE_GESLAAGD='-'
STAND_GESCHREVEN=0
# De keuring voor een uitrol (RTG_BACKUP_KEUR=1): dezelfde startcontroles met
# het echte sleutelmateriaal, zonder iets te schrijven. De stand is op dat
# moment van de sidecar die nog draait.
if [ "$RTG_BACKUP_KEUR" = 1 ]; then STAND_GESCHREVEN=1; fi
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
  {
    printf '%s\n' "$ENVELOP_STAND_KOP"
    printf 'bijgewerkt=%s\n' "$(envelop_nu)"
    printf 'envelop=%s\n' "$RTG_BACKUP_ENVELOP"
    printf 'laatste-poging=%s\n' "$2"
    printf 'laatste-uitslag=%s\n' "$1"
    printf 'laatste-geslaagd=%s\n' "$LAATSTE_GESLAAGD"
    printf 'interval=%s\n' "$RTG_BACKUP_INTERVAL"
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
  echo "[backup] keuring geslaagd: envelop $RTG_BACKUP_ENVELOP is met deze sleutels te maken; er is niets geschreven"
  exit 0
fi
PGPASSWORD="$(tr -d '\r\n' < "$PGPASSWORD_FILE")"
export PGHOST PGUSER PGDATABASE PGPASSWORD

mkdir -p /backups/postgres /backups/app /backups/sleutels
chmod 700 /backups /backups/postgres /backups/app /backups/sleutels 2>/dev/null || true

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
slot_los() { exec 9>&- 2>/dev/null || true; }

stempels() {
  { ls /backups 2>/dev/null; ls /backups/postgres 2>/dev/null; ls /backups/app 2>/dev/null; ls /backups/sleutels 2>/dev/null; } |
    sed -n 's/^\([0-9]\{8\}T[0-9]\{6\}Z\)\..*$/\1/p' | sort -u
}

verwijder_set() {
  rm -f "/backups/postgres/$1".dump* "/backups/app/$1".tar.gz* "/backups/sleutels/$1.sleutels.tar" \
    "/backups/$1.sha256" "/backups/$1.manifest" "/backups/$1.manifest.sig.ed25519" "/backups/$1.manifest.sig.mldsa87"
}

# Resten van een hard afgebroken vorige ronde kunnen juist nog plaintext zijn.
# Het slot hierboven maakt dat geen enkele .tmp bij een levende tweede taak hoort.
ruim_resten() {
  find /backups/postgres /backups/app /backups/sleutels -maxdepth 1 -type f -name '.*.tmp' -exec rm -f {} \;
  find /backups -maxdepth 1 -type f -name '.*.nieuw*' -exec rm -f {} \;
  # Het manifest is het laatste dat verschijnt. Een hybride set zonder manifest
  # is dus nooit af geweest en is ook nooit off-site gezet.
  for rr_s in $(stempels); do
    if [ -e "/backups/$rr_s.manifest" ]; then continue; fi
    rr_half=0
    for rr_f in "/backups/postgres/$rr_s.dump.pq."* "/backups/app/$rr_s.tar.gz.pq."* "/backups/sleutels/$rr_s.sleutels.tar" "/backups/$rr_s.manifest.sig."*; do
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
opschonen() {
  os_grens="$(date -u -d "@$(($(date -u +%s) - RTG_BACKUP_RETENTION_DAYS * 86400))" +%Y%m%dT%H%M%SZ 2>/dev/null)" || return 0
  envelop_is_stempel "$os_grens" || return 0
  for os_s in $(stempels); do
    if envelop_voor "$os_s" "$os_grens"; then verwijder_set "$os_s"; fi
  done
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
  mkdir -p "$tijdelijk/postgres" "$tijdelijk/app" "$tijdelijk/sleutels"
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

toets_dump() { pg_restore --list "$1" >/dev/null 2>&1; }

# De automatische controle na elke ronde: van ELKE bewaarde set, hier en
# off-site, de handtekeningen, het register en (bij "volledig") elke byte, en
# daarna de keten van bewijsstukken. Dit vraagt geen privesleutel.
# Een set onder een ingetrokken ONDERTEKENsleutel is niet beschadigd maar ook
# niet meer te vertrouwen: hij telt apart, wordt elke ronde genoemd en gaat bij
# herstel niet door. Hij maakt de ronde niet rood, want onveranderbare off-site
# opslag kan hem niet weghalen en dan zou de stand nooit meer groen worden.
va_ingetrokken() {
  VA_INGETROKKEN=$((VA_INGETROKKEN + 1))
  echo "[backup] INGETROKKEN $1: $ENVELOP_REDEN; deze set wordt bij herstel geweigerd" >&2
}

verifieer_alles() {
  VA_GOED=0; VA_AFGEKEURD=0; VA_OUD=0; VA_INGETROKKEN=0; VA_REDEN=''
  for va_s in $(stempels); do
    if [ -r "/backups/$va_s.manifest" ]; then
      ENVELOP_INGETROKKEN=0
      if envelop_controleer_set /backups "$va_s" "$RTG_BACKUP_VERIFY"; then VA_GOED=$((VA_GOED + 1))
      elif [ "$ENVELOP_INGETROKKEN" = 1 ]; then va_ingetrokken "set $va_s"
      else VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="set $va_s: $ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
      fi
    elif [ -r "/backups/$va_s.sha256" ]; then
      # Een set van voor de hybride envelop draagt geen handtekening. Hij telt
      # apart, zodat niemand hem voor een gecontroleerde set aanziet.
      VA_OUD=$((VA_OUD + 1))
      if ! (cd /backups && sha256sum -c "$va_s.sha256" >/dev/null 2>&1); then
        VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="oude set $va_s: een bestand ontbreekt of wijkt af"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
      fi
    fi
  done
  if [ -n "$RTG_BACKUP_OFFSITE_DIR" ] && [ -d "$RTG_BACKUP_OFFSITE_DIR" ]; then
    # De off-site map groeit zonder einde: hier wordt nooit iets verwijderd.
    # Elke byte narekenen gebeurt daarom voor de sets binnen de bewaartermijn
    # (die zijn uit de lokale kopie te herstellen als er iets mis is); van
    # oudere sets worden handtekeningen, register en volledigheid gecontroleerd.
    va_grens="$(date -u -d "@$(($(date -u +%s) - RTG_BACKUP_RETENTION_DAYS * 86400))" +%Y%m%dT%H%M%SZ 2>/dev/null)" || va_grens=''
    for va_map in "$RTG_BACKUP_OFFSITE_DIR"/*/; do
      va_s="$(basename "$va_map")"
      envelop_is_stempel "$va_s" || continue
      [ -r "$va_map.complete" ] || continue
      va_wijze="$RTG_BACKUP_VERIFY"
      if envelop_is_stempel "$va_grens" && envelop_voor "$va_s" "$va_grens"; then va_wijze=licht; fi
      if [ -r "$va_map$va_s.manifest" ]; then
        ENVELOP_INGETROKKEN=0
        if envelop_controleer_set "${va_map%/}" "$va_s" "$va_wijze"; then VA_GOED=$((VA_GOED + 1))
        elif [ "$ENVELOP_INGETROKKEN" = 1 ]; then va_ingetrokken "off-site set $va_s"
        else VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="off-site set $va_s: $ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
        fi
      else
        VA_OUD=$((VA_OUD + 1))
        if [ "$va_wijze" != licht ] && ! (cd "$va_map" && sha256sum -c "$va_s.sha256" >/dev/null 2>&1); then
          VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="oude off-site set $va_s: een bestand ontbreekt of wijkt af"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
        fi
      fi
    done
  fi
  if ! envelop_controleer_keten /backups; then
    VA_AFGEKEURD=$((VA_AFGEKEURD + 1)); VA_REDEN="$ENVELOP_REDEN"; echo "[backup] AFGEKEURD $VA_REDEN" >&2
  fi
  [ "$VA_AFGEKEURD" -eq 0 ]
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
  {
    rh_rc=0
    pg_dump --format=custom --compress=6 --no-owner --no-privileges || rh_rc=$?
    printf '%s\n' "$rh_rc" > "$ENVELOP_WERK/bron.rc"
  } | envelop_verzegel_stroom "$pg_basis" "$RTG_BACKUP_PUBLIC_CERT_FILE" "$KEM_PUB" "$RTG_BACKUP_CHUNK_MB" ||
    envelop_stop 70 "de databasedump is niet te verzegelen (past de inhoudsopgave niet in een deel van $RTG_BACKUP_CHUNK_MB MiB, verhoog dan RTG_BACKUP_CHUNK_MB)"
  [ "$(cat "$ENVELOP_WERK/bron.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "pg_dump is mislukt; er wordt geen halve dump bewaard"
  rh_db="$(cat "$ENVELOP_WERK/delen")"

  rh_app=0
  app_basis="/backups/app/${stempel}.tar.gz.pq"
  app_dag="$(find /app-data/backups -mindepth 2 -maxdepth 2 -name .complete -type f 2>/dev/null | sort | tail -n 1 || true)"
  if [ -n "$app_dag" ]; then
    app_bron="$(dirname "$app_dag")"
    ENVELOP_TOETS_EERSTE=''
    # Het archief wordt in dezelfde gang gekeurd: een tweede lezer krijgt via
    # een FIFO in het werkgeheugen precies de bytes die de envelop ingaan.
    rm -f "$ENVELOP_WERK/app.fifo" "$ENVELOP_WERK/lezer.rc"
    mkfifo "$ENVELOP_WERK/app.fifo"
    (
      rh_lezer=0
      tar -tzf "$ENVELOP_WERK/app.fifo" >/dev/null 2>&1 || rh_lezer=$?
      printf '%s\n' "$rh_lezer" > "$ENVELOP_WERK/lezer.rc"
    ) &
    rh_pid=$!
    {
      rh_rc=0
      tar -czf - -C "$app_bron" . || rh_rc=$?
      printf '%s\n' "$rh_rc" > "$ENVELOP_WERK/bron.rc"
    } | tee "$ENVELOP_WERK/app.fifo" | envelop_verzegel_stroom "$app_basis" "$RTG_BACKUP_PUBLIC_CERT_FILE" "$KEM_PUB" "$RTG_BACKUP_CHUNK_MB" ||
      envelop_stop 70 "het app-archief is niet te verzegelen"
    wait "$rh_pid" || true
    rm -f "$ENVELOP_WERK/app.fifo"
    [ "$(cat "$ENVELOP_WERK/bron.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "het app-archief is niet te maken"
    [ "$(cat "$ENVELOP_WERK/lezer.rc" 2>/dev/null)" = 0 ] || envelop_stop 70 "het app-archief is niet terug te lezen"
    rh_app="$(cat "$ENVELOP_WERK/delen")"
  else
    echo "[backup] waarschuwing: nog geen atomisch afgeronde app-back-up gevonden" >&2
  fi

  # De set draagt een momentopname van de sleutelmap mee (alleen publiek
  # materiaal en de verzegelde sleutelpakketten), zodat hij ook over jaren nog
  # te controleren en te openen is. De momentopname wordt hier meteen gekeurd
  # zoals een herstel dat doet.
  rh_tar="/backups/sleutels/.${stempel}.sleutels.tar.tmp"
  tar -cf "$rh_tar" -C "$RTG_BACKUP_KEYS_DIR" sleutelregister sleutelregister.sig.ed25519 sleutelregister.sig.slhdsa256s \
    wortel.ed25519.pub wortel.slhdsa256s.pub sleutels pakketten 2>/dev/null ||
    envelop_stop 70 "de sleutelmap is niet mee te nemen in de set (ontbreekt de map sleutels of pakketten?)"
  rm -rf "$ENVELOP_WERK/momentopname"
  envelop_sleutelmap_uit_tar "$rh_tar" "$ENVELOP_WERK/momentopname" ||
    envelop_stop 70 "de sleutelmap bevat bestanden die er niet in horen; een herstel zou deze momentopname weigeren"
  rm -rf "$ENVELOP_WERK/momentopname"

  envelop_publiceer "$pg_basis" "$rh_db" || envelop_stop 70 "de delen van de databasedump zijn niet te publiceren"
  if [ "$rh_app" -gt 0 ]; then
    envelop_publiceer "$app_basis" "$rh_app" || envelop_stop 70 "de delen van het app-archief zijn niet te publiceren"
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
    sha256sum "sleutels/${stempel}.sleutels.tar"
  ) > "$rh_som"

  rh_m="/backups/.${stempel}.manifest.nieuw"
  {
    printf '%s\n' "$ENVELOP_MANIFEST_KOP"
    printf 'stempel=%s\n' "$stempel"
    printf 'envelop=%s\n' "$ENVELOP_SUITE"
    printf 'ontvanger-klassiek=%s:%s\n' "$CERT_SOORT" "$CERT_ID"
    printf 'ontvanger-postquantum=%s:%s\n' "$ENVELOP_KEM" "$KEM_ID"
    printf 'teken-klassiek=%s:%s\n' "$ENVELOP_ED_ALG" "$ED_ID"
    printf 'teken-postquantum=ML-DSA-87:%s\n' "$PQ_ID"
    printf 'register=%s\n' "$ENVELOP_REGISTER_NR"
    printf 'database-delen=%s\n' "$rh_db"
    printf 'app-delen=%s\n' "$rh_app"
    printf 'deel-mb=%s\n' "$RTG_BACKUP_CHUNK_MB"
    printf 'openssl=%s\n' "$ENVELOP_OPENSSL"
    printf 'pg-dump=%s\n' "$(envelop_tekst "$(pg_dump --version)")"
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
  elif [ "$VA_INGETROKKEN" -gt 0 ]; then rh_tekst="$rh_tekst; $VA_INGETROKKEN oudere sets dragen een ingetrokken ondertekensleutel en worden bij herstel geweigerd"
  fi
  {
    printf 'envelop=%s\n' "$ENVELOP_SUITE"
    printf 'duur-seconden=%s\n' "$(($(date -u +%s) - rh_begin))"
    printf 'database-delen=%s\ndatabase-bytes=%s\n' "$rh_db" "$(som_bytes "$pg_basis" "$rh_db")"
    printf 'app-delen=%s\napp-bytes=%s\n' "$rh_app" "$(som_bytes "$app_basis" "$rh_app")"
    printf 'off-site=%s\noff-site-wisproef=%s\n' "$(if [ -n "$RTG_BACKUP_OFFSITE_DIR" ]; then echo ja; else echo nee; fi)" "$WISPROEF"
    printf 'controle=%s\nsets-goed=%s\nsets-afgekeurd=%s\nsets-zonder-handtekening=%s\nsets-ingetrokken-sleutel=%s\n' \
      "$RTG_BACKUP_VERIFY" "$VA_GOED" "$VA_AFGEKEURD" "$VA_OUD" "$VA_INGETROKKEN"
    printf 'bewijsstukken=%s\n' "${ENVELOP_STUKKEN:-0}"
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

  app_dag="$(find /app-data/backups -mindepth 2 -maxdepth 2 -name .complete -type f 2>/dev/null | sort | tail -n 1 || true)"
  if [ -n "$app_dag" ]; then
    app_bron="$(dirname "$app_dag")"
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
    echo "[backup] waarschuwing: nog geen atomisch afgeronde app-back-up gevonden" >&2
    (cd /backups && sha256sum "postgres/$(basename "$pg_doel")") > "/backups/${stempel}.sha256"
  fi

  kopieer_offsite "$stempel"
  opschonen
  label=""
  if [ "$RTG_BACKUP_ENVELOP" = klassiek ]; then label=" (AES-256-GCM versleuteld)"; fi
  printf '%s\n' "set gemaakt met envelop $RTG_BACKUP_ENVELOP" > "$ENVELOP_WERK/reden"
  echo "[backup] compleet: $stempel$label"
}

while :; do
  slot_nemen
  ruim_resten
  # De stempel wordt pas onder het slot genomen en is nooit die van een
  # bestaande set: twee rondes kunnen dus niet in elkaars bestanden schrijven.
  stempel_nu="$(envelop_nu)"
  while [ -e "/backups/$stempel_nu.sha256" ] || [ -e "/backups/$stempel_nu.manifest" ]; do
    sleep 1
    stempel_nu="$(envelop_nu)"
  done
  rm -f "$ENVELOP_WERK/reden"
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
        # Ook een mislukking krijgt een ondertekend bewijsstuk in de keten.
        envelop_uitvoering /backups backup "$stempel_nu" mislukt "$ronde_reden" "$ED_PRIVE" "$PQ_PRIVE" "$ED_ID" "$PQ_ID" ||
          envelop_waarschuw "de mislukking is niet als bewijsstuk vast te leggen"
        kopieer_bewijs_offsite || true
      fi
      schrijf_stand mislukt "$stempel_nu" "$ronde_reden"
      ;;
  esac
  slot_los
  if [ "$RTG_BACKUP_ONCE" = "1" ]; then exit "$ronde_rc"; fi
  wacht="$RTG_BACKUP_INTERVAL"
  case "$ronde_rc" in 0|65) ;; *) wacht="$RTG_BACKUP_RETRY_INTERVAL" ;; esac
  sleep "$wacht" &
  wait $! || true
done
