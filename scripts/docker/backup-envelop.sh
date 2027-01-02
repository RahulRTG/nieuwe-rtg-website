#!/bin/sh
# DE BACK-UPENVELOP -- een plek voor alles wat backup.sh, herstel.sh,
# backup-controle.sh en backup-sleutel.sh over de cryptografie moeten WETEN.
# Dit bestand wordt ge-sourced en voert zelf niets uit.
#
# WAAROM DIT ER IS. Een back-up is het langst levende geheim van het huis: de
# off-site kopie wordt nooit opgeschoond. De envelop was RSA-3072 alleen, en
# RSA valt voor een kwantumcomputer. Wie vandaag een kopie meeneemt, leest hem
# dan later ("oogst nu, ontsleutel later"). Daarom is de envelop hybride: een
# klassieke EN een post-quantumlaag, genest. Wie hem wil openen moet BEIDE
# breken.
#
#   laag 1 (klassiek)      CMS AuthEnvelopedData, AES-256-GCM, sleuteltransport
#                          naar het RSA-certificaat (minstens 3072 bits).
#   laag 2 (post-quantum)  ML-KEM-1024 (FIPS 203) kapselt een geheim in; daarmee
#                          gaat AES-256-CTR om laag 1 heen. De kapsel staat
#                          ernaast als <bestand>.kem.
#   delen                  de stroom gaat in delen van vaste grootte, zodat
#                          maken en openen een vast geheugen vragen, hoe groot
#                          de back-up ook is. Klaartekst staat alleen in het
#                          werkgeheugen (tmpfs), nooit op de back-upschijf.
#   manifest               stempel, envelop, sleutel-ID's en de hash van de
#                          controlesomlijst, ondertekend met Ed25519 EN
#                          ML-DSA-87 (FIPS 204). Beide moeten kloppen.
#   sleutelregister        welke sleutel mocht wanneer wat, ondertekend door de
#                          wortel met Ed25519 EN SLH-DSA-SHA2-256s (FIPS 205).
#                          De wortel tekent zelden en moet het langst meegaan;
#                          daar past de handtekening die alleen op hashfuncties
#                          rust. Wie controleert, vertrouwt alleen de twee
#                          wortel-ID's van de vertrouwenskaart. Die kaart komt
#                          niet uit de kit en niet uit de back-upopslag: een
#                          vervalste kit kan zichzelf dus niet goedkeuren.
#   sleutelpakket          de privesleutels van de envelop bestaan alleen
#                          verzegeld naar GROEPEN sleutelhouders. Geen enkele
#                          beheerder, ook de back-upserver niet, kan alleen een
#                          back-up lezen.
#
# WAT HIER NIET STAAT, en waarom. Er is geen eigen cryptografie: elke bewerking
# is een aanroep van de OpenSSL-CLI. Er is geen zelfbedachte sleutelcombinatie:
# de lagen zijn genest en hebben elk hun eigen sleutel. Laag 2 is AES-256-CTR
# en geen GCM, omdat OpenSSL 3.5 een symmetrische CMS-sleutel alleen op de
# opdrachtregel aanneemt, en een geheim op de opdrachtregel staat in de
# proceslijst en in elk execve-auditspoor. Zo komt het geheim uit een bestand
# op tmpfs. De echtheid van elke byte komt van het ondertekende manifest: elk
# deel gaat eerst naar een eigen kopie, die kopie wordt tegen de gekeurde lijst
# gehouden, en alleen daaruit wordt ontsleuteld. Laag 1 (AES-256-GCM) ziet
# beschadiging, maar zegt niet wie de afzender is: verzegelen kan iedereen die
# het publieke certificaat heeft. OpenSSL 3.6 kent ML-KEM rechtstreeks in CMS (RFC 9629); is die
# lijn gevalideerd, dan wordt dat een nieuwe envelop naast deze.
#
# WENDBAARHEID. De naam van de envelop en van elk algoritme staat IN de
# ondertekende bytes. Een nieuwe envelop krijgt een nieuwe naam en een eigen
# tak; een oude set blijft leesbaar met de tak waarmee hij gemaakt is.
#
# DE GRENS VAN DIT WERK. Deze samenstelling is niet door een onafhankelijke
# cryptograaf beoordeeld. Tot dat is gebeurd heet hij "hybride", niet
# "kwantumveilig bewezen".

ENVELOP_SUITE='rtg-hybride-1'
ENVELOP_KEM='ML-KEM-1024'
ENVELOP_KEM_BYTES=1568
ENVELOP_ED_ALG='ED25519'
ENVELOP_KLASSIEK_MIN_BITS=3072
ENVELOP_ITER=10000
ENVELOP_OPENSSL_GEVALIDEERD='3.5 LTS'
ENVELOP_MANIFEST_KOP='RTG-BACKUP-MANIFEST 1'
ENVELOP_UITVOERING_KOP='RTG-BACKUP-UITVOERING 1'
ENVELOP_REGISTER_KOP='RTG-SLEUTELREGISTER 1'
ENVELOP_PAKKET_KOP='RTG-SLEUTELPAKKET 1'
ENVELOP_KIT_KOP='RTG-HERSTELKIT 1'
ENVELOP_SLEUTELSET_KOP='RTG-SLEUTELSET 1'
ENVELOP_STAND_KOP='RTG-BACKUP-STAND 1'
# Zoals motor/src/snapshotkluis.rs hem schrijft; test/backupketen.test.js houdt
# de twee gelijk.
ENVELOP_GELD_FORMAAT='rtg-motor-money-snapshot-v1'
ENVELOP_GEEN_VORIGE='0000000000000000000000000000000000000000000000000000000000000000'
ENVELOP_WERK=''
ENVELOP_OPENSSL=''
ENVELOP_REGISTER=''
ENVELOP_SLEUTELMAP=''
ENVELOP_REDEN=''
: "${ENVELOP_ROL:=backup}"

# De reden gaat ook naar de werkmap: wie een mislukte ronde vastlegt, kan zo
# opschrijven WAAROM hij stopte, ook als de stop in een subshell viel.
envelop_stop() {
  es_code="$1"; shift
  echo "[$ENVELOP_ROL] $*" >&2
  if [ -n "$ENVELOP_WERK" ] && [ -d "$ENVELOP_WERK" ]; then printf '%s\n' "$*" > "$ENVELOP_WERK/reden" 2>/dev/null || true; fi
  exit "$es_code"
}
envelop_meld() { echo "[$ENVELOP_ROL] $*"; }
envelop_waarschuw() { echo "[$ENVELOP_ROL] waarschuwing: $*" >&2; }

# Een nieuwere lijn komt hier pas bij nadat de terugzetproef (scripts/
# backupcontainerproef.js) met dat image is geslaagd. Dat is wat "gevalideerd"
# betekent; een omgevingsvariabele kan dit met opzet niet oprekken.
envelop_openssl_gevalideerd() {
  case "$1" in
    3.5.*) return 0 ;;
    *) return 1 ;;
  esac
}

# $1 = strikt: alleen een gevalideerde lijn (een back-up MAKEN, sleutels maken).
# $1 = soepel: de bouwstenen moeten er zijn; een onbekende lijn geeft een
#      waarschuwing. Herstel over tien jaar mag niet stranden op een
#      versienummer: ontsleutelen en controleren slagen of falen hard.
envelop_openssl_poort() {
  command -v openssl >/dev/null 2>&1 || envelop_stop 69 "OpenSSL ontbreekt"
  # "OpenSSL 3.5.10 1 Dec 2026 (Library: OpenSSL 3.5.10 1 Dec 2026)". Wat er rekent
  # is de bibliotheek, dus die versie telt en komt in het manifest.
  ENVELOP_OPENSSL="$(openssl version 2>/dev/null | sed -n '1s/.*(Library: OpenSSL \([^ )]*\).*/\1/p')"
  [ -n "$ENVELOP_OPENSSL" ] || envelop_stop 69 "de OpenSSL-versie is niet vast te stellen"
  if ! envelop_openssl_gevalideerd "$ENVELOP_OPENSSL"; then
    [ "$1" = soepel ] || envelop_stop 69 "OpenSSL $ENVELOP_OPENSSL is niet gevalideerd voor de hybride envelop (gevalideerd: $ENVELOP_OPENSSL_GEVALIDEERD); er wordt GEEN klassieke back-up in de plaats gemaakt"
    envelop_waarschuw "OpenSSL $ENVELOP_OPENSSL is niet de gevalideerde lijn ($ENVELOP_OPENSSL_GEVALIDEERD); herstel en controle gaan door"
  fi
  openssl list -kem-algorithms 2>/dev/null | grep -q "$ENVELOP_KEM" ||
    envelop_stop 69 "deze OpenSSL ($ENVELOP_OPENSSL) kent $ENVELOP_KEM niet; de hybride envelop vraagt OpenSSL $ENVELOP_OPENSSL_GEVALIDEERD"
  for ep_alg in ML-DSA-87 SLH-DSA-SHA2-256s; do
    openssl list -signature-algorithms 2>/dev/null | grep -q "$ep_alg" ||
      envelop_stop 69 "deze OpenSSL ($ENVELOP_OPENSSL) kent $ep_alg niet; de hybride envelop vraagt OpenSSL $ENVELOP_OPENSSL_GEVALIDEERD"
  done
}

envelop_is_tmpfs() {
  [ -r /proc/mounts ] || return 1
  [ "$(awk -v d="$1" '$2 == d { t = $3 } END { print t }' /proc/mounts)" = tmpfs ]
}

# Het ingekapselde geheim en elk deel klaartekst bestaan kort als bestand. Dat
# bestand hoort op tmpfs: werkgeheugen van deze container, nooit een schijf.
# $1 = strikt (alleen tmpfs) of soepel (herstel op een willekeurige machine).
envelop_werkmap() {
  [ -z "$ENVELOP_WERK" ] || return 0
  ew_basis=''
  for ew_kandidaat in "${RTG_ENVELOP_WERK_DIR:-/tmp}" /dev/shm; do
    if envelop_is_tmpfs "$ew_kandidaat" && [ -w "$ew_kandidaat" ]; then ew_basis="$ew_kandidaat"; break; fi
  done
  if [ -z "$ew_basis" ]; then
    [ "$1" = soepel ] || envelop_stop 78 "geen tmpfs-werkmap gevonden (/tmp of /dev/shm); klaartekst en het ingekapselde geheim mogen geen schijf raken"
    ew_basis="${RTG_ENVELOP_WERK_DIR:-${TMPDIR:-/tmp}}"
    envelop_waarschuw "$ew_basis is geen tmpfs; geheimen staan kort op schijf"
  fi
  ENVELOP_WERK="$(mktemp -d "$ew_basis/rtg-envelop.XXXXXX")" || envelop_stop 73 "kan geen werkmap maken in $ew_basis"
}

# Is MAP hier te beschrijven? busybox "test -w" kijkt alleen naar de rechtenbits
# en noemt een alleen-lezen koppeling dus beschrijfbaar. Een proefbestand is geen
# antwoord: op een write-once plek blijft dat voor altijd staan.
envelop_beschrijfbaar() {
  [ -d "$1" ] && [ -w "$1" ] || return 1
  [ -r /proc/mounts ] || return 0
  awk -v d="$1" '$2 == d { o = $4 } END { exit (o ~ /^ro(,|$)/) ? 1 : 0 }' /proc/mounts
}

# Vrije ruimte in de werkmap, in MiB.
envelop_werk_vrij_mb() { df -k "$ENVELOP_WERK" 2>/dev/null | awk 'NR == 2 { print int($4 / 1024) }'; }

# Overschrijven voor het weghalen: op tmpfs geeft dat de pagina's terug, op een
# schijf blijft er in elk geval geen leesbaar bestand achter.
#
# Let op in dit hele bestand: "true > bestand" en nooit ": > bestand". Een
# omleiding die mislukt bij een speciale ingebouwde opdracht (:) beeindigt de
# shell ter plekke, ook achter "|| true".
envelop_wis() {
  for ew_bestand in "$@"; do
    if [ -f "$ew_bestand" ]; then
      chmod u+w "$ew_bestand" 2>/dev/null || true
      if [ -w "$ew_bestand" ]; then
        ew_n="$(wc -c < "$ew_bestand" | tr -d ' ')"
        if [ "$ew_n" -le 1048576 ]; then head -c "$ew_n" /dev/zero > "$ew_bestand" 2>/dev/null || true; fi
        true > "$ew_bestand" 2>/dev/null || true
      fi
      rm -f "$ew_bestand"
    fi
  done
}

envelop_ruim_op() {
  [ -n "$ENVELOP_WERK" ] || return 0
  case "$ENVELOP_WERK" in
    */rtg-envelop.??????)
      find "$ENVELOP_WERK" -type f 2>/dev/null | while IFS= read -r er_bestand; do envelop_wis "$er_bestand"; done
      rm -rf -- "$ENVELOP_WERK" ;;
  esac
  ENVELOP_WERK=''
}

