#!/bin/sh
# De sleutels van de back-up.
#
# KLASSIEK (ongewijzigd, draait op elke machine met OpenSSL):
#   backup-sleutel.sh /offline/rtg-backup-private.pem [publiek-certificaat]
#   Maakt een publieke sleutel voor de server en een privésleutel die meteen naar
#   offline/opslag buiten de server hoort. Zonder het tweede argument schrijven we
#   bewust niets: een privésleutel naast de back-ups zou de versleuteling opheffen.
#
# HYBRIDE (draait IN de back-upimage, want dat vraagt OpenSSL 3.5; zonder netwerk):
#   houder NAAM MAP
#       Een sleutelhouder maakt op zijn eigen medium zijn eigen sleutelpaar, met
#       een wachtzin. Alleen de publieke helft gaat mee naar de ceremonie.
#   ceremonie UITMAP NODIG HOUDERMAP...
#       Maakt de wortel, de ondertekensleutels en de envelopsleutels, verzegelt
#       de privesleutels van de envelop naar elke groep van NODIG houders en
#       wist ze daarna. Niemand houdt ze dus ooit alleen vast.
#   proef-pakket SLEUTELMAP HOUDERSMAP
#       Opent elk sleutelpakket met de aanwezige houders. Doe dit direct na de
#       ceremonie: een pakket dat niet opengaat betekent back-ups die niemand
#       ooit kan lezen.
#   roteer-teken UITMAP SLEUTELMAP WORTELMAP
#   roteer-envelop UITMAP SLEUTELMAP WORTELMAP NODIG HOUDERMAP...
#       Nieuwe sleutels; de oude blijven in het register staan als uitgefaseerd,
#       zodat elke oude set te controleren en te openen blijft.
#   herverpak UITMAP SLEUTELMAP WORTELMAP HOUDERSMAP NODIG HOUDERMAP...
#       Andere sleutelhouders: de aanwezige houders openen elk pakket en het
#       wordt opnieuw verzegeld naar de nieuwe groep.
#   trek-in ID UITMAP SLEUTELMAP WORTELMAP
#       Een gestolen of verloren sleutel telt daarna nergens meer.
#   sleutelset-open SLEUTELSET HOUDERSMAP UITMAP
#       Pakt een sleutelset uit op een nieuwe server (backup.sh maakt hem). De
#       wortel-ID's van de vertrouwenskaart gaan mee in RTG_BACKUP_ROOT_IDS.
#   teken-kit KITMAP WORTELMAP
#   kaart SLEUTELMAP
#
# De wortel tekent elke wijziging van het sleutelregister. De wortelsleutels
# horen offline bij de eigenaar en komen nooit op de back-upserver.
set -eu
umask 077

case "${1:-}" in
  houder|ceremonie|proef-pakket|roteer-teken|roteer-envelop|herverpak|trek-in|sleutelset-open|teken-kit|kaart) ;;
  *)
    ROOT="$(CDPATH='' cd -- "$(dirname -- "$0")/../.." && pwd)"
    prive="${1:-}"
    publiek="${2:-$ROOT/.rtg-secrets/backup_public_cert.pem}"
    [ -n "$prive" ] || {
      echo "Gebruik: npm run backup:sleutel -- /pad/op/offline-medium/rtg-backup-private.pem [publiek-certificaat]" >&2
      echo "         De hybride sleutelceremonie staat bovenin scripts/docker/backup-sleutel.sh en in HERSTELKIT.md." >&2
      exit 64
    }
    [ ! -e "$prive" ] || { echo "[backup-sleutel] privésleutel bestaat al; overschrijven geweigerd" >&2; exit 73; }
    [ ! -e "$publiek" ] || { echo "[backup-sleutel] publiek certificaat bestaat al; overschrijven geweigerd" >&2; exit 73; }
    command -v openssl >/dev/null 2>&1 || { echo "[backup-sleutel] OpenSSL ontbreekt" >&2; exit 69; }
    mkdir -p "$(dirname "$prive")" "$(dirname "$publiek")"
    openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 3650 \
      -subj "/CN=RTG offline backup/" -keyout "$prive" -out "$publiek" >/dev/null 2>&1
    chmod 600 "$prive" "$publiek"
    echo "[backup-sleutel] publieke sleutel voor de server: $publiek"
    echo "[backup-sleutel] PRIVESLEUTEL OFFLINE BEWAREN EN VAN DE SERVER VERWIJDEREN: $prive"
    echo "[backup-sleutel] let op: dit is alleen de klassieke sleutel. Een hybride back-up vraagt de sleutelceremonie." >&2
    exit 0
    ;;
esac

ENVELOP_ROL=backup-sleutel
HIER="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
if [ -r "$HIER/rtg-backup-envelop" ]; then . "$HIER/rtg-backup-envelop"
elif [ -r "$HIER/backup-envelop.sh" ]; then . "$HIER/backup-envelop.sh"
else echo "[backup-sleutel] de envelop-bibliotheek ontbreekt naast dit script" >&2; exit 69
fi
sub="$1"; shift
# Sleutels maken vraagt een gevalideerde OpenSSL. Openen wat er al ligt mag ook
# over tien jaar nog; dat slaagt of faalt hard.
case "$sub" in proef-pakket|sleutelset-open|kaart) envelop_openssl_poort soepel ;; *) envelop_openssl_poort strikt ;; esac
envelop_werkmap soepel
trap envelop_ruim_op EXIT
trap 'exit 143' HUP INT TERM

