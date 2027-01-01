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
#
# WAT HET HERSTEL VERVANGT WORDT NIET GEWIST. Een gekeurde set kan nog steeds de
# verkeerde zijn, en dan is de stand van net ervoor het enige dat er is. De oude
# database blijft staan als <naam>_voor_herstel_<tijd> en elk vervangen bestand als
# voor-herstel-<tijd>.<naam>. Dat kost ruimte en het zijn persoonsgegevens; de
# laatste regels noemen daarom de grootte en de opdracht die ze opruimt.
#
# HET GROOTBOEK van de motor (RTG_BACKUP_MOTOR_DIR) wordt nooit gewist en nooit
# stil vervangen. RTG_RESTORE_GELD zegt wat er mag:
#   auto      staat er nog geen grootboek, dan komt dat van de set er. Staat er
#             hetzelfde grootboek (zelfde genesis), dan blijft dat staan: het is
#             nieuwer dan de set. Staat er een ANDER, dan stopt het herstel.
#   vervang   dat van de set komt ervoor in de plaats; het oude blijft ernaast staan.
#   behoud    het grootboek blijft hoe dan ook zoals het is.
#
# DE SLEUTELS van de app zitten niet in de set. Het manifest zegt welke erbij
# horen; ontbreekt er een, dan komt hij uit de sleutelset
# (RTG_RESTORE_SLEUTELSET_DIR) of stopt het herstel: gegevens terugzetten die
# daarna niemand kan lezen is geen herstel. Met RTG_RESTORE_SLEUTELS=behoud gaat
# het toch door met de sleutels die er liggen. De sleutels uit env.productie
# (RTG_RESTORE_ENV_FILE) worden met de laatste sleutelset vergeleken; dat geeft een
# waarschuwing en geen weigering, want dat bestand is na het herstel nog te
# verbeteren zonder dat er iets verloren gaat.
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
: "${RTG_BACKUP_MOTOR_DIR:=}"
: "${RTG_RESTORE_GELD:=auto}"
: "${RTG_RESTORE_SLEUTELS:=controleer}"
: "${RTG_RESTORE_SLEUTELSET_DIR:=}"
: "${RTG_RESTORE_ENV_FILE:=}"
: "${RTG_RESTORE_COMPOSE:=}"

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
case "$RTG_RESTORE_GELD" in auto|vervang|behoud) ;; *) echo "[herstel] RTG_RESTORE_GELD moet auto, vervang of behoud zijn" >&2; exit 78 ;; esac
case "$RTG_RESTORE_SLEUTELS" in controleer|behoud) ;; *) echo "[herstel] RTG_RESTORE_SLEUTELS moet controleer of behoud zijn" >&2; exit 78 ;; esac
case "$RTG_BACKUP_REGISTER_MIN" in ''|*[!0-9]*) echo "[herstel] RTG_BACKUP_REGISTER_MIN moet een geheel getal zijn" >&2; exit 78 ;; esac
[ -r "$PGPASSWORD_FILE" ] || { echo "[herstel] databasegeheim ontbreekt" >&2; exit 78; }
begin="$(date -u +%s)"
# "database bestaat niet, overgeslagen" is hier geen nieuws, en het leest als een fout.
PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
export PGOPTIONS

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
sleutels_nieuw=/app-data/.rtg-herstel-sleutels
geld_nieuw="$RTG_BACKUP_MOTOR_DIR/.rtg-herstel-state.json"
nu="$(envelop_nu)"
wissel=0
opzij=''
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
      if [ -d "$sleutels_nieuw" ]; then rm -rf -- "$sleutels_nieuw" || true; fi
      if [ -n "$RTG_BACKUP_MOTOR_DIR" ] && [ -f "$geld_nieuw" ]; then rm -f -- "$geld_nieuw" || true; fi
    fi
  fi
  # De ontsleutelde dump en het uitgepakte archief zijn klaartekst.
  case "$stage" in */rtg-herstel-????????T??????Z) rm -rf -- "$stage" ;; esac
  envelop_ruim_op
  exit "$ro_rc"
}
trap ruim_op EXIT
trap 'exit 143' HUP INT TERM