envelop_sha256() {
  es_regel="$(sha256sum "$1")" || return 1
  printf '%s\n' "${es_regel%% *}"
}
envelop_bytes() { wc -c < "$1" | tr -d ' '; }
envelop_is_hex64() { printf '%s\n' "$1" | grep -Eqx '[0-9a-f]{64}'; }
envelop_is_stempel() {
  case "$1" in
    [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z) return 0 ;;
    *) return 1 ;;
  esac
}
envelop_nu() { date -u +%Y%m%dT%H%M%SZ; }
# Stempels sorteren als tekst in tijdsvolgorde; de "x" houdt expr bij tekst.
envelop_voor() { expr "x$1" \< "x$2" >/dev/null; }
# Seconden sinds 1970 van een stempel (busybox en GNU date lezen deze vorm beide).
envelop_stempel_seconden() {
  date -u -d "$(printf '%s' "$1" | sed 's/^\(....\)\(..\)\(..\)T\(..\)\(..\)\(..\)Z$/\1-\2-\3 \4:\5:\6/')" +%s 2>/dev/null
}

# envelop_sleutelbestanden MAP -> regels "sleutelbestand=<naam> <controlegetal>"
#   De sleutels van de app (*.key en *.ring in de datamap) gaan met opzet niet
#   mee in de back-up. Het manifest noemt er daarom een controlegetal van:
#   SHA-256 over een vaste aanhef, de naam en de inhoud. Het zijn willekeurige
#   sleutels van minstens 256 bits, dus het getal verraadt er niets van. Het laat
#   wel zien of een herstel op dezelfde sleutels terugkomt, VOOR er iets wordt
#   aangeraakt. Een ring krijgt een getal per regel: hij mag na een rotatie
#   langer zijn geworden, maar geen sleutel zijn kwijtgeraakt. De sleutels uit
#   env.productie staan hier niet bij; die doet envelop_omgevingssleutels.
envelop_sleutelbestanden() {
  for sb_f in "$1"/*.key "$1"/*.ring; do
    [ -e "$sb_f" ] || continue
    sb_naam="$(basename "$sb_f")"
    case "$sb_naam" in
      # Een sleutel die een eerder herstel opzij heeft gezet hoort nergens meer bij.
      voor-herstel-*) continue ;;
      *[!A-Za-z0-9._-]*) envelop_waarschuw "een sleutelbestand met een onverwachte naam wordt overgeslagen"; continue ;;
    esac
    if [ ! -f "$sb_f" ] || [ ! -r "$sb_f" ]; then ENVELOP_REDEN="sleutelbestand $sb_naam is niet te lezen"; return 1; fi
    case "$sb_naam" in
      *.ring)
        while IFS= read -r sb_regel || [ -n "$sb_regel" ]; do
          [ -n "$sb_regel" ] || continue
          printf 'sleutelbestand=%s ' "$sb_naam"
          printf 'rtg-sleutelbestand-v1 %s\n%s\n' "$sb_naam" "$sb_regel" | sha256sum | cut -c1-64
        done < "$sb_f" ;;
      *)
        printf 'sleutelbestand=%s ' "$sb_naam"
        { printf 'rtg-sleutelbestand-v1 %s\n' "$sb_naam"; cat "$sb_f"; } | sha256sum | cut -c1-64 ;;
    esac
  done
}

# envelop_omgevingssleutels BESTAND -> regels "omgevingssleutel=<soort> <controlegetal>"
#   Hetzelfde voor de sleutels die in productie uit env.productie komen: de
#   opslagsleutel (RTG_ENC), de kluissleutel (RTG_VAULT), allebei met hun ring, en
#   RTG_SECRET en de drie veldsleutels zonder ring. Het getal is HMAC-SHA-256 onder de sleutel zelf over een vast
#   label en een byte 01. OpenSSL leest een HMAC-sleutel alleen van de
#   opdrachtregel, en daar hoort hij niet; HKDF-Expand (RFC 5869) van een blok is
#   precies die HMAC en leest hem wel uit een bestand. server/lib/sleutelbestand.js
#   rekent dezelfde getallen uit, en test/backupketen.test.js houdt de twee gelijk.
#   De sleutel is die waar de app mee werkt: 64 hextekens, of anders de SHA-256
#   van de tekst. Van iets korters dan 32 tekens komt er geen getal: dat is te
#   raden, en dit stuk ligt open. Een sleutel en zijn ring delen een soort, want
#   na een wissel verhuist de oude sleutel van de ene naar de andere.
envelop_omgevingssleutels() {
  awk '
    function kaal(t) { gsub(/^[[:space:]]+|[[:space:]]+$/, "", t); return t }
    { t = kaal($0); if (t == "" || t ~ /^#/) next
      if (t ~ /^export /) t = kaal(substr(t, 8))
      i = index(t, "="); if (i < 2) next
      n = kaal(substr(t, 1, i - 1)); w = kaal(substr(t, i + 1)); l = length(w)
      if (l > 1 && ((w ~ /^".*"$/) || (w ~ /^\047.*\047$/))) w = substr(w, 2, l - 2)
      waarde[n] = w }
    END {
      print "RTG_ENC " waarde["RTG_ENC_KEY"]; print "RTG_VAULT " waarde["RTG_VAULT_KEY"]; print "RTG_SECRET " waarde["RTG_SECRET_KEY"]
      print "RTG_FOUNDATION " waarde["RTG_FOUNDATION_KEY"]; print "RTG_LIFESTYLE " waarde["RTG_LIFESTYLE_KEY"]; print "RTG_CARE_INTAKE " waarde["RTG_CARE_INTAKE_KEY"]
      m = split(waarde["RTG_ENC_RING"], d, ","); for (i = 1; i <= m; i++) print "RTG_ENC " kaal(d[i])
      m = split(waarde["RTG_VAULT_RING"], d, ","); for (i = 1; i <= m; i++) print "RTG_VAULT " kaal(d[i])
    }' "$1" > "$ENVELOP_WERK/omgeving.lijst" || return 1
  os_rc=0
  while IFS=' ' read -r os_soort os_waarde; do
    [ -n "$os_waarde" ] || continue
    if [ "${#os_waarde}" -lt 32 ]; then printf 'omgevingssleutel=%s te-kort\n' "$os_soort"; continue; fi
    # printf is van de shell zelf: de waarde komt in geen enkele proceslijst.
    if printf '%s\n' "$os_waarde" | grep -Eqx '[0-9a-fA-F]{64}'; then printf '%s\n' "$os_waarde"
    else printf '%s' "$os_waarde" | sha256sum | cut -c1-64; fi > "$ENVELOP_WERK/omgeving.hex"
    os_uit="$(openssl pkeyutl -kdf HKDF -kdflen 32 -pkeyopt md:SHA256 -pkeyopt mode:EXPAND_ONLY \
      -pkeyopt_passin "hexkey:file:$ENVELOP_WERK/omgeving.hex" -pkeyopt "info:rtg-omgevingssleutel-v1 $os_soort" 2>/dev/null |
      od -An -v -tx1 | tr -d ' \n')"
    envelop_is_hex64 "$os_uit" || { os_rc=1; break; }
    printf 'omgevingssleutel=%s %s\n' "$os_soort" "$os_uit"
  done < "$ENVELOP_WERK/omgeving.lijst" > "$ENVELOP_WERK/omgeving.uit"
  envelop_wis "$ENVELOP_WERK/omgeving.lijst" "$ENVELOP_WERK/omgeving.hex"
  [ "$os_rc" -eq 0 ] || return 1
  sort -u "$ENVELOP_WERK/omgeving.uit"
}

# envelop_omgeving_veld BESTAND: die regels uit een bewijsstuk of manifest als een
# waarde "<soort>:<getal>,...", of "-" als er geen vergelijkbaar getal in staat.
envelop_omgeving_veld() {
  ov_uit="$(sed -n 's/^omgevingssleutel=\([A-Z_]*\) \([0-9a-f]\{64\}\)$/\1:\2/p' "$1" | tr '\n' ',')"
  printf '%s\n' "${ov_uit%,}" | sed 's/^$/-/'
}

# envelop_regels_missen NODIG AANWEZIG: de regels van NODIG die niet letterlijk
# in AANWEZIG staan.
envelop_regels_missen() {
  while IFS= read -r rm_regel; do
    [ -n "$rm_regel" ] || continue
    grep -qxF -- "$rm_regel" "$2" || printf '%s\n' "$rm_regel"
  done < "$1"
}

# envelop_geld_veld BESTAND NAAM: formaat, genesisId of keyId van de geldstand
# van de Rust-motor. Dat bestand is JSON op een regel, met het vercijferde
# grootboek vooraan en de korte velden achteraan; alleen de staart is dus nodig.
envelop_geld_veld() {
  tail -c 1024 "$1" 2>/dev/null | tr ',{}' '\n\n\n' |
    sed -n 's/^ *"'"$2"'" *: *"\([A-Za-z0-9._-]*\)" *$/\1/p' | sed -n 1p
}

# Een privesleutel kan een wachtzin dragen. Er wordt ALTIJD een bron genoemd,
# zodat OpenSSL nooit op een terminal blijft wachten.
envelop_passin() { if [ -n "${1:-}" ]; then printf 'file:%s' "$1"; else printf 'pass:'; fi; }
envelop_is_versleuteld() { grep -q 'BEGIN ENCRYPTED PRIVATE KEY' "$1" 2>/dev/null; }

# Het sleuteltype is de eerste regel van de publieke beschrijving, bijvoorbeeld
# "ML-KEM-1024 Public-Key:". sed leest de hele uitvoer: een afgebroken pijp
# (head) zou OpenSSL laten sneuvelen op een gesloten uitgang.
envelop_soort_publiek() { openssl pkey -pubin -in "$1" -noout -text 2>/dev/null | sed -n 1p; }

# Het sleutel-ID: SHA-256 over de publieke sleutel in DER (SubjectPublicKeyInfo).
# Een privesleutel en zijn publieke helft geven dus hetzelfde ID; daarop kiest
# het herstel de juiste historische sleutel.
envelop_id_publiek() {
  openssl pkey -pubin -in "$1" -outform DER -out "$ENVELOP_WERK/id.der" 2>/dev/null || return 1
  envelop_sha256 "$ENVELOP_WERK/id.der"
}
envelop_id_prive() {
  openssl pkey -in "$1" -passin "$(envelop_passin "${2:-}")" -pubout -outform DER -out "$ENVELOP_WERK/id.der" 2>/dev/null || return 1
  envelop_sha256 "$ENVELOP_WERK/id.der"
}
envelop_id_cert() {
  openssl x509 -in "$1" -noout -pubkey -out "$ENVELOP_WERK/id.pem" 2>/dev/null || return 1
  envelop_id_publiek "$ENVELOP_WERK/id.pem"
}
# "RSA-3072" uit een certificaat; faalt als het geen RSA van voldoende lengte is.
envelop_cert_soort() {
  openssl x509 -in "$1" -noout -pubkey -out "$ENVELOP_WERK/id.pem" 2>/dev/null || return 1
  ec_regel="$(envelop_soort_publiek "$ENVELOP_WERK/id.pem")"
  case "$ec_regel" in
    'Public-Key: ('*' bit)') ec_bits="${ec_regel#Public-Key: (}"; ec_bits="${ec_bits% bit)}" ;;
    *) return 1 ;;
  esac
  case "$ec_bits" in ''|*[!0-9]*) return 1 ;; esac
  [ "$ec_bits" -ge "$ENVELOP_KLASSIEK_MIN_BITS" ] || return 1
  printf 'RSA-%s\n' "$ec_bits"
}

# Een publiek bestand met een privesleutel erin is de klassieke vergissing die
# de hele scheiding opheft: dan ligt de sleutel naast de back-ups.
envelop_geen_prive_in() {
  if grep -q 'PRIVATE KEY' "$1" 2>/dev/null; then
    envelop_stop 78 "$2 bevat een privesleutel; op die plek hoort alleen de publieke helft"
  fi
}

envelop_geheim_hex() {
  [ "$(envelop_bytes "$ENVELOP_WERK/geheim.bin")" -eq 32 ] || return 1
  od -An -v -tx1 "$ENVELOP_WERK/geheim.bin" | tr -d ' \n' > "$ENVELOP_WERK/geheim.hex"
  envelop_wis "$ENVELOP_WERK/geheim.bin"
  grep -Eqx '[0-9a-f]{64}' "$ENVELOP_WERK/geheim.hex"
}

# envelop_verzegel_stroom DOEL CERT KEM_PUBLIEK DEEL_MB        (leest stdin)
#   Schrijft DOEL.0001, DOEL.0002 ... en DOEL.kem onder TIJDELIJKE namen
#   (.naam.NNNN.tmp) en zet het aantal delen in $ENVELOP_WERK/delen. De aanroeper
#   publiceert pas (envelop_publiceer) nadat hij weet dat de BRON is geslaagd:
#   een afgebroken dump ziet er aan deze kant uit als een gewoon einde.
#   ENVELOP_TOETS_EERSTE, als die gezet is, is een functie die het eerste deel
#   klaartekst mag keuren voordat er iets wordt verzegeld.
envelop_verzegel_stroom() {
  evs_rc=0
  envelop_verzegel_stroom_ "$@" || evs_rc=$?
  envelop_wis "$ENVELOP_WERK/geheim.bin" "$ENVELOP_WERK/geheim.hex" "$ENVELOP_WERK/deel"
  return "$evs_rc"
}
envelop_verzegel_stroom_() {
  ev_doel="$1"; ev_cert="$2"; ev_kem_pub="$3"; ev_mb="$4"
  ev_map="$(dirname "$ev_doel")"; ev_naam="$(basename "$ev_doel")"
  rm -f "$ENVELOP_WERK/delen"
  # </dev/null: de invoer van deze functie is de bron en van niemand anders.
  openssl pkeyutl -encap -pubin -inkey "$ev_kem_pub" -out "$ev_map/.$ev_naam.kem.tmp" \
    -secret "$ENVELOP_WERK/geheim.bin" </dev/null || return 1
  [ "$(envelop_bytes "$ev_map/.$ev_naam.kem.tmp")" -eq "$ENVELOP_KEM_BYTES" ] || return 1
  envelop_geheim_hex || return 1
  ev_n=0
  while :; do
    # fullblock: een deel is precies DEEL_MB groot, ook als de bron traag
    # schrijft. Zonder die vlag levert een korte leesbeurt een te klein deel op.
    dd bs=1048576 count="$ev_mb" iflag=fullblock of="$ENVELOP_WERK/deel" 2>/dev/null || return 1
    [ -s "$ENVELOP_WERK/deel" ] || break
    ev_n=$((ev_n + 1))
    [ "$ev_n" -le 9999 ] || return 1
    if [ "$ev_n" -eq 1 ] && [ -n "${ENVELOP_TOETS_EERSTE:-}" ]; then
      "$ENVELOP_TOETS_EERSTE" "$ENVELOP_WERK/deel" </dev/null || return 1
    fi
    ev_uit="$ev_map/.$ev_naam.$(printf '%04d' "$ev_n").tmp"
    # Laag 1 stroomt rechtstreeks laag 2 in: de alleen-klassieke tussenvorm
    # raakt geen enkele schijf. De status van laag 1 gaat via een bestand, want
    # de pijp meldt alleen hoe laag 2 afliep.
    {
      ev_rc=0
      openssl cms -encrypt -binary -stream -aes-256-gcm -in "$ENVELOP_WERK/deel" -outform DER \
        -recip "$ev_cert" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256 -keyopt rsa_mgf1_md:sha256 </dev/null || ev_rc=$?
      printf '%s\n' "$ev_rc" > "$ENVELOP_WERK/cms.rc"
    } | openssl enc -aes-256-ctr -pbkdf2 -iter "$ENVELOP_ITER" -md sha256 -salt \
      -pass "file:$ENVELOP_WERK/geheim.hex" -out "$ev_uit" || return 1
    [ "$(cat "$ENVELOP_WERK/cms.rc" 2>/dev/null)" = 0 ] || return 1
    [ "$(head -c 8 "$ev_uit")" = 'Salted__' ] || return 1
  done
  [ "$ev_n" -ge 1 ] || return 1
  printf '%s\n' "$ev_n" > "$ENVELOP_WERK/delen"
}

# envelop_publiceer DOEL AANTAL: de tijdelijke namen worden de echte.
envelop_publiceer() {
  ep_map="$(dirname "$1")"; ep_naam="$(basename "$1")"; ep_i=1
  while [ "$ep_i" -le "$2" ]; do
    ep_nr="$(printf '%04d' "$ep_i")"
    mv "$ep_map/.$ep_naam.$ep_nr.tmp" "$1.$ep_nr" || return 1
    ep_i=$((ep_i + 1))
  done
  mv "$ep_map/.$ep_naam.kem.tmp" "$1.kem"
}

# envelop_open_delen BASIS AANTAL KLASSIEK_PRIVE KEM_PRIVE UIT [WACHTZINBESTAND [LIJST NAAM]]
#   LIJST is de gekeurde controlesomlijst (envelop_controleer_set of
#   envelop_controleer_sleutelset) en NAAM hoe BASIS daarin heet. Tussen het keuren
#   en het openen typen de houders hun wachtzin, en al die tijd kan een ander op
#   de opslag schrijven. Daarom gaat de kapsel en elk deel eerst naar een eigen
#   kopie naast UIT; past die niet bij LIJST, dan stopt het voor er iets opengaat.
#   Zonder LIJST is er niets ondertekend om tegen te houden (een laag van een
#   sleutelpakket; daar telt het ID van de sleutel die eruit komt).
#   Per deel gaat laag 2 in een pijp naar laag 1. Een verkeerde sleutel of een
#   gewijzigde byte eindigt bij laag 1: AES-256-GCM geeft geen klaartekst vrij
#   die niet klopt (gemeten: nul bytes). Een deel komt pas bij UIT nadat het is
#   goedgekeurd. Geeft 1 terug en laat geen UIT achter als het niet lukt.
envelop_open_delen() {
  eo_basis="$1"; eo_aantal="$2"; eo_klassiek="$3"; eo_pq="$4"; eo_uit="$5"
  eo_pass="$(envelop_passin "${6:-}")"; eo_lijst="${7:-}"; eo_naam="${8:-}"; ENVELOP_REDEN=''
  envelop_open_bron kem || return 1
  if [ "$(envelop_bytes "$eo_bron")" -ne "$ENVELOP_KEM_BYTES" ] ||
     ! openssl pkeyutl -decap -inkey "$eo_pq" -passin "$eo_pass" -in "$eo_bron" -secret "$ENVELOP_WERK/geheim.bin" 2>/dev/null; then
    rm -f "$eo_uit.bron"; return 1
  fi
  envelop_geheim_hex || { envelop_wis "$ENVELOP_WERK/geheim.bin" "$ENVELOP_WERK/geheim.hex"; rm -f "$eo_uit.bron"; return 1; }
  eo_i=1; eo_rc=0
  true > "$eo_uit" || eo_rc=1
  while [ "$eo_rc" -eq 0 ] && [ "$eo_i" -le "$eo_aantal" ]; do
    envelop_open_bron "$(printf '%04d' "$eo_i")" || { eo_rc=1; break; }
    if openssl enc -d -aes-256-ctr -pbkdf2 -iter "$ENVELOP_ITER" -md sha256 \
         -pass "file:$ENVELOP_WERK/geheim.hex" -in "$eo_bron" 2>/dev/null |
       openssl cms -decrypt -binary -inform DER -inkey "$eo_klassiek" -passin "$eo_pass" \
         -out "$eo_uit.deel" 2>/dev/null; then
      cat "$eo_uit.deel" >> "$eo_uit" || eo_rc=1
      true > "$eo_uit.deel"
    else
      eo_rc=1
    fi
    eo_i=$((eo_i + 1))
  done
  envelop_wis "$ENVELOP_WERK/geheim.hex"
  rm -f "$eo_uit.deel" "$eo_uit.bron"
  if [ "$eo_rc" -ne 0 ]; then rm -f "$eo_uit"; return 1; fi
  return 0
}
# Zet eo_bron: het bestand waaruit envelop_open_delen ontsleutelt.
envelop_open_bron() {
  eo_bron="$eo_basis.$1"
  [ -r "$eo_bron" ] || { ENVELOP_REDEN="$(basename "$eo_bron") ontbreekt"; return 1; }
  [ -n "$eo_lijst" ] || return 0
  cat "$eo_bron" > "$eo_uit.bron" || { ENVELOP_REDEN="$(basename "$eo_bron") is niet te kopieren naar de werkmap"; rm -f "$eo_uit.bron"; return 1; }
  eo_bron="$eo_uit.bron"
  if ! grep -qxF -- "$(envelop_sha256 "$eo_bron")  $eo_naam.$1" "$eo_lijst"; then
    ENVELOP_REDEN="$eo_naam.$1 is veranderd nadat de set was gekeurd"; rm -f "$eo_uit.bron"; return 1
  fi
}

# Twee handtekeningstelsels, elk klassiek EN post-quantum:
#   teken   de dagelijkse sleutel van de back-upserver   Ed25519 + ML-DSA-87
#   wortel  de zelden gebruikte sleutel van de eigenaar  Ed25519 + SLH-DSA-SHA2-256s
envelop_stelsel() {
  case "$1" in
    teken) ENVELOP_PQ_ALG='ML-DSA-87'; ENVELOP_PQ_EXT='mldsa87'; ENVELOP_PQ_BYTES=4627 ;;
    wortel) ENVELOP_PQ_ALG='SLH-DSA-SHA2-256s'; ENVELOP_PQ_EXT='slhdsa256s'; ENVELOP_PQ_BYTES=29792 ;;
    *) return 1 ;;
  esac
}

# envelop_teken STELSEL BESTAND ED_PRIVE PQ_PRIVE [WACHTZINBESTAND]
envelop_teken() {
  envelop_stelsel "$1" || return 1
  et_pass="$(envelop_passin "${5:-}")"
  openssl pkeyutl -sign -inkey "$3" -passin "$et_pass" -rawin -in "$2" -out "$2.sig.ed25519" 2>/dev/null || return 1
  openssl pkeyutl -sign -inkey "$4" -passin "$et_pass" -rawin -in "$2" -out "$2.sig.$ENVELOP_PQ_EXT" 2>/dev/null || return 1
}

# envelop_getekend STELSEL BESTAND ED_PUBLIEK PQ_PUBLIEK
#   0 alleen als BEIDE handtekeningen kloppen en de sleutels van het juiste type
#   zijn. Twee klassieke sleutels aanbieden levert dus geen "hybride" op.
envelop_getekend() {
  envelop_stelsel "$1" || return 1
  [ -r "$2.sig.ed25519" ] && [ -r "$2.sig.$ENVELOP_PQ_EXT" ] || return 1
  [ "$(envelop_soort_publiek "$3")" = "$ENVELOP_ED_ALG Public-Key:" ] || return 1
  [ "$(envelop_soort_publiek "$4")" = "$ENVELOP_PQ_ALG Public-Key:" ] || return 1
  [ "$(envelop_bytes "$2.sig.ed25519")" -eq 64 ] || return 1
  [ "$(envelop_bytes "$2.sig.$ENVELOP_PQ_EXT")" -eq "$ENVELOP_PQ_BYTES" ] || return 1
  openssl pkeyutl -verify -pubin -inkey "$3" -rawin -in "$2" -sigfile "$2.sig.ed25519" >/dev/null 2>&1 || return 1
  openssl pkeyutl -verify -pubin -inkey "$4" -rawin -in "$2" -sigfile "$2.sig.$ENVELOP_PQ_EXT" >/dev/null 2>&1 || return 1
}

# Een ondertekend stuk is een kopregel en daarna alleen regels naam=waarde uit
# een vast alfabet. De kopregel zegt wat voor stuk het is en zit IN de
# ondertekende bytes: een manifest kan dus nooit voor een register doorgaan.
# envelop_stuk_vorm BESTAND KOP [MAXREGELS]
envelop_stuk_vorm() {
  [ -f "$1" ] && [ -r "$1" ] || return 1
  [ "$(envelop_bytes "$1")" -le 262144 ] || return 1
  [ "$(sed -n 1p "$1")" = "$2" ] || return 1
  [ "$(wc -l < "$1" | tr -d ' ')" -le "${3:-128}" ] || return 1
  if tail -n +2 "$1" | grep -Evq '^[a-z0-9-]+=[A-Za-z0-9 .,:_+()/@-]*$'; then return 1; fi
  return 0
}

# Vrije tekst (een reden, een toelichting) teruggebracht tot wat envelop_stuk_vorm
# toelaat. Het vervangteken is een spatie en moet zelf in die set staan: een
# teken erbuiten maakt een stuk dat zijn eigen controle niet haalt.
envelop_tekst() { printf '%s' "$1" | tr -c 'A-Za-z0-9 .,:_+()/@-' ' ' | cut -c1-240; }

# envelop_veld BESTAND NAAM -> de waarde; faalt als NAAM niet precies een keer voorkomt.
envelop_veld() {
  [ "$(grep -c "^$2=" "$1")" -eq 1 ] || return 1
  sed -n "s/^$2=//p" "$1"
}

# envelop_register_vertrouwd SLEUTELMAP WORTEL_IDS [MINIMUM_VOLGNUMMER]
#   WORTEL_IDS is "<Ed25519-ID>:<SLH-DSA-ID>" van de vertrouwenskaart. Alleen
#   die twee getallen worden op voorhand vertrouwd; alles in SLEUTELMAP mag
#   overal vandaan komen en moet zich hieraan bewijzen. Een minimaal
#   volgnummer houdt een oud register tegen waarin een ingetrokken sleutel nog
#   gewoon meedoet.
envelop_register_vertrouwd() {
  er_map="$1"; ENVELOP_REDEN=''; ENVELOP_REGISTER=''; ENVELOP_SLEUTELMAP=''
  er_ed="${2%%:*}"; er_pq="${2#*:}"
  if ! envelop_is_hex64 "$er_ed" || ! envelop_is_hex64 "$er_pq"; then
    ENVELOP_REDEN="de wortel-ID's ontbreken of hebben niet de vorm <Ed25519-ID>:<SLH-DSA-ID>; neem ze over van de vertrouwenskaart"
    return 1
  fi
  if [ ! -r "$er_map/wortel.ed25519.pub" ] || [ ! -r "$er_map/wortel.slhdsa256s.pub" ] || [ ! -r "$er_map/sleutelregister" ]; then
    ENVELOP_REDEN="de sleutelmap mist het sleutelregister of de publieke wortelsleutels"
    return 1
  fi
  if [ "$(envelop_id_publiek "$er_map/wortel.ed25519.pub")" != "$er_ed" ] ||
     [ "$(envelop_id_publiek "$er_map/wortel.slhdsa256s.pub")" != "$er_pq" ]; then
    ENVELOP_REDEN="de wortelsleutels in de sleutelmap zijn niet de sleutels van de vertrouwenskaart"
    return 1
  fi
  if ! envelop_getekend wortel "$er_map/sleutelregister" "$er_map/wortel.ed25519.pub" "$er_map/wortel.slhdsa256s.pub"; then
    ENVELOP_REDEN="de handtekeningen onder het sleutelregister kloppen niet (Ed25519 en SLH-DSA moeten beide kloppen)"
    return 1
  fi
  if ! envelop_stuk_vorm "$er_map/sleutelregister" "$ENVELOP_REGISTER_KOP" 512; then
    ENVELOP_REDEN="het sleutelregister heeft een onbekende vorm"
    return 1
  fi
  er_nr="$(envelop_veld "$er_map/sleutelregister" volgnummer)" || er_nr=''
  case "$er_nr" in
    ''|*[!0-9]*) ENVELOP_REDEN="het sleutelregister draagt geen volgnummer"; return 1 ;;
  esac
  case "${3:-0}" in
    ''|*[!0-9]*) ENVELOP_REDEN="het minimale volgnummer van het register is geen getal"; return 1 ;;
  esac
  if [ "$er_nr" -lt "${3:-0}" ]; then
    ENVELOP_REDEN="het sleutelregister (volgnummer $er_nr) is ouder dan het minimum ${3}; dit is een verouderd register"
    return 1
  fi
  ENVELOP_REGISTER="$er_map/sleutelregister"; ENVELOP_SLEUTELMAP="$er_map"; ENVELOP_REGISTER_NR="$er_nr"
}

# Een regel in het register:
#   sleutel=<rol> <algoritme> <id> <status> <vanaf> <tot> <naam>
# status actief of uitgefaseerd: geldig voor vanaf <= STEMPEL < tot ("-" = open).
# status ingetrokken: nooit geldig, ook niet voor oude sets. Wie de sleutel
# steelt kan immers elke stempel schrijven.
#
# envelop_register_sleutel ROL ALGORITME ID STEMPEL
envelop_register_sleutel() {
  ers_rc=0
  awk -v rol="$1" -v alg="$2" -v id="$3" -v s="$4" -v mag="${ENVELOP_INGETROKKEN_MAG:-0}" '
    index($0, "sleutel=") == 1 {
      split(substr($0, 9), f, " ")
      if (f[1] == rol && f[2] == alg && f[3] == id) {
        gevonden = 1
        if (f[4] == "ingetrokken") { if (mag != "1") { code = 3; exit } ingetrokken = 1 }
        else if (f[4] != "actief" && f[4] != "uitgefaseerd") { code = 6; exit }
        if ((s "") < (f[5] "")) { code = 4; exit }
        if (f[6] != "-" && !((s "") < (f[6] ""))) { code = 5; exit }
        code = ingetrokken ? 7 : 0; exit
      }
    }
    END { if (!gevonden) exit 2; exit code }' "$ENVELOP_REGISTER" || ers_rc=$?
  ers_kort="$(printf '%s' "$3" | cut -c1-16)"
  case "$ers_rc" in
    0) return 0 ;;
    7) ENVELOP_INGETROKKEN=1; return 0 ;;
    2) ENVELOP_REDEN="sleutel $ers_kort ($1, $2) staat niet in het sleutelregister" ;;
    3) ENVELOP_INGETROKKEN=1; ENVELOP_REDEN="sleutel $ers_kort ($1) is ingetrokken" ;;
    4) ENVELOP_REDEN="sleutel $ers_kort ($1) was op $4 nog niet geldig" ;;
    5) ENVELOP_REDEN="sleutel $ers_kort ($1) was op $4 al uitgefaseerd" ;;
    *) ENVELOP_REDEN="het sleutelregister is op de regel van sleutel $ers_kort niet te lezen" ;;
  esac
  return 1
}

# envelop_register_actief ROL -> "<algoritme> <id>" van de ene sleutel die NU
# voor ROL in gebruik is. Nul of meer dan een is een fout: dan is niet te
# zeggen naar wie er versleuteld of waarmee er getekend moet worden.
envelop_register_actief() {
  awk -v rol="$1" -v nu="$(envelop_nu)" '
    index($0, "sleutel=") == 1 {
      split(substr($0, 9), f, " ")
      if (f[1] == rol && f[4] == "actief" && !((nu "") < (f[5] "")) && (f[6] == "-" || (nu "") < (f[6] ""))) { n++; uit = f[2] " " f[3] }
    }
    END { if (n != 1) exit 1; print uit }' "$ENVELOP_REGISTER"
}

# envelop_ongetekend_verdacht STEMPEL: 0 als een set ZONDER handtekening van na de
# sleutelceremonie is. Daarna hoort elke set er een te dragen; wie bij de opslag kan,
# kan er zelf een zonder neerzetten. Zet ENVELOP_CEREMONIE. Zonder register is er
# niets te zeggen.
envelop_ongetekend_verdacht() {
  [ -r "$ENVELOP_REGISTER" ] || return 1
  ENVELOP_CEREMONIE="$(awk '$1 == "sleutel=teken-klassiek" && (eerste == "" || ($5 "") < eerste) { eerste = $5 } END { print eerste }' "$ENVELOP_REGISTER")"
  [ -n "$ENVELOP_CEREMONIE" ] && ! envelop_voor "$1" "$ENVELOP_CEREMONIE"
}
ENVELOP_VERDACHT='heeft geen handtekening en is van NA de sleutelceremonie. Iedereen die bij de opslag kan, kan hem hebben gemaakt; een herstel neemt hem niet vanzelf'

# envelop_stuk_echt BESTAND KOP TIJDVELD [GETEKEND]
#   0 als BESTAND de verwachte vorm heeft en BEIDE handtekeningen kloppen onder
#   sleutels die het register toelaat op het moment dat in TIJDVELD staat.
#   Het stuk noemt zelf zijn sleutels, maar kiest niet zelf zijn vertrouwen:
#   een sleutel telt alleen als de wortel hem in het register heeft gezet.
#   GETEKEND is een tweede tijdstip, van envelop_keten_momenten: was de sleutel op
#   TIJDVELD niet geldig maar toen wel, dan is dat ook goed.
envelop_stuk_echt() {
  se_f="$1"; se_naam="$(basename "$1")"
  if ! envelop_stuk_vorm "$se_f" "$2"; then ENVELOP_REDEN="$se_naam heeft een onbekende vorm"; return 1; fi
  se_tijd="$(envelop_veld "$se_f" "$3")" || se_tijd=''
  if ! envelop_is_stempel "$se_tijd"; then ENVELOP_REDEN="$se_naam draagt geen geldig tijdstip"; return 1; fi
  se_k="$(envelop_veld "$se_f" teken-klassiek)" || se_k=''
  se_p="$(envelop_veld "$se_f" teken-postquantum)" || se_p=''
  envelop_stelsel teken
  case "$se_k" in "$ENVELOP_ED_ALG":*) se_kid="${se_k#*:}" ;; *) ENVELOP_REDEN="$se_naam noemt geen $ENVELOP_ED_ALG-ondertekensleutel"; return 1 ;; esac
  case "$se_p" in "$ENVELOP_PQ_ALG":*) se_pid="${se_p#*:}" ;; *) ENVELOP_REDEN="$se_naam noemt geen $ENVELOP_PQ_ALG-ondertekensleutel"; return 1 ;; esac
  if ! envelop_is_hex64 "$se_kid" || ! envelop_is_hex64 "$se_pid"; then ENVELOP_REDEN="$se_naam noemt geen geldige sleutel-ID's"; return 1; fi
  if envelop_is_stempel "${4:-}" && ! envelop_register_sleutel teken-klassiek "$ENVELOP_ED_ALG" "$se_kid" "$se_tijd"; then se_tijd="$4"; ENVELOP_REDEN=''; fi
  envelop_register_sleutel teken-klassiek "$ENVELOP_ED_ALG" "$se_kid" "$se_tijd" || return 1
  envelop_register_sleutel teken-postquantum "$ENVELOP_PQ_ALG" "$se_pid" "$se_tijd" || return 1
  se_kpub="$ENVELOP_SLEUTELMAP/sleutels/$se_kid.pub"; se_ppub="$ENVELOP_SLEUTELMAP/sleutels/$se_pid.pub"
  if [ ! -r "$se_kpub" ] || [ ! -r "$se_ppub" ] ||
     [ "$(envelop_id_publiek "$se_kpub")" != "$se_kid" ] || [ "$(envelop_id_publiek "$se_ppub")" != "$se_pid" ]; then
    ENVELOP_REDEN="de publieke ondertekensleutels van $se_naam ontbreken in de sleutelmap of dragen een ander ID"
    return 1
  fi
  if ! envelop_getekend teken "$se_f" "$se_kpub" "$se_ppub"; then
    ENVELOP_REDEN="de handtekeningen onder $se_naam kloppen niet (Ed25519 en ML-DSA-87 moeten beide kloppen)"
    return 1
  fi
  return 0
}

# envelop_eigen_kopie STUK LIJST
#   Een ondertekend stuk met zijn twee handtekeningen (en een LIJST die erbij
#   hoort, of niets) naar de werkmap. Wat daar wordt gekeurd is wat daarna wordt
#   gebruikt; een verwisseling op de opslag doet er dan niet meer toe. head: een
#   te groot bestand mag het werkgeheugen niet vullen; afgekapt klopt het nergens.
#   Zet ENVELOP_KOPIE.
envelop_eigen_kopie() {
  ENVELOP_KOPIE="$ENVELOP_WERK/gekeurd"
  mkdir -p "$ENVELOP_KOPIE" || return 1
  for ek_f in "$1" "$1.sig.ed25519" "$1.sig.mldsa87" ${2:+"$2"}; do
    rm -f "$ENVELOP_KOPIE/$(basename "$ek_f")"
    [ ! -r "$ek_f" ] || head -c 16777217 "$ek_f" > "$ENVELOP_KOPIE/$(basename "$ek_f")" || return 1
  done
}

# envelop_sleutelmap_uit_tar TAR DOELMAP
#   Elke set draagt een momentopname van de sleutelmap mee, zodat hij jaren
#   later nog te controleren is. Die momentopname is op dit punt nog NIET
#   vertrouwd: daarom alleen gewone bestanden met bekende namen, en pas daarna
#   de toets aan de wortel-ID's (envelop_register_vertrouwd).
envelop_sleutelmap_uit_tar() {
  [ -r "$1" ] || return 1
  # Eerst een eigen kopie: hieronder wordt de tar drie keer gelezen.
  sm_rc=0
  head -c 16777217 "$1" > "$ENVELOP_WERK/sleutelmap.tar" && envelop_sleutelmap_uit_tar_ "$ENVELOP_WERK/sleutelmap.tar" "$2" || sm_rc=1
  rm -f "$ENVELOP_WERK/sleutelmap.tar"
  return "$sm_rc"
}
envelop_sleutelmap_uit_tar_() {
  [ "$(envelop_bytes "$1")" -le 16777216 ] || return 1
  if tar -tf "$1" | grep -Evqx '(sleutelregister(\.sig\.(ed25519|slhdsa256s))?|wortel\.(ed25519|slhdsa256s)\.pub|sleutels/|pakketten/|sleutels/[0-9a-f]{64}\.pub|pakketten/[0-9a-f]{64}/|pakketten/[0-9a-f]{64}/(pakket|deel-[0-9-]+\.pq\.(0001|kem)))'; then return 1; fi
  if tar -tvf "$1" | grep -Evq '^[-d]'; then return 1; fi
  mkdir -p "$2" && tar -xf "$1" -C "$2" || return 1
  if find "$2" -type l | grep -q .; then return 1; fi
  return 0
}

# envelop_register_laad TAR
#   Het register uit RTG_BACKUP_KEYS_DIR, of anders uit de momentopname TAR die
#   de set zelf meedraagt. In beide gevallen telt alleen wat de wortel van de
#   vertrouwenskaart (RTG_BACKUP_ROOT_IDS) heeft ondertekend.
envelop_register_laad() {
  if [ -n "${RTG_BACKUP_KEYS_DIR:-}" ]; then
    if [ ! -d "$RTG_BACKUP_KEYS_DIR" ]; then ENVELOP_REDEN="RTG_BACKUP_KEYS_DIR is geen map"; return 1; fi
    rl_map="$RTG_BACKUP_KEYS_DIR"
  else
    rl_map="$ENVELOP_WERK/sleutelmap"
    rm -rf "$rl_map"
    if ! envelop_sleutelmap_uit_tar "$1" "$rl_map"; then
      ENVELOP_REDEN="de momentopname van de sleutelmap ($(basename "$1")) ontbreekt of bevat iets onverwachts; geef de sleutelmap op met RTG_BACKUP_KEYS_DIR"
      return 1
    fi
  fi
  envelop_register_vertrouwd "$rl_map" "${RTG_BACKUP_ROOT_IDS:-}" "${RTG_BACKUP_REGISTER_MIN:-0}"
}

# envelop_manifest_echt BESTAND KOP STEMPEL
#   Wat een back-upset en een sleutelset delen: de vorm en de twee
#   handtekeningen, het stempel, de envelop en de twee ontvangers, alle getoetst
#   aan het register. Zet ENVELOP_ONTVANGER_KLASSIEK en ENVELOP_ONTVANGER_PQ.
envelop_manifest_echt() {
  me_m="$1"; me_s="$3"
  envelop_stuk_echt "$me_m" "$2" stempel || return 1
  if [ "$(envelop_veld "$me_m" stempel)" != "$me_s" ]; then ENVELOP_REDEN="het manifest hoort bij een andere set dan $me_s"; return 1; fi
  me_suite="$(envelop_veld "$me_m" envelop)" || me_suite=''
  if [ "$me_suite" != "$ENVELOP_SUITE" ]; then
    ENVELOP_REDEN="set $me_s gebruikt envelop '$me_suite' en dit script kent alleen '$ENVELOP_SUITE'; gebruik de herstelkit waarmee de set is gemaakt"
    return 1
  fi
  me_ok="$(envelop_veld "$me_m" ontvanger-klassiek)" || me_ok=''
  me_op="$(envelop_veld "$me_m" ontvanger-postquantum)" || me_op=''
  case "$me_op" in "$ENVELOP_KEM":*) ;; *) ENVELOP_REDEN="het manifest van $me_s noemt geen $ENVELOP_KEM-ontvanger"; return 1 ;; esac
  case "$me_ok" in RSA-*:*) ;; *) ENVELOP_REDEN="het manifest van $me_s noemt geen klassieke ontvanger"; return 1 ;; esac
  # Een ingetrokken ENVELOPsleutel betekent: er wordt niets nieuws meer naar
  # verzegeld. Een set die er al naar verzegeld is blijft echt (dat zeggen de
  # handtekeningen) en moet te herstellen blijven; hem weigeren zou alleen
  # onszelf treffen. Bij een ingetrokken ONDERTEKENsleutel ligt dat anders.
  me_vlag="${ENVELOP_INGETROKKEN:-0}"; me_mag="${ENVELOP_INGETROKKEN_MAG:-0}"; ENVELOP_INGETROKKEN_MAG=1; me_rc=0
  envelop_register_sleutel envelop-klassiek "${me_ok%%:*}" "${me_ok#*:}" "$me_s" &&
    envelop_register_sleutel envelop-postquantum "$ENVELOP_KEM" "${me_op#*:}" "$me_s" || me_rc=1
  ENVELOP_INGETROKKEN_MAG="$me_mag"; ENVELOP_INGETROKKEN="$me_vlag"
  [ "$me_rc" -eq 0 ] || return 1
  ENVELOP_ONTVANGER_KLASSIEK="${me_ok#*:}"; ENVELOP_ONTVANGER_PQ="${me_op#*:}"
}

# envelop_rijen_sql: SQL voor psql die van elke gewone tabel de rijen telt, als
# "schema.tabel|aantal". Alleen wat pg_dump ook meeneemt: geen tijdelijke
# tabellen van een ander en geen tabellen die bij een uitbreiding horen. De
# back-up en het herstel gebruiken dezelfde vraag; anders vergelijkt niemand iets.
envelop_rijen_sql() {
  cat <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind = 'r' AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
 ORDER BY n.nspname, c.relname \gexec
SQL
}
envelop_rijen_som() { awk -F'|' '{ n += $NF } END { printf "%.0f\n", n }' "$1"; }

# envelop_som_klopt MAP LIJST: rekent in MAP elk bestand uit LIJST na. Klopt er
# een niet, dan noemt ENVELOP_REDEN het eerste: wie herstelt moet weten of er een
# schijf kapot is of een bestand weg.
envelop_som_klopt() {
  if (cd "$1" && sha256sum -c "$2") > "$ENVELOP_WERK/som.uitslag" 2>/dev/null; then return 0; fi
  # de naam komt uit de lijst zelf: niet elke sha256sum schrijft een naam met een spatie hetzelfde op
  sk_nr="$(grep -nv ': OK$' "$ENVELOP_WERK/som.uitslag" 2>/dev/null | sed -n '1s/:.*//p')"; sk_pad=''
  if [ -n "$sk_nr" ]; then sk_pad="$(cd "$1" && sed -n 's/^[0-9a-f]\{64\} [ *]//p' "$2" | sed -n "${sk_nr}p")"; fi
  if [ -n "$sk_pad" ] && [ ! -e "$1/$sk_pad" ]; then ENVELOP_REDEN="$sk_pad ontbreekt"
  else ENVELOP_REDEN="${sk_pad:-een bestand} is beschadigd of veranderd; de controlesom klopt niet"
  fi
  return 1
}