naam_goed() { printf '%s\n' "$1" | grep -Eqx '[A-Za-z0-9_.-]{1,40}'; }

# Een nieuwe wachtzin: uit BRON (een bestand, voor een geautomatiseerde proef of
# een wachtzin die van een ander medium komt) of twee keer van de terminal.
# Drukt het pad af van een bestand in het werkgeheugen.
wachtzin_nieuw() {
  wn_f="$ENVELOP_WERK/wz.nieuw.$1"
  if [ -n "${2:-}" ]; then
    [ -r "$2" ] || envelop_stop 78 "het wachtzinbestand $2 is niet te lezen"
    sed -n 1p "$2" > "$wn_f"
  else
    [ -t 0 ] || envelop_stop 78 "er is geen terminal om de wachtzin voor $1 te vragen en er is geen wachtzinbestand opgegeven"
    envelop_vraag "Nieuwe wachtzin voor $1 (minstens 12 tekens): "; wn_a="$ENVELOP_ANTWOORD"
    envelop_vraag "Nogmaals: "
    [ "$wn_a" = "$ENVELOP_ANTWOORD" ] || envelop_stop 78 "de twee wachtzinnen zijn niet gelijk"
    printf '%s\n' "$wn_a" > "$wn_f"
    wn_a=''; ENVELOP_ANTWOORD=''
  fi
  [ "$(sed -n 1p "$wn_f" | wc -c | tr -d ' ')" -ge 13 ] || envelop_stop 78 "de wachtzin voor $1 is korter dan 12 tekens"
  printf '%s\n' "$wn_f"
}

# De wachtzin van een bestaande sleutel: bestand "wachtzin" in de map, het
# opgegeven bestand, of de terminal.
wachtzin_bestaand() {
  if [ -n "${2:-}" ]; then [ -r "$2" ] || envelop_stop 78 "het wachtzinbestand $2 is niet te lezen"; printf '%s\n' "$2"; return 0; fi
  if [ -r "$1/wachtzin" ]; then printf '%s\n' "$1/wachtzin"; return 0; fi
  [ -t 0 ] || envelop_stop 78 "er is geen terminal om de wachtzin van $1 te vragen"
  wb_f="$ENVELOP_WERK/wz.bestaand"
  envelop_vraag "Wachtzin van de sleutels in $1: "
  printf '%s\n' "$ENVELOP_ANTWOORD" > "$wb_f"; ENVELOP_ANTWOORD=''
  printf '%s\n' "$wb_f"
}

# bescherm KLAAR DOEL WACHTZINBESTAND: de privesleutel krijgt een wachtzin
# (PKCS#8, scrypt + AES-256) en de onbeschermde vorm wordt gewist.
bescherm() {
  openssl pkcs8 -topk8 -v2 aes-256-cbc -scrypt -in "$1" -out "$2" -passout "file:$3" 2>/dev/null ||
    envelop_stop 70 "de privesleutel is niet met een wachtzin te beschermen"
  envelop_wis "$1"
  chmod 400 "$2" 2>/dev/null || true
}

# nieuw_paar ALGORITME PRIVE PUBLIEK: de privesleutel staat daarna in PRIVE
# (onbeschermd; de aanroeper beschermt of wist hem).
nieuw_paar() {
  openssl genpkey -algorithm "$1" -out "$2" 2>/dev/null && openssl pkey -in "$2" -pubout -out "$3" 2>/dev/null ||
    envelop_stop 70 "een $1-sleutelpaar is niet te maken"
}

# publiceer_sleutel PUBLIEK SLEUTELMAP -> het ID; de sleutel staat daarna als
# sleutels/<ID>.pub in de sleutelmap.
publiceer_sleutel() {
  ps_id="$(envelop_id_publiek "$1")" || envelop_stop 70 "een publieke sleutel is niet te lezen"
  mkdir -p "$2/sleutels"
  cp "$1" "$2/sleutels/$ps_id.pub"
  printf '%s\n' "$ps_id"
}

# De wortel: laadt de twee privesleutels uit WORTELMAP en controleert dat zij
# de wortel van SLEUTELMAP zijn. Zet W_ED, W_PQ, W_WZ en WORTEL_IDS.
laad_wortel() {
  W_ED="$1/wortel.ed25519.prive.pem"; W_PQ="$1/wortel.slhdsa256s.prive.pem"
  [ -r "$W_ED" ] && [ -r "$W_PQ" ] || envelop_stop 78 "de wortelsleutels ontbreken in $1"
  W_WZ="$(wachtzin_bestaand "$1" "${RTG_WORTEL_WACHTZIN_FILE:-}")"
  lw_ed="$(envelop_id_prive "$W_ED" "$W_WZ")" || envelop_stop 78 "de Ed25519-wortelsleutel gaat niet open (verkeerde wachtzin?)"
  lw_pq="$(envelop_id_prive "$W_PQ" "$W_WZ")" || envelop_stop 78 "de SLH-DSA-wortelsleutel gaat niet open (verkeerde wachtzin?)"
  WORTEL_IDS="$lw_ed:$lw_pq"
  if [ -n "${2:-}" ]; then
    envelop_register_vertrouwd "$2" "$WORTEL_IDS" 0 || envelop_stop 78 "deze wortel hoort niet bij de sleutelmap: $ENVELOP_REDEN"
  fi
}