# open_envelop UITMAP WAT: de twee privesleutels bij de ontvangers van het laatst
# gekeurde manifest, van de sleutelhouders samen of uit de opgegeven bestanden.
klassiek_dicht() { echo "[herstel] ${1#/backups/} gaat niet open met deze offline privesleutel: het is de verkeerde sleutel, of het bestand is geen echte back-up" >&2; exit 65; }
# Zet klassiek_prive, pq_prive en wz. Liggen die er al van de vorige keer, dan
# hoeven de houders niet nog eens te typen.
klassiek_prive=''; pq_prive=''; wz=''
open_envelop() {
  if [ -s "$klassiek_prive" ] && [ -s "$pq_prive" ] &&
     [ "$(envelop_id_prive "$klassiek_prive" "$wz" 2>/dev/null || true)" = "$ENVELOP_ONTVANGER_KLASSIEK" ] &&
     [ "$(envelop_id_prive "$pq_prive" "$wz" 2>/dev/null || true)" = "$ENVELOP_ONTVANGER_PQ" ]; then return 0; fi
  if [ -n "$klassiek_prive" ] && [ -n "$RTG_RESTORE_HOLDERS_DIR" ]; then
    envelop_meld "$2 is met andere sleutels verzegeld; de houders zijn daarvoor nog een keer nodig"
    envelop_wis "$klassiek_prive" "$pq_prive"
  fi
  if [ -n "$RTG_RESTORE_HOLDERS_DIR" ]; then
    [ -d "$RTG_RESTORE_HOLDERS_DIR" ] || envelop_stop 78 "RTG_RESTORE_HOLDERS_DIR is geen map"
    pakket="$ENVELOP_SLEUTELMAP/pakketten/$ENVELOP_ONTVANGER_PQ"
    [ -r "$pakket/pakket" ] || envelop_stop 66 "er is geen sleutelpakket voor de envelopsleutel van $2"
    envelop_pakket_open "$pakket" "$RTG_RESTORE_HOLDERS_DIR" "$1" || envelop_stop 78 "$ENVELOP_REDEN"
    klassiek_prive="$1/envelop.prive.pem"
    pq_prive="$1/envelop.kem.prive.pem"
    houders="$ENVELOP_HOUDERS"
    wz=''
    envelop_meld "het sleutelpakket van $2 is geopend door: $houders"
  else
    klassiek_prive="$RTG_BACKUP_PRIVATE_KEY_FILE"
    pq_prive="$RTG_BACKUP_KEM_PRIVATE_KEY_FILE"
    wz="$RTG_BACKUP_PRIVATE_KEY_PASS_FILE"
    [ -s "$klassiek_prive" ] && [ -n "$pq_prive" ] && [ -s "$pq_prive" ] ||
      envelop_stop 78 "een hybride set vraagt de sleutelhouders (RTG_RESTORE_HOLDERS_DIR) of BEIDE privesleutels (RTG_BACKUP_PRIVATE_KEY_FILE en RTG_BACKUP_KEM_PRIVATE_KEY_FILE); met alleen de klassieke sleutel gaat hij niet open"
  fi
  [ "$(envelop_id_prive "$klassiek_prive" "$wz")" = "$ENVELOP_ONTVANGER_KLASSIEK" ] ||
    envelop_stop 78 "de klassieke privesleutel hoort niet bij $2 (of de wachtzin klopt niet)"
  [ "$(envelop_id_prive "$pq_prive" "$wz")" = "$ENVELOP_ONTVANGER_PQ" ] ||
    envelop_stop 78 "de post-quantum privesleutel hoort niet bij $2 (of de wachtzin klopt niet)"
}

# Wat er met het grootboek gebeurt, beslist VOOR er iets is aangeraakt.
# Zet geld_doe: plaats, vervang of laat.
beslis_geld() {
  geld_doe=laat
  if [ "$ENVELOP_GELD_DELEN" -eq 0 ]; then
    geld_verslag=niet-in-set
    envelop_waarschuw "set $RTG_RESTORE_STAMP bevat geen geldstand; het grootboek van de motor blijft zoals het is"
    return 0
  fi
  [ "$(envelop_geld_veld "$geld" formaat)" = "$ENVELOP_GELD_FORMAAT" ] &&
    [ "$(envelop_geld_veld "$geld" genesisId)" = "$ENVELOP_GELD_GENESIS" ] ||
    envelop_stop 65 "de geldstand in set $RTG_RESTORE_STAMP is niet het grootboek dat het manifest noemt"
  geld_verslag=gecontroleerd
  [ "$RTG_RESTORE_MODE" = herstel ] || return 0
  if [ "$RTG_RESTORE_GELD" = behoud ]; then geld_verslag=behouden; return 0; fi
  [ -n "$RTG_BACKUP_MOTOR_DIR" ] && [ -d "$RTG_BACKUP_MOTOR_DIR" ] ||
    envelop_stop 78 "deze set bevat de geldstand van de motor, maar RTG_BACKUP_MOTOR_DIR wijst geen map aan om hem terug te zetten; wijs hem aan of kies RTG_RESTORE_GELD=behoud"
  if [ ! -e "$RTG_BACKUP_MOTOR_DIR/state.json" ]; then geld_doe=plaats
  elif [ "$RTG_RESTORE_GELD" = vervang ]; then geld_doe=vervang
  elif [ "$(envelop_geld_veld "$RTG_BACKUP_MOTOR_DIR/state.json" genesisId)" = "$ENVELOP_GELD_GENESIS" ]; then
    geld_verslag=behouden
    envelop_meld "het grootboek van de motor is hetzelfde ($ENVELOP_GELD_GENESIS) en blijft staan; het is nieuwer dan de set"
  else
    envelop_stop 78 "op het motorvolume staat een ANDER grootboek dan $ENVELOP_GELD_GENESIS uit de set; er is niets aangeraakt. RTG_RESTORE_GELD=vervang zet dat van de set terug (het huidige blijft ernaast staan), RTG_RESTORE_GELD=behoud laat het huidige staan"
  fi
}