# envelop_controleer_set MAP STEMPEL [volledig|licht]
#   De controle die GEEN privesleutel vraagt en dus door iedereen kan worden
#   gedaan: handtekeningen, register, manifest, de controlesomlijst en (bij
#   "volledig") elke byte van elk bestand. MAP is /backups of een off-site
#   setmap; de indeling daaronder is dezelfde. Vraagt een vertrouwd register
#   (envelop_register_vertrouwd). Zet de reden in ENVELOP_REDEN, en in
#   ENVELOP_MANIFEST en ENVELOP_LIJST de eigen kopie van wat is goedgekeurd. Wie
#   daarna een veld leest of een deel opent, doet dat daarmee en niet met MAP.
envelop_controleer_set() {
  ec_map="$1"; ec_s="$2"; ec_diepte="${3:-volledig}"
  ec_m="$ec_map/$ec_s.manifest"; ec_som="$ec_map/$ec_s.sha256"
  ENVELOP_REDEN=''
  if ! envelop_is_stempel "$ec_s"; then ENVELOP_REDEN="$ec_s is geen stempel"; return 1; fi
  if [ ! -r "$ec_m" ]; then
    ENVELOP_REDEN="het manifest van $ec_s ontbreekt"
    if [ -e "$ec_map/postgres/$ec_s.dump.cms" ]; then ENVELOP_REDEN="$ENVELOP_REDEN; hij is alleen klassiek versleuteld en of hij echt is valt niet vast te stellen"; fi
    return 1
  fi
  envelop_eigen_kopie "$ec_m" "$ec_som" || { ENVELOP_REDEN="het manifest van $ec_s is niet te kopieren naar de werkmap"; return 1; }
  ec_m="$ENVELOP_KOPIE/$ec_s.manifest"; ec_som="$ENVELOP_KOPIE/$ec_s.sha256"
  envelop_manifest_echt "$ec_m" "$ENVELOP_MANIFEST_KOP" "$ec_s" || return 1
  if [ ! -r "$ec_som" ]; then ENVELOP_REDEN="de controlesomlijst van $ec_s ontbreekt"; return 1; fi
  if [ "$(envelop_sha256 "$ec_som")" != "$(envelop_veld "$ec_m" sha256-lijst)" ]; then
    ENVELOP_REDEN="de controlesomlijst van $ec_s is niet de lijst die ondertekend is"
    return 1
  fi
  # De lijst is ondertekend, maar wat er in mag staan ligt hier nog eens vast:
  # alleen de bestanden van deze set, zonder pad dat de setmap kan verlaten.
  if grep -Evq "^[0-9a-f]{64}  (postgres/$ec_s\.dump\.pq\.([0-9]{4}|kem)|app/$ec_s\.tar\.gz\.pq\.([0-9]{4}|kem)|geld/$ec_s\.json\.pq\.([0-9]{4}|kem)|sleutels/$ec_s\.sleutels\.tar)\$" "$ec_som"; then
    ENVELOP_REDEN="de ondertekende lijst van $ec_s noemt een bestand dat niet bij de set hoort"
    return 1
  fi
  ec_db="$(envelop_veld "$ec_m" database-delen)" || ec_db=''
  ec_app="$(envelop_veld "$ec_m" app-delen)" || ec_app=''
  ec_geld="$(envelop_veld "$ec_m" geld-delen)" || ec_geld=''
  ec_genesis="$(envelop_veld "$ec_m" geld-genesis)" || ec_genesis=''
  ec_gsleutel="$(envelop_veld "$ec_m" geld-sleutel)" || ec_gsleutel=''
  case "$ec_db:$ec_app:$ec_geld" in *[!0-9:]*|:*|*::*|*:) ENVELOP_REDEN="het manifest van $ec_s noemt geen aantal delen"; return 1 ;; esac
  if [ -z "$ec_genesis" ] || [ -z "$ec_gsleutel" ]; then ENVELOP_REDEN="het manifest van $ec_s zegt niet welke geldstand erin zit"; return 1; fi
  envelop_delen_compleet "$ec_som" "postgres/$ec_s\.dump\.pq" "$ec_db" 1 || { ENVELOP_REDEN="de databasedump van $ec_s is niet compleet in de ondertekende lijst"; return 1; }
  envelop_delen_compleet "$ec_som" "app/$ec_s\.tar\.gz\.pq" "$ec_app" 0 || { ENVELOP_REDEN="het app-archief van $ec_s is niet compleet in de ondertekende lijst"; return 1; }
  envelop_delen_compleet "$ec_som" "geld/$ec_s\.json\.pq" "$ec_geld" 0 || { ENVELOP_REDEN="de geldstand van $ec_s is niet compleet in de ondertekende lijst"; return 1; }
  if [ "$ec_diepte" = volledig ]; then
    envelop_som_klopt "$ec_map" "$ec_som" || return 1
  else
    while read -r ec_hash ec_pad; do
      if [ -z "$ec_hash" ] || [ ! -f "$ec_map/$ec_pad" ]; then ENVELOP_REDEN="bestand $ec_pad van $ec_s ontbreekt"; return 1; fi
    done < "$ec_som"
  fi
  ENVELOP_MANIFEST="$ec_m"; ENVELOP_LIJST="$ec_som"
  ENVELOP_DB_DELEN="$ec_db"; ENVELOP_APP_DELEN="$ec_app"
  ENVELOP_GELD_DELEN="$ec_geld"; ENVELOP_GELD_GENESIS="$ec_genesis"; ENVELOP_GELD_SLEUTEL="$ec_gsleutel"
  return 0
}