# teken_register SLEUTELMAP VOLGNUMMER REGELS: schrijft het register, laat de
# wortel tekenen en leest het daarna terug zoals elke controle dat doet.
teken_register() {
  tr_nu="$(envelop_nu)"
  {
    printf '%s\n' "$ENVELOP_REGISTER_KOP"
    printf 'volgnummer=%s\n' "$2"
    printf 'gemaakt=%s\n' "$tr_nu"
    printf 'envelop=%s\n' "$ENVELOP_SUITE"
    cat "$3"
  } > "$1/sleutelregister"
  rm -f "$1/sleutelregister.sig.ed25519" "$1/sleutelregister.sig.slhdsa256s"
  envelop_teken wortel "$1/sleutelregister" "$W_ED" "$W_PQ" "$W_WZ" || envelop_stop 70 "de wortel kan het sleutelregister niet ondertekenen"
  envelop_register_vertrouwd "$1" "$WORTEL_IDS" "$2" || envelop_stop 70 "het nieuwe sleutelregister doorstaat zijn eigen controle niet: $ENVELOP_REDEN"
}

# De regels van het huidige register, zonder de vier kopvelden.
register_regels() { grep -E '^(sleutel|pakket)=' "$1/sleutelregister" || true; }

# fase_uit ROL NU < regels > regels: elke actieve sleutel van ROL wordt
# uitgefaseerd met NU als einde. Oude sets blijven er geldig onder.
fase_uit() {
  awk -v rol="$1" -v nu="$2" '
    index($0, "sleutel=") == 1 {
      n = split(substr($0, 9), f, " ")
      if (f[1] == rol && f[4] == "actief") { f[4] = "uitgefaseerd"; if (f[6] == "-") f[6] = nu
        regel = "sleutel=" f[1]; for (i = 2; i <= n; i++) regel = regel " " f[i]; print regel; next }
    }
    { print }'
}

# De kaart moet op een A4 passen en alles zeggen wat iemand nodig heeft die een
# VALSE kit in handen heeft. Een vervalser schrijft de handleiding in zijn kit
# zelf; "stop" hoort dus hier te staan en niet alleen daar.
in_groepjes() { printf '%s\n' "$1" | sed 's/......../& /g; s/ $//'; }
kaart() {
  k_ed="$(envelop_id_publiek "$1/wortel.ed25519.pub")"; k_pq="$(envelop_id_publiek "$1/wortel.slhdsa256s.pub")"
  k_id="$(sed -n 's/^sleutel=envelop-postquantum [^ ]* \([0-9a-f]\{64\}\) actief .*$/\1/p' "$1/sleutelregister" | sed -n 1p)"
  k_open='er is geen geldig sleutelpakket'
  if [ -n "$k_id" ] && [ -r "$1/pakketten/$k_id/pakket" ]; then
    k_open="$(envelop_veld "$1/pakketten/$k_id/pakket" nodig) van deze sleutelhouders samen:$(sed -n 's/^houder=[0-9]*\( [^ ]*\) .*$/\1/p' "$1/pakketten/$k_id/pakket" | tr -d '\n')"
  fi
  cat <<KAART
RTG VERTROUWENSKAART - BACK-UP EN HERSTEL

Alleen deze kaart wordt op voorhand vertrouwd. Bewaar hem GESCHEIDEN van de
back-ups, van de herstelkit en van de back-upserver: in een kluis, bij een
notaris, en bij elke sleutelhouder een afdruk.

  Opgemaakt                $(date -u '+%d-%m-%Y %H:%M') UTC
  Minimaal registernummer  $(envelop_veld "$1/sleutelregister" volgnummer)
  Een back-up openen       $k_open

  Wortelgetal 1 (Ed25519)
    $(in_groepjes "$k_ed")
  Wortelgetal 2 (SLH-DSA-SHA2-256s)
    $(in_groepjes "$k_pq")

IS DE HERSTELKIT ECHT? Reken dat na VOORDAT u er iets uit start, op een computer
met OpenSSL 3.0 of nieuwer, in de map van de kit. Typ de opdrachten over van
DEZE KAART en niet uit de kit.

  1. for s in ed25519 slhdsa256s; do grep -v -e ----- sleutelmap/wortel.\$s.pub |
       base64 -d | sha256sum | sed 's/......../& /g'; done
     Moet wortelgetal 1 en 2 geven. Vergelijk elk groepje.
  2. openssl pkeyutl -verify -pubin -inkey sleutelmap/wortel.ed25519.pub -rawin \\
       -in KIT.manifest -sigfile KIT.manifest.sig.ed25519
     Moet "Signature Verified Successfully" zeggen.
  3. sed -n 's/^bestand=\([0-9a-f]*\) /\1  /p' KIT.manifest | sha256sum -c
     Moet bij elk bestand OK zeggen.

MISLUKT ER EEN, OM WELKE REDEN OOK: STOP. Gebruik deze kit niet.
  - Start er niets uit en laat niemand een wachtzin typen.
  - Is 1 mislukt, dan zeggen 2 en 3 niets. Is 2 mislukt, dan zegt 3 niets. Wie
    een kit vervalst, laat de rest gewoon kloppen.
  - Staat er in de kit dat een mislukte controle niet erg is, of dat deze kaart
    verlopen is? Dan is de kit vals. Andere wortelgetallen krijgt u alleen met
    een nieuwe kaart.
  - Bewaar de kit en de back-ups zoals ze zijn, haal de tweede kit en bel de
    eigenaar. Is de tweede kit er nog niet, wacht dan. Haast maakt een valse kit
    niet echt.

      Tweede kit      ....................................................
      Tweede back-up  ....................................................
      Buiten kantoortijd is de plek open via  ............................
      Eigenaar        ....................................................

ZIJN ZE ALLE DRIE GELUKT? Ga verder met LEESMIJ.md in de kit. Het script
controleert zelf ook nog de handtekening van wortelgetal 2. Dat komt erbovenop en
vervangt de drie controles hierboven nooit.

Herstelt u op een andere computer, draai dan op allebei: sha256sum KIT.manifest
Dat moet hetzelfde getal geven. Doe controle 3 daar opnieuw.

Achter --wortel typt u wat hieronder achter het isgelijkteken staat. Voor een
server van RTG is de hele regel de instelling.
  RTG_BACKUP_ROOT_IDS=$k_ed:$k_pq

Wordt een sleutel ingetrokken of wisselen de sleutelhouders, dan komt er een
nieuwe kaart. Vernietig dan alle oude afdrukken.
KAART
}