# Liggen de sleutels er waarmee deze gegevens te lezen zijn? Wat ontbreekt of
# afwijkt komt uit de sleutelset, of het herstel stopt hier.
beslis_sleutels() {
  sleutel_namen=''; sleutel_verslag=gelijk
  if [ ! -s "$ENVELOP_WERK/sleutels.nodig" ]; then sleutel_verslag=niet-in-manifest; return 0; fi
  if [ -d /app-data ]; then envelop_sleutelbestanden /app-data > "$ENVELOP_WERK/sleutels.nu" || envelop_stop 78 "$ENVELOP_REDEN"
  else true > "$ENVELOP_WERK/sleutels.nu"; fi
  envelop_regels_missen "$ENVELOP_WERK/sleutels.nodig" "$ENVELOP_WERK/sleutels.nu" > "$ENVELOP_WERK/sleutels.missen"
  [ -s "$ENVELOP_WERK/sleutels.missen" ] || return 0
  sleutel_namen="$(sed -n 's/^sleutelbestand=\([^ ]*\) .*/\1/p' "$ENVELOP_WERK/sleutels.missen" | sort -u | tr '\n' ' ')"
  sleutel_namen="${sleutel_namen% }"
  if [ -n "$RTG_RESTORE_SLEUTELSET_DIR" ]; then
    envelop_controleer_sleutelset "$RTG_RESTORE_SLEUTELSET_DIR" || envelop_stop 65 "de sleutelset is afgekeurd: $ENVELOP_REDEN"
    open_envelop "$ENVELOP_WERK/sleutels" "de sleutelset"
    envelop_sleutelset_uitpakken "$RTG_RESTORE_SLEUTELSET_DIR" "$klassiek_prive" "$pq_prive" "$wz" "$ENVELOP_WERK/sleutelset" ||
      envelop_stop 65 "$ENVELOP_REDEN"
    envelop_sleutelbestanden "$ENVELOP_WERK/sleutelset/app" > "$ENVELOP_WERK/sleutels.set" || envelop_stop 65 "$ENVELOP_REDEN"
    [ -z "$(envelop_regels_missen "$ENVELOP_WERK/sleutels.missen" "$ENVELOP_WERK/sleutels.set")" ] ||
      envelop_stop 78 "ook in de sleutelset zitten niet de sleutels waarmee set $RTG_RESTORE_STAMP is gemaakt ($sleutel_namen); gebruik een sleutelset uit dezelfde tijd"
    sleutel_verslag=geplaatst
    [ "$RTG_RESTORE_MODE" = herstel ] || { sleutel_verslag=in-sleutelset; sleutel_namen=''; }
    return 0
  fi
  sleutel_verslag=afwijkend
  if [ "$RTG_RESTORE_MODE" = proef ] || [ "$RTG_RESTORE_SLEUTELS" = behoud ]; then
    envelop_waarschuw "deze sleutelbestanden ontbreken in de datamap of zijn andere dan bij de set: $sleutel_namen. Wat ermee is versleuteld, is na dit herstel niet te lezen."
    sleutel_namen=''
    return 0
  fi
  envelop_stop 78 "deze sleutelbestanden ontbreken in de datamap of zijn andere dan bij de set: $sleutel_namen. Zonder die sleutels is de teruggezette inhoud niet te lezen; er is niets aangeraakt. Geef de sleutelset op (RTG_RESTORE_SLEUTELSET_DIR), of kies uitdrukkelijk RTG_RESTORE_SLEUTELS=behoud"
}

# Een sleutelset (zijn manifest) of het bewijsstuk ervan tegen de set houden die wordt
# teruggezet: de laatste van ervoor telt, en anders de eerste van erna.
weeg_sleutelset() {
  ws_s="$(envelop_veld "$1" stempel)" || return 0
  envelop_is_stempel "$ws_s" || return 0
  if envelop_voor "$RTG_RESTORE_STAMP" "$ws_s"; then
    if [ -z "$bo_na" ] || envelop_voor "$ws_s" "$bo_na"; then bo_na="$ws_s"; bo_na_stuk="$1"; fi
  elif [ -z "$bo_voor" ] || envelop_voor "$bo_voor" "$ws_s"; then bo_voor="$ws_s"; bo_voor_stuk="$1"; fi
}