# envelop_controleer_sleutelset MAP
#   Een sleutelset (backup.sh, RTG_BACKUP_SLEUTELSET) zonder hem te openen:
#   handtekeningen, register en elke byte. Zet ENVELOP_SLEUTELSET_DELEN en
#   ENVELOP_SLEUTELSET_MANIFEST (de eigen kopie die is goedgekeurd).
envelop_controleer_sleutelset() {
  cs_m="$1/sleutelset.manifest"; ENVELOP_REDEN=''
  if [ ! -r "$cs_m" ]; then ENVELOP_REDEN="$1 bevat geen sleutelset.manifest"; return 1; fi
  envelop_eigen_kopie "$cs_m" || { ENVELOP_REDEN="sleutelset.manifest is niet te kopieren naar de werkmap"; return 1; }
  cs_m="$ENVELOP_KOPIE/sleutelset.manifest"
  envelop_register_laad "$1/sleutelmap.tar" || return 1
  envelop_stuk_vorm "$cs_m" "$ENVELOP_SLEUTELSET_KOP" || { ENVELOP_REDEN="sleutelset.manifest heeft een onbekende vorm"; return 1; }
  ENVELOP_SLEUTELSET_STEMPEL="$(envelop_veld "$cs_m" stempel)" || ENVELOP_SLEUTELSET_STEMPEL=''
  envelop_manifest_echt "$cs_m" "$ENVELOP_SLEUTELSET_KOP" "$ENVELOP_SLEUTELSET_STEMPEL" || return 1
  sed -n 's/^bestand=\([0-9a-f]\{64\}\) \([A-Za-z0-9.]*\)$/\1  \2/p' "$cs_m" > "$ENVELOP_WERK/sleutelset.lijst"
  cs_n="$(envelop_veld "$cs_m" delen)" || cs_n=''
  case "$cs_n" in ''|*[!0-9]*) ENVELOP_REDEN="sleutelset.manifest noemt geen aantal delen"; return 1 ;; esac
  if [ "$(grep -c '^bestand=' "$cs_m")" -ne $((cs_n + 2)) ] ||
     ! envelop_delen_compleet "$ENVELOP_WERK/sleutelset.lijst" 'sleutelset\.pq' "$cs_n" 1 ||
     ! grep -q '  sleutelmap\.tar$' "$ENVELOP_WERK/sleutelset.lijst"; then
    ENVELOP_REDEN="sleutelset.manifest noemt niet precies de bestanden van een sleutelset"; return 1
  fi
  envelop_som_klopt "$1" "$ENVELOP_WERK/sleutelset.lijst" || return 1
  ENVELOP_SLEUTELSET_DELEN="$cs_n"; ENVELOP_SLEUTELSET_MANIFEST="$cs_m"
}