# Sluit de ceremonie af met een pakket dat BEWEZEN opengaat, of zegt hardop dat
# dat nog moet gebeuren.
proef_pakket() {
  pp_goed=0
  # Of dit de sleutelmap van de kaart is, vraagt deze proef niet: hij toont alleen
  # dat de pakketten opengaan, en wie dat deed volgens het register ernaast.
  ENVELOP_REGISTER="$1/sleutelregister"
  [ -r "$ENVELOP_REGISTER" ] || envelop_stop 66 "in $1 staat geen sleutelregister"
  for pp_map in "$1"/pakketten/*/; do
    [ -r "${pp_map}pakket" ] || continue
    pp_kem="$(basename "$pp_map")"
    rm -rf "$ENVELOP_WERK/proefsleutels"
    envelop_pakket_open "${pp_map%/}" "$2" "$ENVELOP_WERK/proefsleutels" || envelop_stop 78 "pakket $pp_kem: $ENVELOP_REDEN"
    [ "$(envelop_id_prive "$ENVELOP_WERK/proefsleutels/envelop.kem.prive.pem")" = "$pp_kem" ] ||
      envelop_stop 70 "pakket $pp_kem bevat een andere post-quantumsleutel dan zijn naam zegt"
    pp_k="$(envelop_veld "${pp_map}pakket" envelop-klassiek)"
    [ "$(envelop_id_prive "$ENVELOP_WERK/proefsleutels/envelop.prive.pem")" = "${pp_k#*:}" ] ||
      envelop_stop 70 "pakket $pp_kem bevat een andere klassieke sleutel dan het pakket noemt"
    envelop_wis "$ENVELOP_WERK/proefsleutels/envelop.prive.pem" "$ENVELOP_WERK/proefsleutels/envelop.kem.prive.pem"
    envelop_meld "pakket $(printf '%s' "$pp_kem" | cut -c1-16) gaat open met: $ENVELOP_HOUDERS"
    pp_goed=$((pp_goed + 1))
  done
  [ "$pp_goed" -ge 1 ] || envelop_stop 66 "er is geen sleutelpakket gevonden in $1/pakketten"
}

pakket_mislukt() {
  [ -z "$ENVELOP_REDEN" ] || envelop_stop 78 "$ENVELOP_REDEN. Begin opnieuw in een nieuwe uitvoermap"
  envelop_stop 70 "het sleutelpakket is niet te maken (zijn de houdermappen compleet: naam, houder.cert.pem, houder.kem.pub?)"
}

# nieuwe_envelop SLEUTELMAP UITMAP NODIG HOUDERMAP...: maakt het envelop-paar,
# verzegelt het naar de houders, wist het en zet de registerregels in
# $ENVELOP_WERK/regels.envelop.
nieuwe_envelop() {
  ne_map="$1"; ne_uit="$2"; ne_nodig="$3"; shift 3
  [ "$#" -ge 1 ] || envelop_stop 64 "noem minstens een sleutelhouder"
  case "$ne_nodig" in ''|*[!0-9]*) envelop_stop 64 "NODIG moet een getal zijn" ;; esac
  [ "$ne_nodig" -ge 1 ] && [ "$ne_nodig" -le "$#" ] || envelop_stop 64 "NODIG moet tussen 1 en het aantal houders ($#) liggen"
  if [ "$ne_nodig" -lt 2 ]; then
    envelop_waarschuw "NODIG is 1: een enkele sleutelhouder kan dan alleen elke back-up lezen. Dat is geen scheiding van sleutelhouders."
  fi
  if [ "$ne_nodig" -eq "$#" ]; then
    envelop_waarschuw "NODIG is gelijk aan het aantal houders: valt er een weg, dan is geen enkele back-up meer te openen."
  fi
  ne_nu="$(envelop_nu)"
  mkdir -p "$ENVELOP_WERK/envelop"
  openssl req -x509 -newkey "rsa:$ENVELOP_KLASSIEK_MIN_BITS" -sha256 -nodes -days 7300 -subj "/CN=RTG back-up envelop $ne_nu/" \
    -keyout "$ENVELOP_WERK/envelop/rsa.pem" -out "$ne_uit/backup_public_cert.pem" >/dev/null 2>&1 ||
    envelop_stop 70 "het klassieke envelop-paar is niet te maken"
  nieuw_paar "$ENVELOP_KEM" "$ENVELOP_WERK/envelop/kem.pem" "$ENVELOP_WERK/envelop/kem.pub"
  ne_soort="$(envelop_cert_soort "$ne_uit/backup_public_cert.pem")" || envelop_stop 70 "het nieuwe certificaat is niet te lezen"
  ne_rsa="$(envelop_id_cert "$ne_uit/backup_public_cert.pem")"
  ne_kem="$(publiceer_sleutel "$ENVELOP_WERK/envelop/kem.pub" "$ne_map")"
  envelop_pakket_maak "$ne_map/pakketten/$ne_kem" "$ne_nodig" "$ENVELOP_WERK/envelop/rsa.pem" "$ENVELOP_WERK/envelop/kem.pem" \
    "$ne_soort:$ne_rsa" "$ne_kem" "$@" || pakket_mislukt
  envelop_wis "$ENVELOP_WERK/envelop/rsa.pem" "$ENVELOP_WERK/envelop/kem.pem"
  {
    printf 'sleutel=envelop-klassiek %s %s actief %s - envelop-%s\n' "$ne_soort" "$ne_rsa" "$ne_nu" "$ne_nu"
    printf 'sleutel=envelop-postquantum %s %s actief %s - envelop-%s\n' "$ENVELOP_KEM" "$ne_kem" "$ne_nu" "$ne_nu"
    printf 'pakket=%s nodig-%s-van-%s\n' "$ne_kem" "$ne_nodig" "$#"
  } > "$ENVELOP_WERK/regels.envelop"
  houder_regels "$ne_nu" "$@" > "$ENVELOP_WERK/regels.houders"
  chmod 444 "$ne_uit/backup_public_cert.pem" 2>/dev/null || true
}

houder_regels() {
  hr_nu="$1"; shift
  for hr_h in "$@"; do
    hr_naam="$(sed -n 1p "$hr_h/naam" | tr -cd 'A-Za-z0-9_.-')"
    printf 'sleutel=houder-klassiek %s %s actief %s - %s\n' "$(envelop_cert_soort "$hr_h/houder.cert.pem")" "$(envelop_id_cert "$hr_h/houder.cert.pem")" "$hr_nu" "$hr_naam"
    printf 'sleutel=houder-postquantum %s %s actief %s - %s\n' "$ENVELOP_KEM" "$(envelop_id_publiek "$hr_h/houder.kem.pub")" "$hr_nu" "$hr_naam"
  done
}

nieuwe_tekensleutels() {
  nt_map="$1"; nt_uit="$2/teken"; nt_nu="$(envelop_nu)"
  mkdir -p "$nt_uit"
  nieuw_paar "$ENVELOP_ED_ALG" "$nt_uit/teken.ed25519.prive.pem" "$ENVELOP_WERK/teken.ed.pub"
  nieuw_paar ML-DSA-87 "$nt_uit/teken.mldsa87.prive.pem" "$ENVELOP_WERK/teken.pq.pub"
  chmod 400 "$nt_uit/teken.ed25519.prive.pem" "$nt_uit/teken.mldsa87.prive.pem" 2>/dev/null || true
  {
    printf 'sleutel=teken-klassiek %s %s actief %s - backupserver-%s\n' "$ENVELOP_ED_ALG" "$(publiceer_sleutel "$ENVELOP_WERK/teken.ed.pub" "$nt_map")" "$nt_nu" "$nt_nu"
    printf 'sleutel=teken-postquantum ML-DSA-87 %s actief %s - backupserver-%s\n' "$(publiceer_sleutel "$ENVELOP_WERK/teken.pq.pub" "$nt_map")" "$nt_nu" "$nt_nu"
  } > "$ENVELOP_WERK/regels.teken"
}

# Een wijziging gebeurt op een kopie: de bestaande sleutelmap blijft zoals hij
# is tot de eigenaar de nieuwe in zijn plaats zet.
kopie_sleutelmap() {
  [ ! -e "$2/sleutelmap" ] || envelop_stop 73 "$2/sleutelmap bestaat al; overschrijven geweigerd"
  mkdir -p "$2/sleutelmap"
  cp -R "$1/." "$2/sleutelmap/"
  chmod -R u+w "$2/sleutelmap" 2>/dev/null || true
}

sluit_af() {
  find "$1/sleutelmap" -type f -exec chmod 444 {} \; 2>/dev/null || true
  if grep -rlq 'PRIVATE KEY' "$1/sleutelmap"; then envelop_stop 70 "interne fout: er staat een privesleutel in de sleutelmap"; fi
  kaart "$1/sleutelmap" > "$1/VERTROUWENSKAART.txt"
}

case "$sub" in
  houder)
    naam="${1:-}"; map="${2:-}"
    naam_goed "$naam" && [ -n "$map" ] || envelop_stop 64 "gebruik: houder NAAM MAP (naam: letters, cijfers, punt, streepje)"
    [ ! -e "$map/houder.prive.pem" ] || envelop_stop 73 "$map bevat al een houdersleutel; overschrijven geweigerd"
    mkdir -p "$map"
    wz="$(wachtzin_nieuw "sleutelhouder-$naam" "${RTG_SLEUTEL_WACHTZIN_FILE:-}")"
    openssl req -x509 -newkey "rsa:$ENVELOP_KLASSIEK_MIN_BITS" -sha256 -nodes -days 7300 -subj "/CN=RTG sleutelhouder $naam/" \
      -keyout "$ENVELOP_WERK/h.rsa.pem" -out "$map/houder.cert.pem" >/dev/null 2>&1 || envelop_stop 70 "het klassieke houderpaar is niet te maken"
    bescherm "$ENVELOP_WERK/h.rsa.pem" "$map/houder.prive.pem" "$wz"
    nieuw_paar "$ENVELOP_KEM" "$ENVELOP_WERK/h.kem.pem" "$map/houder.kem.pub"
    bescherm "$ENVELOP_WERK/h.kem.pem" "$map/houder.kem.prive.pem" "$wz"
    printf '%s\n' "$naam" > "$map/naam"
    # Bewijs dat sleutel en wachtzin samen werken, voor de houder ermee wegloopt.
    head -c 4096 /dev/urandom > "$ENVELOP_WERK/h.in"
    envelop_verzegel_stroom "$ENVELOP_WERK/h.uit" "$map/houder.cert.pem" "$map/houder.kem.pub" 1 < "$ENVELOP_WERK/h.in" &&
      envelop_publiceer "$ENVELOP_WERK/h.uit" 1 &&
      envelop_open_delen "$ENVELOP_WERK/h.uit" 1 "$map/houder.prive.pem" "$map/houder.kem.prive.pem" "$ENVELOP_WERK/h.terug" "$wz" &&
      cmp -s "$ENVELOP_WERK/h.in" "$ENVELOP_WERK/h.terug" || envelop_stop 70 "de nieuwe houdersleutel werkt niet met zijn wachtzin"
    envelop_meld "sleutelhouder $naam: sleutelpaar gemaakt in $map"
    envelop_meld "  klassiek      $(envelop_id_cert "$map/houder.cert.pem")"
    envelop_meld "  post-quantum  $(envelop_id_publiek "$map/houder.kem.pub")"
    envelop_meld "Naar de ceremonie gaan ALLEEN: naam, houder.cert.pem en houder.kem.pub. De twee .prive.pem-bestanden blijven bij de houder, op een medium dat niet aan de back-upserver hangt."
    ;;

  ceremonie)
    uit="${1:-}"; nodig="${2:-}"
    [ -n "$uit" ] && [ -n "$nodig" ] && [ "$#" -ge 3 ] || envelop_stop 64 "gebruik: ceremonie UITMAP NODIG HOUDERMAP..."
    shift 2
    [ ! -e "$uit/sleutelmap" ] && [ ! -e "$uit/wortel" ] || envelop_stop 73 "$uit bevat al een ceremonie; overschrijven geweigerd"
    mkdir -p "$uit/sleutelmap/sleutels" "$uit/sleutelmap/pakketten" "$uit/wortel"
    W_WZ="$(wachtzin_nieuw wortel "${RTG_WORTEL_WACHTZIN_FILE:-}")"
    nieuw_paar "$ENVELOP_ED_ALG" "$ENVELOP_WERK/w.ed.pem" "$uit/sleutelmap/wortel.ed25519.pub"
    nieuw_paar SLH-DSA-SHA2-256s "$ENVELOP_WERK/w.pq.pem" "$uit/sleutelmap/wortel.slhdsa256s.pub"
    W_ED="$uit/wortel/wortel.ed25519.prive.pem"; W_PQ="$uit/wortel/wortel.slhdsa256s.prive.pem"
    bescherm "$ENVELOP_WERK/w.ed.pem" "$W_ED" "$W_WZ"
    bescherm "$ENVELOP_WERK/w.pq.pem" "$W_PQ" "$W_WZ"
    WORTEL_IDS="$(envelop_id_publiek "$uit/sleutelmap/wortel.ed25519.pub"):$(envelop_id_publiek "$uit/sleutelmap/wortel.slhdsa256s.pub")"
    nieuwe_tekensleutels "$uit/sleutelmap" "$uit"
    nieuwe_envelop "$uit/sleutelmap" "$uit" "$nodig" "$@"
    cat "$ENVELOP_WERK/regels.envelop" "$ENVELOP_WERK/regels.teken" "$ENVELOP_WERK/regels.houders" > "$ENVELOP_WERK/regels"
    teken_register "$uit/sleutelmap" 1 "$ENVELOP_WERK/regels"
    sluit_af "$uit"
    envelop_meld "ceremonie klaar in $uit"
    envelop_meld "  sleutelmap/                 publiek; naar de back-upserver (RTG_BACKUP_KEYS_HOST_DIR) en in de herstelkit"
    envelop_meld "  teken/                      naar de back-upserver (RTG_BACKUP_SIGN_HOST_DIR), nergens anders"
    envelop_meld "  backup_public_cert.pem      naar de back-upserver (RTG_BACKUP_PUBLIC_CERT_FILE)"
    envelop_meld "  wortel/                     OFFLINE bij de eigenaar; komt nooit op de back-upserver"
    envelop_meld "  VERTROUWENSKAART.txt        afdrukken en gescheiden bewaren; RTG_BACKUP_ROOT_IDS staat erop"
    envelop_meld "De privesleutels van de envelop bestaan nu alleen nog verzegeld naar de sleutelhouders."
    envelop_meld "DOE NU, voor de eerste back-up: proef-pakket $uit/sleutelmap <map met de media van $nodig houders>"
    ;;

  proef-pakket)
    [ "$#" -eq 2 ] || envelop_stop 64 "gebruik: proef-pakket SLEUTELMAP HOUDERSMAP"
    proef_pakket "$1" "$2"
    envelop_meld "elk sleutelpakket gaat open met de aanwezige houders; de back-ups zijn te herstellen"
    ;;

  roteer-teken)
    [ "$#" -eq 3 ] || envelop_stop 64 "gebruik: roteer-teken UITMAP SLEUTELMAP WORTELMAP"
    uit="$1"
    laad_wortel "$3" "$2"
    kopie_sleutelmap "$2" "$uit"
    nu="$(envelop_nu)"
    register_regels "$uit/sleutelmap" | fase_uit teken-klassiek "$nu" | fase_uit teken-postquantum "$nu" > "$ENVELOP_WERK/regels.oud"
    nieuwe_tekensleutels "$uit/sleutelmap" "$uit"
    cat "$ENVELOP_WERK/regels.oud" "$ENVELOP_WERK/regels.teken" > "$ENVELOP_WERK/regels"
    teken_register "$uit/sleutelmap" "$(($(envelop_veld "$2/sleutelregister" volgnummer) + 1))" "$ENVELOP_WERK/regels"
    sluit_af "$uit"
    envelop_meld "nieuwe ondertekensleutels in $uit/teken; register $ENVELOP_REGISTER_NR. Zet sleutelmap en teken samen op de back-upserver. Oude sets blijven geldig onder de uitgefaseerde sleutel."
    ;;

  roteer-envelop)
    [ "$#" -ge 5 ] || envelop_stop 64 "gebruik: roteer-envelop UITMAP SLEUTELMAP WORTELMAP NODIG HOUDERMAP..."
    uit="$1"; bron="$2"; nodig="$4"
    laad_wortel "$3" "$bron"
    shift 4
    kopie_sleutelmap "$bron" "$uit"
    nu="$(envelop_nu)"
    register_regels "$uit/sleutelmap" | fase_uit envelop-klassiek "$nu" | fase_uit envelop-postquantum "$nu" |
      fase_uit houder-klassiek "$nu" | fase_uit houder-postquantum "$nu" > "$ENVELOP_WERK/regels.oud"
    nieuwe_envelop "$uit/sleutelmap" "$uit" "$nodig" "$@"
    cat "$ENVELOP_WERK/regels.oud" "$ENVELOP_WERK/regels.envelop" "$ENVELOP_WERK/regels.houders" > "$ENVELOP_WERK/regels"
    teken_register "$uit/sleutelmap" "$(($(envelop_veld "$bron/sleutelregister" volgnummer) + 1))" "$ENVELOP_WERK/regels"
    sluit_af "$uit"
    envelop_meld "nieuwe envelopsleutels; register $ENVELOP_REGISTER_NR. Het oude sleutelpakket blijft in de sleutelmap: elke oude set blijft te openen door de houders van toen."
    envelop_meld "DOE NU: proef-pakket $uit/sleutelmap <map met de media van de houders>"
    ;;

  herverpak)
    [ "$#" -ge 6 ] || envelop_stop 64 "gebruik: herverpak UITMAP SLEUTELMAP WORTELMAP HOUDERSMAP NODIG HOUDERMAP..."
    uit="$1"; bron="$2"; aanwezig="$4"; nodig="$5"
    laad_wortel "$3" "$bron"
    shift 5
    kopie_sleutelmap "$bron" "$uit"
    nu="$(envelop_nu)"
    for map in "$bron"/pakketten/*/; do
      [ -r "${map}pakket" ] || continue
      kem="$(basename "$map")"
      rm -rf "$ENVELOP_WERK/oud"
      envelop_pakket_open "${map%/}" "$aanwezig" "$ENVELOP_WERK/oud" || envelop_stop 78 "pakket $kem: $ENVELOP_REDEN"
      klassiek="$(envelop_veld "${map}pakket" envelop-klassiek)"
      rm -rf "$uit/sleutelmap/pakketten/$kem"
      envelop_pakket_maak "$uit/sleutelmap/pakketten/$kem" "$nodig" "$ENVELOP_WERK/oud/envelop.prive.pem" "$ENVELOP_WERK/oud/envelop.kem.prive.pem" \
        "$klassiek" "$kem" "$@" || pakket_mislukt
      envelop_wis "$ENVELOP_WERK/oud/envelop.prive.pem" "$ENVELOP_WERK/oud/envelop.kem.prive.pem"
    done
    register_regels "$uit/sleutelmap" | grep -v '^pakket=' | fase_uit houder-klassiek "$nu" | fase_uit houder-postquantum "$nu" > "$ENVELOP_WERK/regels.oud"
    for map in "$uit"/sleutelmap/pakketten/*/; do
      [ -r "${map}pakket" ] || continue
      printf 'pakket=%s nodig-%s-van-%s\n' "$(basename "$map")" "$nodig" "$#"
    done > "$ENVELOP_WERK/regels.pakket"
    houder_regels "$nu" "$@" > "$ENVELOP_WERK/regels.houders"
    cat "$ENVELOP_WERK/regels.oud" "$ENVELOP_WERK/regels.pakket" "$ENVELOP_WERK/regels.houders" > "$ENVELOP_WERK/regels"
    teken_register "$uit/sleutelmap" "$(($(envelop_veld "$bron/sleutelregister" volgnummer) + 1))" "$ENVELOP_WERK/regels"
    sluit_af "$uit"
    envelop_meld "elk sleutelpakket is opnieuw verzegeld naar de nieuwe houders; register $ENVELOP_REGISTER_NR"
    envelop_meld "DOE NU: proef-pakket $uit/sleutelmap <map met de media van de nieuwe houders>"
    ;;

  trek-in)
    [ "$#" -eq 4 ] || envelop_stop 64 "gebruik: trek-in ID UITMAP SLEUTELMAP WORTELMAP"
    id="$1"; uit="$2"
    envelop_is_hex64 "$id" || envelop_stop 64 "ID moet het volledige sleutel-ID zijn (64 hextekens)"
    laad_wortel "$4" "$3"
    grep -q "^sleutel=[a-z-]* [A-Za-z0-9-]* $id " "$3/sleutelregister" || envelop_stop 66 "sleutel $id staat niet in het register"
    kopie_sleutelmap "$3" "$uit"
    register_regels "$uit/sleutelmap" | awk -v id="$id" '
      index($0, "sleutel=") == 1 { n = split(substr($0, 9), f, " ")
        if (f[3] == id) { f[4] = "ingetrokken"; regel = "sleutel=" f[1]; for (i = 2; i <= n; i++) regel = regel " " f[i]; print regel; next } }
      { print }' > "$ENVELOP_WERK/regels"
    teken_register "$uit/sleutelmap" "$(($(envelop_veld "$3/sleutelregister" volgnummer) + 1))" "$ENVELOP_WERK/regels"
    sluit_af "$uit"
    envelop_meld "sleutel $(printf '%s' "$id" | cut -c1-16) is ingetrokken; register $ENVELOP_REGISTER_NR"
    envelop_meld "VERVANG DE VERTROUWENSKAART: het minimale registernummer is nu $ENVELOP_REGISTER_NR. Een ouder register, waarin deze sleutel nog meedoet, wordt daarna overal geweigerd."
    ;;

  sleutelset-open)
    [ "$#" -eq 3 ] || envelop_stop 64 "gebruik: sleutelset-open SLEUTELSET HOUDERSMAP UITMAP"
    uit="$3"
    [ -n "${RTG_BACKUP_ROOT_IDS:-}" ] || envelop_stop 78 "RTG_BACKUP_ROOT_IDS ontbreekt: neem de twee wortel-ID's over van de vertrouwenskaart"
    mkdir -p "$uit"
    [ -z "$(ls -A "$uit")" ] || envelop_stop 73 "$uit is niet leeg; overschrijven geweigerd"
    envelop_controleer_sleutelset "$1" || envelop_stop 65 "de sleutelset is afgekeurd: $ENVELOP_REDEN"
    envelop_pakket_open "$ENVELOP_SLEUTELMAP/pakketten/$ENVELOP_ONTVANGER_PQ" "$2" "$ENVELOP_WERK/sleutels" || envelop_stop 78 "$ENVELOP_REDEN"
    envelop_sleutelset_uitpakken "$1" "$ENVELOP_WERK/sleutels/envelop.prive.pem" "$ENVELOP_WERK/sleutels/envelop.kem.prive.pem" '' "$uit" ||
      envelop_stop 65 "$ENVELOP_REDEN"
    chmod -R go-rwx "$uit" 2>/dev/null || true
    envelop_meld "de sleutelset van $ENVELOP_SLEUTELSET_STEMPEL is geopend door $ENVELOP_HOUDERS en staat onversleuteld in $uit"
    envelop_meld "  server/env.productie      hoort als .env.productie op de nieuwe server"
    envelop_meld "  server/live.env           hoort als deploy/live.env"
    envelop_meld "  server/<overige namen>    horen onder .rtg-secrets/"
    envelop_meld "  app/                      zet het herstel zelf op zijn plek (RTG_RESTORE_SLEUTELSET_DIR)"
    envelop_meld "Verwijder $uit zodra de bestanden op hun plek staan."
    ;;

  teken-kit)
    [ "$#" -eq 2 ] || envelop_stop 64 "gebruik: teken-kit KITMAP WORTELMAP"
    [ -r "$1/KIT.manifest" ] || envelop_stop 66 "$1/KIT.manifest ontbreekt"
    envelop_stuk_vorm "$1/KIT.manifest" "$ENVELOP_KIT_KOP" 512 || envelop_stop 65 "KIT.manifest heeft een onbekende vorm"
    laad_wortel "$2" "$1/sleutelmap"
    envelop_teken wortel "$1/KIT.manifest" "$W_ED" "$W_PQ" "$W_WZ" || envelop_stop 70 "de wortel kan de kit niet ondertekenen"
    envelop_getekend wortel "$1/KIT.manifest" "$1/sleutelmap/wortel.ed25519.pub" "$1/sleutelmap/wortel.slhdsa256s.pub" ||
      envelop_stop 70 "de handtekeningen onder de kit kloppen niet"
    # Een kit is openbaar en wordt gelezen door iemand die wij niet kennen.
    chmod 0644 "$1/KIT.manifest.sig.ed25519" "$1/KIT.manifest.sig.slhdsa256s"
    envelop_meld "de herstelkit is ondertekend door de wortel (Ed25519 + SLH-DSA-SHA2-256s)"
    ;;

  kaart)
    [ "$#" -eq 1 ] && [ -r "$1/sleutelregister" ] || envelop_stop 64 "gebruik: kaart SLEUTELMAP"
    envelop_waarschuw "dit is een afdruk van wat IN deze sleutelmap staat. Vergelijk hem met de kaart die u apart bewaart; vertrouw hem niet omdat hij hier staat."
    kaart "$1"
    ;;
esac