# Heeft env.productie de sleutels van toen deze set is gemaakt? Het manifest van de set
# weet dat niet: de sidecar kent die sleutels met opzet niet. Wel vast ligt het in
# een sleutelset en in het ondertekende bewijsstuk daarvan. Een sleutelset van NA de
# set bewijst niets over een sleutel die ertussen is gewisseld, en is dus nooit
# 'gelijk'. Zet omgeving_verslag.
beslis_omgeving() {
  omgeving_verslag=niet-vergeleken; bo_voor=''; bo_na=''
  if [ -z "$RTG_RESTORE_ENV_FILE" ] || [ ! -r "$RTG_RESTORE_ENV_FILE" ]; then bo_zin='env.productie is hier niet te lezen'
  else
    # Een opgegeven sleutelset kan een ander register hebben geladen.
    envelop_register_laad "/backups/sleutels/$RTG_RESTORE_STAMP.sleutels.tar" || true
    for bo_f in /backups/uitvoeringen/*-sleutelset.uitvoering; do
      if [ -r "$bo_f" ] && envelop_eigen_kopie "$bo_f"; then
        bo_f="$ENVELOP_KOPIE/$(basename "$bo_f")"
        if envelop_stuk_echt "$bo_f" "$ENVELOP_UITVOERING_KOP" stempel && [ "$(envelop_veld "$bo_f" uitslag)" = geslaagd ]; then weeg_sleutelset "$bo_f"; fi
      fi
    done
    if [ -n "$RTG_RESTORE_SLEUTELSET_DIR" ] && envelop_controleer_sleutelset "$RTG_RESTORE_SLEUTELSET_DIR"; then weeg_sleutelset "$ENVELOP_SLEUTELSET_MANIFEST"; fi
    bo_zin='er is geen echte sleutelset of bewijsstuk daarvan gevonden'
    if [ -n "$bo_voor$bo_na" ]; then
      if [ -n "$bo_voor" ]; then bo_stempel="$bo_voor"; bo_van="$bo_voor_stuk"; else bo_stempel="$bo_na"; bo_van="$bo_na_stuk"; fi
      bo_zin="de sleutelset van $bo_stempel legt de sleutels uit env.productie niet of niet allemaal vast"
      grep '^omgevingssleutel=' "$bo_van" > "$ENVELOP_WERK/omgeving.nodig" || true
      if [ -s "$ENVELOP_WERK/omgeving.nodig" ] && ! grep -q 'te-kort$' "$ENVELOP_WERK/omgeving.nodig"; then
        if ! envelop_omgevingssleutels "$RTG_RESTORE_ENV_FILE" > "$ENVELOP_WERK/omgeving.nu"; then bo_zin='de controlegetallen van env.productie zijn niet te berekenen'
        elif [ -n "$(envelop_regels_missen "$ENVELOP_WERK/omgeving.nodig" "$ENVELOP_WERK/omgeving.nu")" ]; then omgeving_verslag=afwijkend
        elif [ -n "$bo_voor" ]; then omgeving_verslag=gelijk
        else bo_zin="er is alleen een sleutelset van NA deze back-up ($bo_stempel). Die sleutels staan er allemaal in, maar een sleutel die ervoor is gewisseld ziet deze vergelijking niet"; fi
      fi
    fi
  fi
  case "$omgeving_verslag" in
    gelijk) envelop_meld "env.productie bevat alle sleutels die in de sleutelset van $bo_stempel zitten, de laatste van voor deze back-up. Een sleutel die tussen die twee is gewisseld, ziet deze vergelijking niet." ;;
    afwijkend)
      bo_mist="$(envelop_regels_missen "$ENVELOP_WERK/omgeving.nodig" "$ENVELOP_WERK/omgeving.nu" | sed 's/^omgevingssleutel=\([A-Z_]*\) .*/\1/' | sort -u)"
      bo_erna=''; if [ -z "$bo_voor" ]; then bo_erna=' Die sleutelset is van NA deze back-up: de sleutel kan ook van later zijn, en een die ervoor is gewisseld ziet deze vergelijking niet.'; fi
      bo_namen="$(printf '%s\n' "$bo_mist" | grep -Ex 'RTG_ENC|RTG_VAULT' | tr '\n' ' ')" || true
      if [ -n "$bo_namen" ]; then
        envelop_waarschuw "LET OP: env.productie mist een sleutel die wel in de sleutelset van $bo_stempel zit: ${bo_namen}(de waarde van _KEY of een uit _RING). Wat daarmee is versleuteld gaat na dit herstel niet open. Haal de oude waarde uit die sleutelset en zet hem in de ring (deploy/HERSTELKIT.md).$bo_erna"
      fi
      # Voor deze sleutel bestaat geen ring (scripts/sessiesleutel.js).
      if printf '%s\n' "$bo_mist" | grep -qx RTG_SECRET; then
        envelop_waarschuw "LET OP: RTG_SECRET_KEY in env.productie is een andere dan in de sleutelset van $bo_stempel. Voor deze sleutel is er geen ring. Zet de oude waarde terug in RTG_SECRET_KEY, of houd de nieuwe (altijd als de oude gelekt kan zijn) en draai na het herstel, met de app stil, 'npm run sessiesleutel -- --afronden' met de oude waarde in RTG_SECRET_KEY_OUD (DATALEK.md).$bo_erna"
      fi
      for bo_veld in RTG_FOUNDATION RTG_LIFESTYLE RTG_CARE_INTAKE; do
        if printf '%s\n' "$bo_mist" | grep -qx "$bo_veld"; then
          envelop_waarschuw "LET OP: ${bo_veld}_KEY ontbreekt of verschilt van de sleutelset van $bo_stempel. Voor deze veldsleutel bestaat geen ring. Open de applicatie niet voordat herstel met de oorspronkelijke sleutel of een afzonderlijk beproefde gegevensmigratie is gecontroleerd (deploy/HERSTELKIT.md).$bo_erna"
        fi
      done ;;
    *) envelop_waarschuw "de sleutels in env.productie zijn NIET vergeleken: $bo_zin. Of ze bij deze set horen, blijkt pas als de app start en een echte naam toont." ;;
  esac
}