# envelop_sleutelset_uitpakken MAP KLASSIEK_PRIVE KEM_PRIVE WACHTZINBESTAND UITMAP
#   Na envelop_controleer_sleutelset. UITMAP krijgt app/ (sleutelbestanden van
#   de datamap) en server/ (de geheimen van de server) en hoort op tmpfs of op
#   de nieuwe server zelf.
envelop_sleutelset_uitpakken() {
  if ! envelop_open_delen "$1/sleutelset.pq" "$ENVELOP_SLEUTELSET_DELEN" "$2" "$3" "$ENVELOP_WERK/sleutelset.tar" "$4" "$ENVELOP_WERK/sleutelset.lijst" sleutelset.pq; then
    ENVELOP_REDEN="de sleutelset gaat niet open${ENVELOP_REDEN:+: }${ENVELOP_REDEN:- met deze sleutels}"; return 1
  fi
  su_rc=0
  if tar -tf "$ENVELOP_WERK/sleutelset.tar" | grep -Evqx '(app|server)/([A-Za-z0-9_][A-Za-z0-9._-]*)?' ||
     tar -tvf "$ENVELOP_WERK/sleutelset.tar" | grep -Evq '^[-d]'; then
    ENVELOP_REDEN="de sleutelset bevat een onverwacht bestand"; su_rc=1
  elif ! mkdir -p "$5" || ! tar -xf "$ENVELOP_WERK/sleutelset.tar" -C "$5"; then
    ENVELOP_REDEN="de sleutelset is niet uit te pakken in $5"; su_rc=1
  fi
  envelop_wis "$ENVELOP_WERK/sleutelset.tar"
  return "$su_rc"
}