houders='-'
omgeving_verslag='-'
rijen_toen=''
geld_doe=laat; geld_verslag='-'; sleutel_namen=''; sleutel_verslag='-'
geld="/backups/geld/$RTG_RESTORE_STAMP.json"
# Eerst ALLES valideren en uitpakken; pas daarna raakt dit script de database
# en de datamap aan. De sha256-regels zijn relatief aan /backups, zodat dezelfde
# set ook in de write-once off-site map zelfstandig te verifiëren is.
if [ "$soort" = hybride ]; then
  envelop_openssl_poort soepel
  envelop_werkmap soepel
  [ -n "$RTG_BACKUP_ROOT_IDS" ] ||
    envelop_stop 78 "RTG_BACKUP_ROOT_IDS ontbreekt: neem de twee wortel-ID's over van de vertrouwenskaart. Zonder die kaart is niet vast te stellen dat deze set en deze sleutels echt zijn."
  # De set draagt zijn eigen momentopname van de sleutelmap mee. Die telt pas
  # nadat hij is getoetst aan de wortel-ID's.
  envelop_register_laad "/backups/sleutels/$RTG_RESTORE_STAMP.sleutels.tar" ||
    envelop_stop 65 "het sleutelregister van set $RTG_RESTORE_STAMP is niet te vertrouwen: $ENVELOP_REDEN"
  envelop_controleer_set /backups "$RTG_RESTORE_STAMP" volledig ||
    envelop_stop 65 "set $RTG_RESTORE_STAMP is afgekeurd: $ENVELOP_REDEN"
  envelop_meld "set $RTG_RESTORE_STAMP is echt en ongeschonden (register $ENVELOP_REGISTER_NR, handtekeningen $ENVELOP_ED_ALG + ML-DSA-87, elke byte gecontroleerd)"

  sed -n '/^sleutelbestand=/p' "$ENVELOP_MANIFEST" > "$ENVELOP_WERK/sleutels.nodig"
  rijen_toen="$(envelop_veld "$ENVELOP_MANIFEST" rijen)" || rijen_toen=''
  open_envelop "$ENVELOP_WERK/sleutels" "set $RTG_RESTORE_STAMP"

  # De ontsleutelde bestanden zijn zo groot als de set zelf, het app-archief staat
  # er ook nog uitgepakt naast, en van het deel dat opengaat liggen er even twee
  # kopieen. Past dat niet in de werkmap, dan stopt het hier, voor er iets is
  # aangeraakt.
  mkdir -p "$stage" || envelop_stop 73 "de werkmap ${RTG_RESTORE_WORK_DIR:-/tmp} is voor uid $(id -u) niet te beschrijven"
  nodig_kb="$(find /backups/postgres /backups/app /backups/geld -maxdepth 1 -type f -name "$RTG_RESTORE_STAMP.*.pq.*" -exec du -k {} + 2>/dev/null |
    awk '{ n += $1; if ($2 ~ /^\/backups\/app\//) n += $1; if ($1 > g) g = $1 } END { print int(n + 2 * g) }')"
  vrij_kb="$(df -k "$stage" | awk 'NR == 2 { print int($4) }')"
  case "$nodig_kb:$vrij_kb" in *[!0-9:]*|:*|*:) nodig_kb=0; vrij_kb=1 ;; esac
  [ "$vrij_kb" -gt $((nodig_kb + nodig_kb / 4 + 65536)) ] ||
    envelop_stop 73 "de werkmap $stage heeft $((vrij_kb / 1024)) MiB vrij en deze set vraagt ongeveer $(((nodig_kb + nodig_kb / 4 + 65536) / 1024)) MiB; er is niets aangeraakt. Wijs een map met genoeg ruimte aan die van uid $(id -u) is: met RTG_RESTORE_WORK_HOST_DIR voor npm run live:restore, met RTG_RESTORE_WORK_DIR zonder Docker (de klaartekst staat daar dan tijdelijk)"
  if ! envelop_is_tmpfs "${RTG_RESTORE_WORK_DIR:-/tmp}"; then
    envelop_meld "de ontsleutelde set staat tijdens dit herstel in ${RTG_RESTORE_WORK_DIR:-/tmp} op schijf en niet in werkgeheugen; na afloop is hij daar weg"
  fi

  ontsleuteld_dump="$stage/database.dump"
  envelop_open_delen "$dump.pq" "$ENVELOP_DB_DELEN" "$klassiek_prive" "$pq_prive" "$ontsleuteld_dump" "$wz" "$ENVELOP_LIJST" "postgres/$RTG_RESTORE_STAMP.dump.pq" ||
    envelop_stop 65 "de databasedump van $RTG_RESTORE_STAMP gaat niet open${ENVELOP_REDEN:+ ($ENVELOP_REDEN)}; er is niets aangeraakt"
  dump="$ontsleuteld_dump"
  if [ "$ENVELOP_APP_DELEN" -gt 0 ]; then
    ontsleuteld_app="$stage/app.tar.gz"
    envelop_open_delen "$app.pq" "$ENVELOP_APP_DELEN" "$klassiek_prive" "$pq_prive" "$ontsleuteld_app" "$wz" "$ENVELOP_LIJST" "app/$RTG_RESTORE_STAMP.tar.gz.pq" ||
      envelop_stop 65 "het app-archief van $RTG_RESTORE_STAMP gaat niet open${ENVELOP_REDEN:+ ($ENVELOP_REDEN)}; er is niets aangeraakt"
    app="$ontsleuteld_app"
  else
    app="$stage/geen-app-archief"
  fi
  if [ "$ENVELOP_GELD_DELEN" -gt 0 ]; then
    envelop_open_delen "$geld.pq" "$ENVELOP_GELD_DELEN" "$klassiek_prive" "$pq_prive" "$stage/geld.json" "$wz" "$ENVELOP_LIJST" "geld/$RTG_RESTORE_STAMP.json.pq" ||
      envelop_stop 65 "de geldstand van $RTG_RESTORE_STAMP gaat niet open${ENVELOP_REDEN:+ ($ENVELOP_REDEN)}; er is niets aangeraakt"
    geld="$stage/geld.json"
  fi
  beslis_geld
  beslis_sleutels
  beslis_omgeving
  # De privesleutels van de envelop hebben hun werk gedaan.
  envelop_wis "$ENVELOP_WERK/sleutels/envelop.prive.pem" "$ENVELOP_WERK/sleutels/envelop.kem.prive.pem"