# envelop_delen_compleet LIJST PATROON AANTAL MINIMUM: de delen 0001..AANTAL en
# precies een kapsel, niets meer en niets minder.
envelop_delen_compleet() {
  [ "$3" -ge "$4" ] || return 1
  [ "$(grep -Ec "  $2\.[0-9]{4}\$" "$1")" -eq "$3" ] || return 1
  ed_kem=1; [ "$3" -gt 0 ] || ed_kem=0
  [ "$(grep -Ec "  $2\.kem\$" "$1")" -eq "$ed_kem" ] || return 1
  ed_i=1
  while [ "$ed_i" -le "$3" ]; do
    grep -Eq "  $2\.$(printf '%04d' "$ed_i")\$" "$1" || return 1
    ed_i=$((ed_i + 1))
  done
  return 0
}

# envelop_uitvoering MAP SOORT STEMPEL UITSLAG TOELICHTING ED_PRIVE PQ_PRIVE ED_ID PQ_ID [EXTRA]
#   Het bewijsstuk van een uitvoering. Elk stuk draagt de SHA-256 van het vorige,
#   dus een stuk ertussenuit halen breekt de keten, en het is ondertekend zoals
#   een manifest. EXTRA is een bestand met regels naam=waarde (metingen).
#   Het NIEUWSTE stuk weghalen ziet een keten zelf niet; daarvoor gaat van elk
#   stuk een kopie naar de write-once off-site plek.
envelop_uitvoering() {
  eu_map="$1/uitvoeringen"; eu_soort="$2"
  eu_tekst="$(envelop_tekst "$5")"
  mkdir -p "$eu_map" 2>/dev/null || return 1
  eu_tijd="$(envelop_nu)"; eu_klok="$eu_tijd"
  eu_vorige_naam="$(find "$eu_map" -maxdepth 1 -type f -name '*.uitvoering' | sort | tail -n 1)"
  eu_vorige="$ENVELOP_GEEN_VORIGE"
  eu_n=0
  if [ -n "$eu_vorige_naam" ]; then
    eu_vorige="$(envelop_sha256 "$eu_vorige_naam")" || return 1
    # De keten staat op volgorde van naam. Een klok die is teruggezet zou dit stuk
    # voor zijn voorganger zetten en de keten breken; de voorganger is de ondergrens.
    eu_vn="$(basename "$eu_vorige_naam")"; eu_vt="${eu_vn%%-*}"; eu_vn="${eu_vn#*-}"; eu_vn="${eu_vn%%-*}"
    if ! envelop_voor "$eu_vt" "$eu_tijd"; then
      if [ "$eu_vt" = "$eu_tijd" ] && [ "$eu_vn" -lt 999 ]; then eu_n="$(expr "$eu_vn" + 1)"
      else
        eu_tijd="$(date -u -d "@$(($(envelop_stempel_seconden "$eu_vt") + 1))" +%Y%m%dT%H%M%SZ)" || return 1
        envelop_waarschuw "het vorige bewijsstuk is van $eu_vt en volgens de klok is het nu $eu_klok: de klok liep eerder voor of loopt nu achter. Zet hem goed, en wissel de ondertekensleutels pas als er daarna een ronde is geweest (HERSTELKIT.md, hoofdstuk 5)"
      fi
    fi
  fi
  ENVELOP_STUK="$eu_map/$eu_tijd-$(printf '%03d' "$eu_n")-$eu_soort.uitvoering"
  {
    printf '%s\n' "$ENVELOP_UITVOERING_KOP"
    printf 'tijd=%s\n' "$eu_tijd"
    [ "$eu_klok" = "$eu_tijd" ] || printf 'klok=%s\n' "$eu_klok"
    printf 'soort=%s\n' "$eu_soort"
    printf 'stempel=%s\n' "$3"
    printf 'uitslag=%s\n' "$4"
    printf 'toelichting=%s\n' "$eu_tekst"
    printf 'openssl=%s\n' "${ENVELOP_OPENSSL:-onbekend}"
    printf 'teken-klassiek=%s:%s\n' "$ENVELOP_ED_ALG" "$8"
    printf 'teken-postquantum=ML-DSA-87:%s\n' "$9"
    printf 'vorige=%s\n' "$eu_vorige"
    if [ -n "${10:-}" ] && [ -r "${10}" ]; then grep -E '^[a-z0-9-]+=[A-Za-z0-9 .,:_+()/@-]*$' "${10}" || true; fi
  } > "$ENVELOP_STUK.nieuw" || return 1
  # Een stuk dat straks niet te controleren is, mag de keten niet in: het zou elke
  # volgende ronde rood maken. Dus keuren zoals de keten hem straks keurt, tegen
  # het register, en strenger: met een ingetrokken sleutel begint er niets nieuws.
  ENVELOP_INGETROKKEN_MAG=0; ENVELOP_REDEN=''
  if ! envelop_teken teken "$ENVELOP_STUK.nieuw" "$6" "$7" ||
     ! envelop_stuk_echt "$ENVELOP_STUK.nieuw" "$ENVELOP_UITVOERING_KOP" tijd; then
    envelop_waarschuw "een nieuw bewijsstuk komt niet door zijn eigen controle en gaat de keten niet in: ${ENVELOP_REDEN:-ondertekenen lukt niet}"
    rm -f "$ENVELOP_STUK.nieuw" "$ENVELOP_STUK.nieuw.sig.ed25519" "$ENVELOP_STUK.nieuw.sig.mldsa87"
    return 1
  fi
  mv "$ENVELOP_STUK.nieuw.sig.ed25519" "$ENVELOP_STUK.sig.ed25519" || return 1
  mv "$ENVELOP_STUK.nieuw.sig.mldsa87" "$ENVELOP_STUK.sig.mldsa87" || return 1
  mv "$ENVELOP_STUK.nieuw" "$ENVELOP_STUK" || return 1
}

# envelop_controleer_keten MAP
#   Loopt de bewijsstukken in volgorde na: vorm, handtekeningen onder sleutels
#   die het register toelaat, en de schakel naar het vorige stuk.
envelop_controleer_keten() {
  ENVELOP_INGETROKKEN_MAG=1; ek_rc=0
  envelop_keten_lus "$1" || ek_rc=1
  ENVELOP_INGETROKKEN_MAG=0
  return "$ek_rc"
}

# envelop_keten_momenten LIJST -> per regel "<moment|-> <bestand>"
#   Wanneer is een stuk getekend? Meestal op zijn tijd=. Heeft de klok een keer
#   voorgelopen, dan ligt die in de toekomst: van het stuk zelf, en van alle stukken
#   erna, want die houden hun voorganger als ondergrens aan. Na een gewone wissel lijkt
#   de oude sleutel dan te laat gebruikt. Een stuk met klok= noemt de echte tijd, en
#   omdat het de SHA-256 van zijn voorganger draagt is die er nog voor getekend. Dat
#   telt alleen binnen een aaneengesloten reeks onder dezelfde sleutels, en niet voor
#   een sleutel die in de keten al is opgevolgd: anders kon wie een oude sleutel vindt
#   er met een teruggezette klok= alsnog stukken achter zetten.
envelop_keten_momenten() {
  awk '
    { bestand[NR] = $0; tijd = ""; klok = ""; k = ""; p = ""
      while ((getline regel < $0) > 0) {
        if (index(regel, "tijd=") == 1) tijd = substr(regel, 6)
        else if (index(regel, "klok=") == 1) klok = substr(regel, 6)
        else if (index(regel, "teken-klassiek=") == 1) k = regel
        else if (index(regel, "teken-postquantum=") == 1) p = regel
      }
      close($0)
      sl[NR] = k p; t[NR] = tijd; m[NR] = klok
      if (NR > 1 && sl[NR] != sl[NR - 1]) klaar[sl[NR - 1]] = 1
      terug[NR] = (sl[NR] in klaar) }
    END {
      for (i = NR; i >= 1; i--) {
        if (terug[i]) m[i] = ""
        else if (m[i] == "" && i < NR && sl[i] == sl[i + 1] && m[i + 1] != "" && (m[i + 1] "") < (t[i] "")) m[i] = m[i + 1]
      }
      for (i = 1; i <= NR; i++) print (m[i] == "" ? "-" : m[i]) " " bestand[i]
    }' "$1"
}

# Elk stuk draagt de SHA-256 van zijn voorganger. Een stuk onder een later
# ingetrokken sleutel blijft daardoor bewijs zolang er een later stuk onder een
# geldige sleutel op volgt: dat legt via de keten alles ervoor vast. Een staart
# van stukken onder een ingetrokken sleutel wordt door niets gedekt en telt niet.
envelop_keten_lus() {
  ek_map="$1/uitvoeringen"; ek_vorige="$ENVELOP_GEEN_VORIGE"; ENVELOP_REDEN=''; ENVELOP_STUKKEN=0; ek_open=0
  [ -d "$ek_map" ] || return 0
  find "$ek_map" -maxdepth 1 -type f -name '*.uitvoering' | sort > "$ENVELOP_WERK/keten.lijst"
  envelop_keten_momenten "$ENVELOP_WERK/keten.lijst" > "$ENVELOP_WERK/keten.momenten" || return 1
  while IFS=' ' read -r ek_moment ek_stuk; do
    ENVELOP_INGETROKKEN=0
    envelop_stuk_echt "$ek_stuk" "$ENVELOP_UITVOERING_KOP" tijd "$ek_moment" || return 1
    if [ "$(envelop_veld "$ek_stuk" vorige)" != "$ek_vorige" ]; then
      ENVELOP_REDEN="de keten van bewijsstukken breekt bij $(basename "$ek_stuk"): er is een stuk verdwenen of vervangen"
      return 1
    fi
    if [ "$ENVELOP_INGETROKKEN" = 1 ]; then ek_open=$((ek_open + 1)); else ek_open=0; fi
    ek_vorige="$(envelop_sha256 "$ek_stuk")" || return 1
    ENVELOP_STUKKEN=$((ENVELOP_STUKKEN + 1))
  done < "$ENVELOP_WERK/keten.momenten"
  ENVELOP_INGETROKKEN=0
  if [ "$ek_open" -gt 0 ]; then
    ENVELOP_REDEN="de laatste $ek_open bewijsstukken zijn getekend met een ingetrokken sleutel en worden door geen later stuk gedekt"
    return 1
  fi
  return 0
}

# envelop_vraag VRAAG: leest een regel van de terminal zonder hem te tonen, in
# ENVELOP_ANTWOORD. De vraag gaat naar de terminal zelf, zoals bij ssh en sudo:
# ook wie de meldingen naar een bestand stuurt, moet hem zien.
envelop_vraag() {
  # Eerst het scherm dicht en dan de vraag: wie meteen typt, typt anders zichtbaar.
  stty -echo 2>/dev/null || true
  { printf '%s' "$1" > /dev/tty; } 2>/dev/null || printf '%s' "$1" >&2
  ENVELOP_ANTWOORD=''
  IFS= read -r ENVELOP_ANTWOORD || true
  stty echo 2>/dev/null || true
  { printf '\n' > /dev/tty; } 2>/dev/null || printf '\n' >&2
}

# De wachtzin van een sleutelhouder: uit een bestand "wachtzin" naast de
# sleutel, of van de terminal. Drukt het PAD af van een bestand met de wachtzin,
# of niets als de sleutels geen wachtzin dragen. Een tikfout kost geen nieuwe
# poging van iedereen: wie typt krijgt drie kansen. Een grens tegen raden is dat
# niet; dat is de wachtzin zelf, met scrypt.
envelop_wachtzin() {
  if ! envelop_is_versleuteld "$1/houder.prive.pem" && ! envelop_is_versleuteld "$1/houder.kem.prive.pem"; then
    echo; return 0
  fi
  if [ -r "$1/wachtzin" ]; then printf '%s\n' "$1/wachtzin"; return 0; fi
  [ -t 0 ] || return 1
  ew_f="$ENVELOP_WERK/wz.$2"
  for ew_poging in 1 2 3; do
    envelop_vraag "Wachtzin van sleutelhouder $2: "
    [ -n "$ENVELOP_ANTWOORD" ] || return 1
    printf '%s\n' "$ENVELOP_ANTWOORD" > "$ew_f"
    ENVELOP_ANTWOORD=''
    if openssl pkey -in "$1/houder.prive.pem" -passin "file:$ew_f" -noout >/dev/null 2>&1; then
      printf '%s\n' "$ew_f"; return 0
    fi
    echo "[$ENVELOP_ROL] deze wachtzin past niet op de sleutel van $2 (poging $ew_poging van 3)" >&2
  done
  return 1
}

# envelop_pakket_maak PAKKETMAP NODIG KLASSIEK_PRIVE KEM_PRIVE KLASSIEK_SOORT_ID KEM_ID HOUDERMAP...
#   M-van-N zonder nieuwe wiskunde: voor ELKE groep van NODIG houders worden de
#   twee privesleutels van de envelop genest verzegeld, laag om laag naar een
#   houder van die groep, met dezelfde hybride envelop als de back-ups zelf.
#   Elke volledige groep kan de lagen pellen; wie een houder mist, heeft niets.
#   Dit is een samenstelling van standaard-versleuteling, geen drempelschema.
#   De regels in "pakket" zijn een wegwijzer en geen afspraak: wat er nodig is
#   om te openen ligt vast in de lagen zelf, niet in dat bestand.
envelop_pakket_maak() {
  pm_uit="$1"; pm_nodig="$2"; pm_k="$3"; pm_q="$4"; pm_kid="$5"; pm_qid="$6"; shift 6
  pm_n=$#
  case "$pm_nodig" in ''|*[!0-9]*) return 1 ;; esac
  [ "$pm_nodig" -ge 1 ] && [ "$pm_nodig" -le "$pm_n" ] && [ "$pm_n" -le 7 ] || return 1
  mkdir -p "$pm_uit" || return 1
  ENVELOP_REDEN=''; pm_ids=' '; pm_namen=' '
  true > "$ENVELOP_WERK/houders.lijst"
  {
    printf '%s\n' "$ENVELOP_PAKKET_KOP"
    printf 'nodig=%s\naantal=%s\n' "$pm_nodig" "$pm_n"
    printf 'envelop-klassiek=%s\nenvelop-postquantum=%s:%s\n' "$pm_kid" "$ENVELOP_KEM" "$pm_qid"
  } > "$pm_uit/pakket.nieuw" || return 1
  pm_i=0
  for pm_h in "$@"; do
    pm_i=$((pm_i + 1))
    pm_naam="$(sed -n 1p "$pm_h/naam" 2>/dev/null | tr -cd 'A-Za-z0-9_.-')"
    [ -n "$pm_naam" ] || return 1
    envelop_cert_soort "$pm_h/houder.cert.pem" >/dev/null || return 1
    pm_hid="$(envelop_id_cert "$pm_h/houder.cert.pem")" || return 1
    [ "$(envelop_soort_publiek "$pm_h/houder.kem.pub")" = "$ENVELOP_KEM Public-Key:" ] || return 1
    pm_hkid="$(envelop_id_publiek "$pm_h/houder.kem.pub")" || return 1
    # Staat een sleutel er twee keer in, dan is er een groep die uit een mens
    # bestaat. Die opent dan in zijn eentje elke back-up.
    case "$pm_ids" in *" $pm_hid "*|*" $pm_hkid "*)
      ENVELOP_REDEN="houder $pm_i ($pm_naam) heeft dezelfde sleutel als een eerdere houder; elke houder komt met een eigen sleutelpaar, anders opent een persoon alles alleen"
      return 1 ;;
    esac
    case "$pm_namen" in *" $pm_naam "*) envelop_waarschuw "twee houders heten $pm_naam; hun sleutels verschillen, maar op de kaart zijn ze niet uit elkaar te houden" ;; esac
    pm_ids="$pm_ids$pm_hid $pm_hkid "; pm_namen="$pm_namen$pm_naam "
    printf 'houder=%s %s %s %s\n' "$pm_i" "$pm_naam" "$pm_hid" "$pm_hkid" >> "$pm_uit/pakket.nieuw"
    printf '%s %s\n' "$pm_i" "$pm_h" >> "$ENVELOP_WERK/houders.lijst"
  done
  awk -v n="$pm_n" -v m="$pm_nodig" '
    function r(s, d, acc,   i) { if (d == m) { print acc; return } for (i = s; i <= n; i++) r(i + 1, d + 1, (acc == "" ? i : acc " " i)) }
    BEGIN { r(1, 0, "") }' > "$ENVELOP_WERK/groepen"
  while IFS= read -r pm_groep; do
    rm -rf "$ENVELOP_WERK/pak"; mkdir "$ENVELOP_WERK/pak" || return 1
    cp "$pm_k" "$ENVELOP_WERK/pak/envelop.prive.pem" && cp "$pm_q" "$ENVELOP_WERK/pak/envelop.kem.prive.pem" || return 1
    pm_inhoud='envelop.prive.pem envelop.kem.prive.pem'
    pm_omgekeerd=''
    for pm_lid in $pm_groep; do pm_omgekeerd="$pm_lid $pm_omgekeerd"; done
    for pm_lid in $pm_omgekeerd; do
      pm_h="$(awk -v n="$pm_lid" '$1 == n { sub(/^[0-9]+ /, ""); print; exit }' "$ENVELOP_WERK/houders.lijst")"
      # shellcheck disable=SC2086 -- pm_inhoud is een vaste lijst van twee namen.
      {
        pm_rc=0
        tar -cf - -C "$ENVELOP_WERK/pak" $pm_inhoud || pm_rc=$?
        printf '%s\n' "$pm_rc" > "$ENVELOP_WERK/bron.rc"
      } | envelop_verzegel_stroom "$ENVELOP_WERK/pak/laag" "$pm_h/houder.cert.pem" "$pm_h/houder.kem.pub" 1 || return 1
      [ "$(cat "$ENVELOP_WERK/bron.rc" 2>/dev/null)" = 0 ] && [ "$(cat "$ENVELOP_WERK/delen" 2>/dev/null)" = 1 ] || return 1
      envelop_wis "$ENVELOP_WERK/pak/envelop.prive.pem" "$ENVELOP_WERK/pak/envelop.kem.prive.pem"
      envelop_publiceer "$ENVELOP_WERK/pak/laag" 1 || return 1
      pm_inhoud='laag.0001 laag.kem'
    done
    pm_deel="deel-$(printf '%s' "$pm_groep" | tr ' ' '-').pq"
    mv "$ENVELOP_WERK/pak/laag.0001" "$pm_uit/$pm_deel.0001" && mv "$ENVELOP_WERK/pak/laag.kem" "$pm_uit/$pm_deel.kem" || return 1
    printf 'deel=%s %s\n' "$pm_deel" "$pm_groep" >> "$pm_uit/pakket.nieuw"
  done < "$ENVELOP_WERK/groepen"
  rm -rf "$ENVELOP_WERK/pak"
  mv "$pm_uit/pakket.nieuw" "$pm_uit/pakket"
}