else
  if [ "$soort" = klassiek ]; then
    echo "[herstel] waarschuwing: set $RTG_RESTORE_STAMP is alleen klassiek versleuteld en niet ondertekend; herstel op uitdrukkelijk verzoek" >&2
  else
    echo "[herstel] waarschuwing: set $RTG_RESTORE_STAMP is niet versleuteld en niet ondertekend; herstel op uitdrukkelijk verzoek" >&2
  fi
  omgeving_verslag=niet-vergeleken
  envelop_waarschuw "bij een set zonder manifest worden de sleutels van nu NIET vergeleken; of ze erbij horen, blijkt pas als de app start en een echte naam toont"
  [ -r "$dump.cms" ] && dump="$dump.cms"
  [ -r "$app.cms" ] && app="$app.cms"
  [ -r "$dump" ] || { echo "[herstel] PostgreSQL-dump ontbreekt: $dump" >&2; exit 66; }
  (cd /backups && sha256sum -c "$(basename "$som")") || { echo "[herstel] de controlesommen van set $RTG_RESTORE_STAMP kloppen niet" >&2; exit 65; }
  mkdir -p "$stage"
  if [ "${dump##*.}" = "cms" ]; then
    command -v openssl >/dev/null 2>&1 || { echo "[herstel] OpenSSL ontbreekt" >&2; exit 69; }
    [ -r "$RTG_BACKUP_PRIVATE_KEY_FILE" ] || { echo "[herstel] offline back-upprivesleutel ontbreekt" >&2; exit 78; }
    ontsleuteld_dump="$stage/database.dump"
    openssl cms -decrypt -binary -inform DER -in "$dump" -inkey "$RTG_BACKUP_PRIVATE_KEY_FILE" -out "$ontsleuteld_dump" || klassiek_dicht "$dump"
    dump="$ontsleuteld_dump"
    if [ -r "$app" ]; then
      ontsleuteld_app="$stage/app.tar.gz"
      openssl cms -decrypt -binary -inform DER -in "$app" -inkey "$RTG_BACKUP_PRIVATE_KEY_FILE" -out "$ontsleuteld_app" || klassiek_dicht "$app"
      app="$ontsleuteld_app"
    fi
  fi
fi

pg_restore --list "$dump" >/dev/null || { echo "[herstel] deze pg_restore kan de databasedump niet lezen; komt hij van een nieuwere PostgreSQL?" >&2; exit 69; }
uitpak="$stage/app-data"
mkdir -p "$uitpak"
if [ -r "$app" ]; then
  tar -tzf "$app" >/dev/null || { echo "[herstel] het app-archief is niet te lezen" >&2; exit 65; }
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
  /bin/sh /usr/local/bin/rtg-eap-herstelarchief "$uitpak"
  [ -f "$uitpak/.complete" ] || { echo "[herstel] app-back-up mist .complete" >&2; exit 65; }
fi

PGPASSWORD="$(tr -d '\r\n' < "$PGPASSWORD_FILE")"
export PGHOST PGUSER PGDATABASE PGPASSWORD
pg_isready -d postgres >/dev/null || { echo "[herstel] de database is niet te bereiken (host $PGHOST)" >&2; exit 70; }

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

# Wat er in de datamap staat en met opzet niet in de back-up zit: de namen uit
# BACKUP_NIET in server/opzet/backup-lijst.js (test/backupketen.test.js houdt de
# twee gelijk), het sleutelmateriaal en wat een herstel zelf opzij zette.
blijft_staan() {
  case "$1" in
    backups|theater|tls|quarantaine|vertaalkast|navigatie|toestel|dooskas|dooswifi.json|vloot) return 0 ;;
    *.key|*.ring|voor-herstel-*|.rtg-herstel-*|.eap-*) return 0 ;;
  esac
  return 1
}

# Onder deze naam staat de bestaande database alleen TIJDENS de wissel; zo vindt
# een volgende poging hem terug. Daarna krijgt hij een eigen naam met de tijd.
oude_db="${PGDATABASE}_voor_herstel"
db_bestaat() {
  [ "$(psql --no-psqlrc --tuples-only --no-align --dbname=postgres --command="SELECT count(*) FROM pg_database WHERE datname = '$1'")" = 1 ]
}
hernoem_db() { psql --no-psqlrc --quiet --dbname=postgres --set=ON_ERROR_STOP=1 --command="ALTER DATABASE \"$1\" RENAME TO \"$2\"" >/dev/null; }
# Nooit een naam die er al is: ook wat een eerder herstel opzij zette blijft staan.
bewaar_oude_db() {
  bo_naam="${oude_db}_$(printf '%s' "$nu" | tr 'T' '_' | tr -d 'Z')"; bo_n=1
  while db_bestaat "$bo_naam$([ "$bo_n" -eq 1 ] || echo "_$bo_n")"; do bo_n=$((bo_n + 1)); done
  hernoem_db "$oude_db" "$bo_naam$([ "$bo_n" -eq 1 ] || echo "_$bo_n")"
}

# Wat dit en eerdere herstellen opzij hebben gezet, hoe groot het is en waarmee het
# weg kan. Sleutels en het grootboek staan met opzet niet in de opruimopdracht: die
# zijn niet opnieuw te maken.
meld_opzij() {
  mo_dbs="$(psql --no-psqlrc --tuples-only --no-align --dbname=postgres \
    --command="SELECT datname || ' ' || pg_database_size(datname) / 1048576 FROM pg_database WHERE left(datname, length('$oude_db')) = '$oude_db' ORDER BY 1")"
  true > "$stage/opzij"
  for pad in /app-data/voor-herstel-*; do
    if [ ! -e "$pad" ] && [ ! -L "$pad" ]; then continue; fi
    case "$pad" in *.key|*.ring) ;; *) printf '%s\n' "$pad" >> "$stage/opzij" ;; esac
  done
  [ -n "$mo_dbs" ] || [ -s "$stage/opzij" ] || return 0
  envelop_meld "wat dit herstel verving is NIET gewist en staat ernaast, met wat eerdere herstellen achterlieten:"
  printf '%s\n' "$mo_dbs" | while read -r mo_naam mo_mb; do [ -z "$mo_naam" ] || envelop_meld "  database $mo_naam ($mo_mb MiB)"; done
  if [ -s "$stage/opzij" ]; then
    mo_kb=0
    while IFS= read -r pad; do
      mo_kb=$((mo_kb + $(du -sk "$pad" | awk '{ print int($1); exit }')))
      envelop_meld "  bestand ${pad#/app-data/}"
    done < "$stage/opzij"
    envelop_meld "  de bestanden samen: $((mo_kb / 1024)) MiB; op die schijf is nog $(df -k /app-data | awk 'NR == 2 { print int($4 / 1024) }') MiB vrij"
  fi
  envelop_meld "LET OP: dit zijn volledige persoonsgegevens. Ruim ze op zodra het herstel is goedgekeurd, en niet eerder:"
  # live.sh geeft zijn eigen compose-opdracht mee; daarbuiten gelden de kale opdrachten.
  mo_db='dropdb'; mo_rm='rm -rf --'; mo_map=/app-data
  if [ -n "$RTG_RESTORE_COMPOSE" ]; then
    mo_db="$RTG_RESTORE_COMPOSE exec postgres dropdb --username=$PGUSER"
    mo_rm="$RTG_RESTORE_COMPOSE exec app rm -rf --"; mo_map=/app/server/data
  fi
  printf '%s\n' "$mo_dbs" | while read -r mo_naam mo_mb; do [ -z "$mo_naam" ] || envelop_meld "  $mo_db $mo_naam"; done
  if [ -s "$stage/opzij" ]; then
    # Tussen aanhalingstekens: een bestandsnaam mag de opdracht niet veranderen.
    envelop_meld "  $mo_rm$(sed "s|^/app-data||; s/'/'\\\\''/g; s|.*| '$mo_map&'|" "$stage/opzij" | tr -d '\n')"
  fi
}

if [ "$RTG_RESTORE_MODE" = proef ]; then
  nieuwe_db="${PGDATABASE}_herstelproef"
  echo "[herstel] controles geslaagd; herstelproef van $RTG_RESTORE_STAMP in de aparte database $nieuwe_db (de echte database blijft onaangeroerd)"
else
  nieuwe_db="${PGDATABASE}_herstel_nieuw"
  /bin/sh /usr/local/bin/rtg-eap-herstelblokkade /app-data "$RTG_RESTORE_STAMP"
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
# Een dump kan heel zijn en toch leeg: alle tabellen, geen rijen.
# Het manifest zegt hoeveel rijen er waren toen de back-up werd gemaakt.
envelop_rijen_sql | psql --no-psqlrc --quiet --tuples-only --no-align --set=ON_ERROR_STOP=1 --dbname="$nieuwe_db" > "$stage/rijen" ||
  envelop_stop 70 "de rijen in de teruggezette database zijn niet te tellen"
rijen="$(envelop_rijen_som "$stage/rijen")"
if [ -z "$rijen_toen" ]; then rijen_toen=onbekend
elif [ "$rijen" = "$rijen_toen" ]; then envelop_meld "$rijen rijen in $tabellen tabellen, precies zoveel als toen de back-up werd gemaakt"
else
  # Een proef zakt hierop. Een echt herstel gaat door: deze set is echt en heel,
  # en iets beters is er op dat moment niet. Maar niet in stilte.
  rijen_zin="er zijn $rijen rijen teruggezet en toen de back-up werd gemaakt waren het er $rijen_toen"
  [ "$RTG_RESTORE_MODE" = herstel ] || envelop_stop 65 "$rijen_zin"
  envelop_waarschuw "LET OP: $rijen_zin. Laat iemand die RTG kent nagaan wat er mist."