# envelop_pakket_open PAKKETMAP HOUDERSMAP UITMAP
#   Zoekt een groep waarvan ALLE houders aanwezig zijn, pelt de lagen in de
#   volgorde van het pakket en zet de twee privesleutels van de envelop in
#   UITMAP (tmpfs). ENVELOP_HOUDERS noemt daarna wie hebben meegewerkt.
envelop_pakket_open() {
  po_p="$1/pakket"; po_h="$2"; po_uit="$3"; ENVELOP_REDEN=''; ENVELOP_HOUDERS=''
  if ! envelop_stuk_vorm "$po_p" "$ENVELOP_PAKKET_KOP" 256; then ENVELOP_REDEN="het sleutelpakket ontbreekt of heeft een onbekende vorm"; return 1; fi
  po_nodig="$(envelop_veld "$po_p" nodig)" || po_nodig='meerdere'
  # Weigeren zou elke back-up onder dit pakket dichtgooien; zeggen moet wel.
  if awk '/^houder=/ { if (k[$3]++ || q[$4]++) d = 1 } END { exit d ? 0 : 1 }' "$po_p"; then
    envelop_waarschuw "in dit sleutelpakket staat dezelfde houdersleutel meer dan eens; die persoon opent het dus met minder mensen dan afgesproken. Verzegel het opnieuw (herverpak)"
  fi
  po_aanwezig=' '
  true > "$ENVELOP_WERK/houders.lijst"
  for po_d in "$po_h"/*/; do
    [ -r "${po_d}houder.cert.pem" ] || continue
    po_id="$(envelop_id_cert "${po_d}houder.cert.pem")" || continue
    po_regel="$(grep -E "^houder=[0-9]+ [A-Za-z0-9_.-]+ $po_id " "$po_p" | sed -n 1p)"
    [ -n "$po_regel" ] || continue
    po_nr="${po_regel#houder=}"; po_nr="${po_nr%% *}"
    # Wie dit is zegt het register, en dat is door de wortel ondertekend. De naam
    # in `pakket` en die van een map of medium zijn dat niet.
    po_wie="$(awk -v id="$po_id" '$1 == "sleutel=houder-klassiek" && $3 == id { print $7; exit }' "$ENVELOP_REGISTER")"
    if [ -z "$po_wie" ]; then ENVELOP_REDEN="houder $po_nr van dit sleutelpakket staat niet in het sleutelregister"; return 1; fi
    po_aanwezig="$po_aanwezig$po_nr "
    printf '%s %s %s\n' "$po_nr" "$po_wie" "${po_d%/}" >> "$ENVELOP_WERK/houders.lijst"
  done
  po_keuze=''; po_keuze_leden=''
  while IFS= read -r po_regel; do
    case "$po_regel" in deel=*) ;; *) continue ;; esac
    po_rest="${po_regel#deel=}"; po_naam="${po_rest%% *}"; po_leden="${po_rest#* }"
    po_alle=1
    for po_lid in $po_leden; do
      case "$po_aanwezig" in *" $po_lid "*) ;; *) po_alle=0 ;; esac
    done
    if [ "$po_alle" -eq 1 ]; then po_keuze="$po_naam"; po_keuze_leden="$po_leden"; break; fi
  done < "$po_p"
  if [ -z "$po_keuze" ]; then
    ENVELOP_REDEN="er zijn te weinig sleutelhouders aanwezig: dit herstel vraagt er $po_nodig samen"
    return 1
  fi
  case "$po_keuze" in *[!A-Za-z0-9.-]*) ENVELOP_REDEN="het sleutelpakket noemt een ongeldige bestandsnaam"; return 1 ;; esac
  po_laag="$1/$po_keuze"
  for po_lid in $po_keuze_leden; do
    po_d="$(awk -v n="$po_lid" '$1 == n { sub(/^[0-9]+ [^ ]+ /, ""); print; exit }' "$ENVELOP_WERK/houders.lijst")"
    po_wie="$(awk -v n="$po_lid" '$1 == n { print $2; exit }' "$ENVELOP_WERK/houders.lijst")"
    po_wz="$(envelop_wachtzin "$po_d" "$po_wie")" || { ENVELOP_REDEN="er is geen wachtzin gegeven die past op de sleutel van $po_wie"; return 1; }
    if ! envelop_open_delen "$po_laag" 1 "$po_d/houder.prive.pem" "$po_d/houder.kem.prive.pem" "$ENVELOP_WERK/laag.tar" "$po_wz"; then
      ENVELOP_REDEN="de sleutel van $po_wie opent zijn laag niet (verkeerde wachtzin in het bestand 'wachtzin', of een beschadigd sleutelpakket)"
      return 1
    fi
    rm -rf "$ENVELOP_WERK/laag"; mkdir "$ENVELOP_WERK/laag" || return 1
    if tar -tf "$ENVELOP_WERK/laag.tar" | grep -Evqx '(laag\.0001|laag\.kem|envelop\.prive\.pem|envelop\.kem\.prive\.pem)' ||
       tar -tvf "$ENVELOP_WERK/laag.tar" | grep -Evq '^-'; then
      ENVELOP_REDEN="het sleutelpakket bevat een onverwacht bestand"; return 1
    fi
    tar -xf "$ENVELOP_WERK/laag.tar" -C "$ENVELOP_WERK/laag" || return 1
    envelop_wis "$ENVELOP_WERK/laag.tar"
    po_laag="$ENVELOP_WERK/laag/laag"
    ENVELOP_HOUDERS="${ENVELOP_HOUDERS:+$ENVELOP_HOUDERS,}$po_wie"
  done
  if [ ! -f "$ENVELOP_WERK/laag/envelop.prive.pem" ] || [ ! -f "$ENVELOP_WERK/laag/envelop.kem.prive.pem" ]; then
    ENVELOP_REDEN="na het pellen van alle lagen ontbreken de sleutels van de envelop"
    return 1
  fi
  mkdir -p "$po_uit" || return 1
  mv "$ENVELOP_WERK/laag/envelop.prive.pem" "$po_uit/envelop.prive.pem" || return 1
  mv "$ENVELOP_WERK/laag/envelop.kem.prive.pem" "$po_uit/envelop.kem.prive.pem" || return 1
  rm -rf "$ENVELOP_WERK/laag"
}

# De zelftest draait bij de start van de sidecar en bij de bouw van het image,
# met wegwerpsleutels: verzegelt een stroom in delen, opent hem weer, tekent en
# controleert. Een OpenSSL die een van die stappen niet kan, komt dus niet aan
# een echte back-up toe. Ook het omgekeerde hoort erbij: een gewijzigd deel en
# een gewijzigd stuk MOETEN worden afgekeurd.
envelop_zelftest() {
  ez="$ENVELOP_WERK/zelftest"
  rm -rf "$ez"; mkdir -p "$ez" || envelop_stop 70 "zelftest: geen werkmap"
  openssl req -x509 -newkey "rsa:$ENVELOP_KLASSIEK_MIN_BITS" -sha256 -nodes -days 1 -subj /CN=zelftest \
    -keyout "$ez/rsa.pem" -out "$ez/rsa.crt" >/dev/null 2>&1 &&
    openssl genpkey -algorithm "$ENVELOP_KEM" -out "$ez/kem.pem" 2>/dev/null &&
    openssl pkey -in "$ez/kem.pem" -pubout -out "$ez/kem.pub" 2>/dev/null &&
    openssl genpkey -algorithm "$ENVELOP_ED_ALG" -out "$ez/ed.pem" 2>/dev/null &&
    openssl pkey -in "$ez/ed.pem" -pubout -out "$ez/ed.pub" 2>/dev/null &&
    openssl genpkey -algorithm ML-DSA-87 -out "$ez/dsa.pem" 2>/dev/null &&
    openssl pkey -in "$ez/dsa.pem" -pubout -out "$ez/dsa.pub" 2>/dev/null ||
    envelop_stop 70 "zelftest: de wegwerpsleutels zijn niet te maken"
  head -c 2500000 /dev/urandom > "$ez/in"
  ENVELOP_TOETS_EERSTE=''
  envelop_verzegel_stroom "$ez/uit" "$ez/rsa.crt" "$ez/kem.pub" 1 < "$ez/in" ||
    envelop_stop 70 "zelftest: verzegelen mislukt"
  [ "$(cat "$ENVELOP_WERK/delen")" = 3 ] || envelop_stop 70 "zelftest: de stroom is niet in drie delen gegaan"
  envelop_publiceer "$ez/uit" 3 || envelop_stop 70 "zelftest: publiceren mislukt"
  envelop_open_delen "$ez/uit" 3 "$ez/rsa.pem" "$ez/kem.pem" "$ez/terug" ||
    envelop_stop 70 "zelftest: openen mislukt"
  cmp -s "$ez/in" "$ez/terug" || envelop_stop 70 "zelftest: wat terugkomt is niet wat erin ging"
  # Wat er WERKELIJK gebruikt is, afgelezen van het resultaat en niet van de
  # opdrachtregel: laag 1 is geauthenticeerde versleuteling (AES-256-GCM) met
  # RSA-OAEP als sleuteltransport.
  openssl pkeyutl -decap -inkey "$ez/kem.pem" -in "$ez/uit.kem" -secret "$ENVELOP_WERK/geheim.bin" 2>/dev/null &&
    envelop_geheim_hex || envelop_stop 70 "zelftest: het ingekapselde geheim is niet terug te halen"
  openssl enc -d -aes-256-ctr -pbkdf2 -iter "$ENVELOP_ITER" -md sha256 -pass "file:$ENVELOP_WERK/geheim.hex" -in "$ez/uit.0001" 2>/dev/null |
    openssl cms -cmsout -inform DER -print -noout > "$ez/laag1" 2>/dev/null || true
  envelop_wis "$ENVELOP_WERK/geheim.hex"
  grep -q 'id-smime-ct-authEnvelopedData' "$ez/laag1" && grep -q 'aes-256-gcm' "$ez/laag1" && grep -q 'rsaesOaep' "$ez/laag1" ||
    envelop_stop 70 "zelftest: laag 1 is niet AES-256-GCM met RSA-OAEP"
  # Hybride betekent BEIDE. Met een verkeerde klassieke of een verkeerde
  # post-quantumsleutel gaat er niets open, ook als de andere helft klopt.
  openssl genpkey -algorithm RSA -pkeyopt "rsa_keygen_bits:$ENVELOP_KLASSIEK_MIN_BITS" -out "$ez/rsa2.pem" 2>/dev/null &&
    openssl genpkey -algorithm "$ENVELOP_KEM" -out "$ez/kem2.pem" 2>/dev/null &&
    openssl genpkey -algorithm "$ENVELOP_ED_ALG" -out "$ez/ed2.pem" 2>/dev/null &&
    openssl genpkey -algorithm ML-DSA-87 -out "$ez/dsa2.pem" 2>/dev/null ||
    envelop_stop 70 "zelftest: de tweede set wegwerpsleutels is niet te maken"
  if envelop_open_delen "$ez/uit" 3 "$ez/rsa2.pem" "$ez/kem.pem" "$ez/terug-k" 2>/dev/null; then
    envelop_stop 70 "zelftest: de envelop gaat open zonder de juiste klassieke sleutel"
  fi
  if envelop_open_delen "$ez/uit" 3 "$ez/rsa.pem" "$ez/kem2.pem" "$ez/terug-p" 2>/dev/null; then
    envelop_stop 70 "zelftest: de envelop gaat open zonder de juiste post-quantumsleutel"
  fi
  [ ! -s "$ez/terug-k" ] && [ ! -s "$ez/terug-p" ] || envelop_stop 70 "zelftest: een mislukte opening laat klaartekst achter"
  # Zestien bytes en niet een: een vaste letter over een willekeurige byte is in
  # 1 op de 256 gevallen geen wijziging, en dan weigert een goede server zichzelf.
  head -c 16 /dev/zero | dd of="$ez/uit.0002" bs=1 seek=4096 conv=notrunc 2>/dev/null
  if envelop_open_delen "$ez/uit" 3 "$ez/rsa.pem" "$ez/kem.pem" "$ez/terug2"; then
    envelop_stop 70 "zelftest: een gewijzigd deel wordt geopend"
  fi
  printf '%s\nzelftest=1\n' "$ENVELOP_MANIFEST_KOP" > "$ez/stuk"
  envelop_teken teken "$ez/stuk" "$ez/ed.pem" "$ez/dsa.pem" || envelop_stop 70 "zelftest: ondertekenen mislukt"
  envelop_getekend teken "$ez/stuk" "$ez/ed.pub" "$ez/dsa.pub" || envelop_stop 70 "zelftest: een juiste handtekening wordt afgekeurd"
  printf 'zelftest=2\n' >> "$ez/stuk"
  if envelop_getekend teken "$ez/stuk" "$ez/ed.pub" "$ez/dsa.pub"; then
    envelop_stop 70 "zelftest: een gewijzigd stuk wordt goedgekeurd"
  fi
  # Ook hier BEIDE: een juiste handtekening van het ene stelsel redt een
  # verkeerde van het andere niet.
  envelop_teken teken "$ez/stuk" "$ez/ed2.pem" "$ez/dsa.pem" || envelop_stop 70 "zelftest: ondertekenen mislukt"
  if envelop_getekend teken "$ez/stuk" "$ez/ed.pub" "$ez/dsa.pub"; then
    envelop_stop 70 "zelftest: een stuk met alleen een juiste post-quantumhandtekening wordt goedgekeurd"
  fi
  envelop_teken teken "$ez/stuk" "$ez/ed.pem" "$ez/dsa2.pem" || envelop_stop 70 "zelftest: ondertekenen mislukt"
  if envelop_getekend teken "$ez/stuk" "$ez/ed.pub" "$ez/dsa.pub"; then
    envelop_stop 70 "zelftest: een stuk met alleen een juiste klassieke handtekening wordt goedgekeurd"
  fi
  # Een bewijsstuk met willekeurige tekst moet zijn eigen controle halen, en een
  # stuk dat een andere sleutel noemt dan waarmee het is getekend niet.
  ez_k="$(envelop_id_prive "$ez/ed.pem")"; ez_p="$(envelop_id_prive "$ez/dsa.pem")"
  mkdir "$ez/sleutels"; cp "$ez/ed.pub" "$ez/sleutels/$ez_k.pub"; cp "$ez/dsa.pub" "$ez/sleutels/$ez_p.pub"
  printf 'sleutel=teken-%s actief 20260101T000000Z - zelftest\n' "klassiek $ENVELOP_ED_ALG $ez_k" "postquantum ML-DSA-87 $ez_p" > "$ez/register"
  ez_register="$ENVELOP_REGISTER"; ez_map="$ENVELOP_SLEUTELMAP"
  ENVELOP_REGISTER="$ez/register"; ENVELOP_SLEUTELMAP="$ez"
  envelop_uitvoering "$ez" zelftest 20260101T000000Z mislukt 'tekst; met "vreemde" tekens <é> $(en) een\pad' \
    "$ez/ed.pem" "$ez/dsa.pem" "$ez_k" "$ez_p" || envelop_stop 70 "zelftest: een bewijsstuk met vrije tekst is niet te maken"
  if envelop_uitvoering "$ez" zelftest 20260101T000000Z mislukt - "$ez/ed2.pem" "$ez/dsa2.pem" "$ez_k" "$ez_p" 2>/dev/null; then
    envelop_stop 70 "zelftest: een bewijsstuk met de verkeerde sleutels gaat de keten in"
  fi
  ENVELOP_REGISTER="$ez_register"; ENVELOP_SLEUTELMAP="$ez_map"
  find "$ez" -type f | while IFS= read -r ez_f; do envelop_wis "$ez_f"; done
  rm -rf -- "$ez"
}