fi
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
  # De sleutels en het grootboek staan klaar op hun eigen schijf; de wissel zelf
  # is daardoor alleen hernoemen.
  if [ -n "$sleutel_namen" ]; then
    rm -rf -- "$sleutels_nieuw"
    mkdir "$sleutels_nieuw"
    for naam in $sleutel_namen; do cp "$ENVELOP_WERK/sleutelset/app/$naam" "$sleutels_nieuw/$naam"; done
  fi
  if [ "$geld_doe" != laat ]; then
    cp "$geld" "$geld_nieuw"
    sync
  fi
  # Beide databases zijn er: een eerdere wissel is op het laatst afgebroken. Die
  # oude stand is het origineel en blijft dus ook staan.
  if db_bestaat "$oude_db"; then bewaar_oude_db; fi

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
    # Wat de set vervangt gaat opzij, met de nevenbestanden van SQLite erbij: een
    # oude -wal naast een teruggezette database is schade. Wat bewust niet in de
    # back-up zit blijft staan. Hier stond "alles behalve de map backups", en dan
    # wist een herstel ook de sleutels en de filmpjes van leden: juist datgene wat
    # in geen enkele set zit en niet terugkomt.
    # De rest hoort niet bij deze set en gaat ook opzij, zodat de app er niet mee
    # verdergaat en er toch niets verdwijnt. Die wordt apart genoemd: daarvan is
    # er geen andere versie.
    for pad in /app-data/* /app-data/.[!.]*; do
      if [ ! -e "$pad" ] && [ ! -L "$pad" ]; then continue; fi
      naam="${pad#/app-data/}"
      if blijft_staan "$naam"; then continue; fi
      hoofd="${naam%-wal}"; hoofd="${hoofd%-shm}"; hoofd="${hoofd%-journal}"
      if [ ! -e "$app_nieuw/$naam" ] && [ ! -e "$app_nieuw/$hoofd" ]; then opzij="$opzij $naam"; fi
      mv -- "$pad" "/app-data/voor-herstel-$nu.$naam"
    done
    if [ -n "$opzij" ]; then
      echo "[herstel] dit stond in de datamap en zit niet in de set; het is opzij gezet als voor-herstel-$nu.<naam> en niet gewist:$opzij"
    fi
    find "$app_nieuw" -mindepth 1 -maxdepth 1 -exec mv -f -- {} /app-data/ \;
    rmdir "$app_nieuw"
  fi
  # Wat er lag gaat opzij en wordt nooit gewist: een sleutel of een grootboek is
  # niet opnieuw te maken.
  for naam in $sleutel_namen; do
    if [ -e "/app-data/$naam" ]; then mv -- "/app-data/$naam" "/app-data/voor-herstel-$nu.$naam"; fi
    mv -- "$sleutels_nieuw/$naam" "/app-data/$naam"
  done
  if [ -d "$sleutels_nieuw" ]; then rmdir "$sleutels_nieuw"; fi
  if [ "$geld_doe" != laat ]; then
    geld_verslag=geplaatst
    if [ -e "$RTG_BACKUP_MOTOR_DIR/state.json" ]; then
      mv -- "$RTG_BACKUP_MOTOR_DIR/state.json" "$RTG_BACKUP_MOTOR_DIR/state.json.voor-herstel-$nu"
      geld_verslag=vervangen
    fi
    mv -- "$geld_nieuw" "$RTG_BACKUP_MOTOR_DIR/state.json"
  fi
  wissel=0
  if db_bestaat "$oude_db"; then
    bewaar_oude_db || envelop_waarschuw "de database van voor het herstel houdt de naam $oude_db"
  fi
fi

# Een regel die een mens kan lezen en een script kan uitlezen: dit is de
# gemeten hersteltijd (RTO) van deze set op deze machine.
echo "[herstel] verslag: stempel=$RTG_RESTORE_STAMP wijze=$RTG_RESTORE_MODE envelop=$soort duur-seconden=$(($(date -u +%s) - begin)) database-bytes=$database_bytes app-bytes=$app_bytes tabellen=$tabellen rijen=$rijen rijen-in-back-up=$rijen_toen geld=$geld_verslag sleutelbestanden=$sleutel_verslag omgevingssleutels=$omgeving_verslag sleutelhouders=$houders"
if [ "$RTG_RESTORE_MODE" = proef ]; then
  echo "[herstel] proef geslaagd: $RTG_RESTORE_STAMP is terug te zetten; er is niets overschreven"
else
  if [ "$geld_doe" != laat ]; then
    echo "[herstel] het grootboek is teruggezet: genesis $ENVELOP_GELD_GENESIS, verzegeld met sleutel $ENVELOP_GELD_SLEUTEL. RTG_MOTOR_EXPECT_GENESIS en motor_state_key moeten daarbij horen, anders start de motor niet."
  fi
  meld_opzij || envelop_waarschuw "wat dit herstel opzij zette is niet op te sommen; zoek naar $oude_db en voor-herstel-$nu"
  echo "[herstel] EAP blijft in quarantaine; oude uitvoeringen eerst onderzoeken"
  echo "[herstel] compleet: $RTG_RESTORE_STAMP; start de app en controleer /api/ready, inloggen en een echte naam"
fi
