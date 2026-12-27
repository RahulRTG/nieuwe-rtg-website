#!/bin/sh
# De controle die GEEN privesleutel vraagt. Iedereen met de back-ups, de
# vertrouwenskaart en dit script kan nagaan of een set echt en ongeschonden is:
# de back-upserver zelf, een auditor, of iemand die jaren later een off-site
# kopie in handen krijgt. Ontsleutelen kan hiermee niet.
#
#   zelftest             de envelop werkt met deze OpenSSL (ook bij de bouw van het image)
#   sets [MAP]           elke set onder MAP (standaard /backups); ook een off-site
#                        plek, waar elke set een eigen map heeft
#   set STEMPEL [MAP]    een set; MAP mag ook een off-site setmap zijn
#   keten [MAP]          de keten van ondertekende bewijsstukken onder MAP/uitvoeringen
#   sleutelmap [MAP]     het sleutelregister tegen de wortel-ID's, met een overzicht
#   sleutelset MAP       een sleutelset: echt, ongeschonden, en wat erin zit (niet de inhoud)
#   kit KITMAP           een herstelkit: handtekeningen van de wortel en elke byte
#   stand                gezondheid van de sidecar (voor de healthcheck)
#
# De wortel-ID's komen van de vertrouwenskaart en staan in RTG_BACKUP_ROOT_IDS.
# De sleutelmap komt uit RTG_BACKUP_KEYS_DIR, of anders uit de momentopname die
# elke set zelf meedraagt.
set -eu
umask 077

: "${RTG_BACKUP_KEYS_DIR:=}"
: "${RTG_BACKUP_ROOT_IDS:=}"
: "${RTG_BACKUP_REGISTER_MIN:=0}"
: "${RTG_BACKUP_VERIFY:=volledig}"
: "${RTG_BACKUP_STATUS_FILE:=/backups/rtg-backup.stand}"

ENVELOP_ROL=controle
HIER="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
if [ -r "$HIER/rtg-backup-envelop" ]; then . "$HIER/rtg-backup-envelop"
elif [ -r "$HIER/backup-envelop.sh" ]; then . "$HIER/backup-envelop.sh"
else echo "[controle] de envelop-bibliotheek ontbreekt naast dit script" >&2; exit 69
fi
trap envelop_ruim_op EXIT
trap 'exit 143' HUP INT TERM

sub="${1:-}"
[ -n "$sub" ] || { awk 'NR > 1 { if (!/^#/) exit; sub(/^# ?/, ""); print }' "$0"; exit 64; }
shift

voorbereiden() {
  envelop_openssl_poort soepel
  envelop_werkmap soepel
  [ -n "$RTG_BACKUP_ROOT_IDS" ] ||
    envelop_stop 78 "RTG_BACKUP_ROOT_IDS ontbreekt: neem de twee wortel-ID's over van de vertrouwenskaart. Zonder die kaart valt er niets te controleren."
}

stempels_in() {
  { ls "$1" 2>/dev/null; ls "$1/postgres" 2>/dev/null; ls "$1/app" 2>/dev/null; ls "$1/geld" 2>/dev/null; } |
    sed -n 's/^\([0-9]\{8\}T[0-9]\{6\}Z\)\..*$/\1/p' | sort -u
}

keur_set() {
  ENVELOP_INGETROKKEN=0
  if envelop_register_laad "$1/sleutels/$2.sleutels.tar" && envelop_controleer_set "$1" "$2" "$RTG_BACKUP_VERIFY"; then
    echo "[controle] goed       $2  (register $ENVELOP_REGISTER_NR; database $ENVELOP_DB_DELEN delen, app $ENVELOP_APP_DELEN delen, grootboek $(if [ "$ENVELOP_GELD_DELEN" -gt 0 ]; then echo "$ENVELOP_GELD_GENESIS"; else echo ontbreekt; fi))"
    return 0
  fi
  if [ "$ENVELOP_INGETROKKEN" = 1 ]; then
    echo "[controle] INGETROKKEN  $2  $ENVELOP_REDEN; deze set wordt bij herstel geweigerd" >&2
    return 2
  fi
  echo "[controle] AFGEKEURD  $2  $ENVELOP_REDEN" >&2
  return 1
}

case "$sub" in
  zelftest)
    envelop_openssl_poort strikt
    envelop_werkmap soepel
    envelop_zelftest
    echo "[controle] zelftest geslaagd: hybride envelop $ENVELOP_SUITE met OpenSSL $ENVELOP_OPENSSL"
    ;;

  set)
    [ "$#" -ge 1 ] || envelop_stop 64 "gebruik: set STEMPEL [MAP]"
    voorbereiden
    keur_set "${2:-/backups}" "$1" || exit 65
    ;;

  sets)
    voorbereiden
    basis="${1:-/backups}"; goed=0; fout=0; oud=0; ingetrokken=0
    echt_register=''; true > "$ENVELOP_WERK/ongetekend"
    for map in "$basis" "$basis"/[0-9]*T[0-9]*Z; do
      [ -d "$map" ] || continue
      if [ "$map" != "$basis" ] && [ ! -e "$map/.complete" ]; then
        echo "[controle] NIET AF    $(basename "$map")  deze kopie is nooit afgemaakt"; continue
      fi
      for s in $(stempels_in "$map"); do
        if [ -r "$map/$s.manifest" ]; then
          rc=0; keur_set "$map" "$s" || rc=$?
          case "$rc" in 0) goed=$((goed + 1)) ;; 2) ingetrokken=$((ingetrokken + 1)) ;; *) fout=$((fout + 1)) ;; esac
          if [ "$rc" -eq 0 ]; then cat "$ENVELOP_REGISTER" > "$ENVELOP_WERK/echt-register"; echt_register="$ENVELOP_WERK/echt-register"; fi
        elif [ -r "$map/$s.sha256" ]; then
          oud=$((oud + 1)); printf '%s\n' "$s" >> "$ENVELOP_WERK/ongetekend"
          envelop_som_klopt "$map" "$s.sha256" || { fout=$((fout + 1)); echo "[controle] AFGEKEURD  $s  $ENVELOP_REDEN" >&2; }
        fi
      done
    done
    # Pas aan het eind: wanneer de ceremonie was, zegt het register van een echte
    # set, of anders de sleutelmap die is meegegeven.
    if [ -z "$echt_register" ] && [ -n "$RTG_BACKUP_KEYS_DIR" ] &&
       envelop_register_vertrouwd "$RTG_BACKUP_KEYS_DIR" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN"; then echt_register="$ENVELOP_REGISTER"; fi
    ENVELOP_REGISTER="$echt_register"
    for s in $(sort -u "$ENVELOP_WERK/ongetekend"); do
      if envelop_ongetekend_verdacht "$s"; then echo "[controle] VERDACHT   $s  hij $ENVELOP_VERDACHT" >&2
      else echo "[controle] zonder handtekening  $s  (van voor de hybride envelop; alleen de controlesom is na te gaan)"; fi
    done
    echo "[controle] $goed goed, $oud zonder handtekening, $ingetrokken onder een ingetrokken sleutel, $fout afgekeurd"
    [ "$fout" -eq 0 ] || exit 65
    [ $((goed + oud + ingetrokken)) -gt 0 ] || envelop_stop 66 "er is geen enkele set gevonden onder $basis"
    ;;

  keten)
    voorbereiden
    map="${1:-/backups}"
    # Zonder opgegeven sleutelmap: het nieuwste register dat onder MAP ligt.
    nieuwste="$(stempels_in "$map" | tail -n 1)"
    [ -n "$RTG_BACKUP_KEYS_DIR$nieuwste" ] || envelop_stop 66 "er is geen set onder $map om een sleutelregister uit te nemen; geef RTG_BACKUP_KEYS_DIR op"
    envelop_register_laad "$map/sleutels/$nieuwste.sleutels.tar" || envelop_stop 65 "$ENVELOP_REDEN"
    envelop_controleer_keten "$map" || envelop_stop 65 "$ENVELOP_REDEN"
    echo "[controle] de keten van $ENVELOP_STUKKEN bewijsstukken is heel en elk stuk is echt (het logboek van de back-upserver, register $ENVELOP_REGISTER_NR)"
    # Pas na de controle van de hele keten: dan is dit wat de server zelf heeft getekend.
    laatste="$(for f in "$map"/uitvoeringen/*.uitvoering; do
      [ -r "$f" ] || continue
      if [ "$(envelop_veld "$f" soort)" = backup ] && [ "$(envelop_veld "$f" uitslag)" = geslaagd ]; then envelop_veld "$f" stempel; fi
    done | sort | tail -n 1)"
    [ -z "$laatste" ] || echo "[controle] laatste geslaagde back-up volgens dat logboek: $laatste"
    ;;

  sleutelmap)
    voorbereiden
    map="${1:-$RTG_BACKUP_KEYS_DIR}"
    [ -n "$map" ] && [ -d "$map" ] || envelop_stop 64 "gebruik: sleutelmap MAP (of zet RTG_BACKUP_KEYS_DIR)"
    envelop_register_vertrouwd "$map" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN" || envelop_stop 65 "$ENVELOP_REDEN"
    if grep -rlq 'PRIVATE KEY' "$map" 2>/dev/null; then envelop_stop 65 "de sleutelmap bevat een privesleutel; daar hoort alleen publiek materiaal"; fi
    echo "[controle] het sleutelregister is echt: volgnummer $ENVELOP_REGISTER_NR, ondertekend door de wortel van de vertrouwenskaart (Ed25519 + SLH-DSA-SHA2-256s)"
    grep -E '^(sleutel|pakket)=' "$map/sleutelregister" | sed 's/^/[controle]   /'
    for pakket in "$map"/pakketten/*/pakket; do
      [ -r "$pakket" ] || continue
      echo "[controle] sleutelpakket $(basename "$(dirname "$pakket")" | cut -c1-16): $(envelop_veld "$pakket" nodig) van $(envelop_veld "$pakket" aantal) sleutelhouders nodig"
    done
    ;;

  sleutelset)
    [ "$#" -eq 1 ] && [ -d "$1" ] || envelop_stop 64 "gebruik: sleutelset MAP"
    voorbereiden
    envelop_controleer_sleutelset "$1" || envelop_stop 65 "de sleutelset is afgekeurd: $ENVELOP_REDEN"
    echo "[controle] de sleutelset van $ENVELOP_SLEUTELSET_STEMPEL is echt en ongeschonden (register $ENVELOP_REGISTER_NR); erin zitten:"
    sed -n 's/^inhoud=/[controle]   /p' "$1/sleutelset.manifest"
    ;;

  kit)
    [ "$#" -eq 1 ] && [ -d "$1" ] || envelop_stop 64 "gebruik: kit KITMAP"
    voorbereiden
    kit="$1"; m="$kit/KIT.manifest"
    envelop_stuk_vorm "$m" "$ENVELOP_KIT_KOP" 512 || envelop_stop 65 "KIT.manifest ontbreekt of heeft een onbekende vorm"
    ed="${RTG_BACKUP_ROOT_IDS%%:*}"; pq="${RTG_BACKUP_ROOT_IDS#*:}"
    [ -r "$kit/sleutelmap/wortel.ed25519.pub" ] && [ -r "$kit/sleutelmap/wortel.slhdsa256s.pub" ] ||
      envelop_stop 65 "de kit mist de publieke wortelsleutels"
    [ "$(envelop_id_publiek "$kit/sleutelmap/wortel.ed25519.pub")" = "$ed" ] &&
      [ "$(envelop_id_publiek "$kit/sleutelmap/wortel.slhdsa256s.pub")" = "$pq" ] ||
      envelop_stop 65 "de wortelsleutels in deze kit zijn NIET de sleutels van de vertrouwenskaart; gebruik deze kit niet"
    envelop_getekend wortel "$m" "$kit/sleutelmap/wortel.ed25519.pub" "$kit/sleutelmap/wortel.slhdsa256s.pub" ||
      envelop_stop 65 "de handtekeningen onder KIT.manifest kloppen niet (Ed25519 en SLH-DSA moeten beide kloppen); gebruik deze kit niet"
    sed -n 's/^bestand=\([0-9a-f]\{64\}\) \(.*\)$/\1  \2/p' "$m" > "$ENVELOP_WERK/kit.lijst"
    [ -s "$ENVELOP_WERK/kit.lijst" ] || envelop_stop 65 "KIT.manifest noemt geen bestanden"
    if grep -Eq '  (/|.*\.\.)' "$ENVELOP_WERK/kit.lijst"; then envelop_stop 65 "KIT.manifest noemt een pad buiten de kit"; fi
    envelop_som_klopt "$kit" "$ENVELOP_WERK/kit.lijst" || envelop_stop 65 "$ENVELOP_REDEN; gebruik deze kit niet"
    # Wat niet in het manifest staat, is door niemand ondertekend.
    sed 's/^[0-9a-f]\{64\}  //' "$ENVELOP_WERK/kit.lijst" > "$ENVELOP_WERK/kit.namen"
    printf '%s\n' KIT.manifest KIT.manifest.sig.ed25519 KIT.manifest.sig.slhdsa256s >> "$ENVELOP_WERK/kit.namen"
    vreemd="$(cd "$kit" && find . -type f | sed 's|^\./||' | grep -vxF -f "$ENVELOP_WERK/kit.namen" | sed -n 1p || true)"
    [ -z "$vreemd" ] || envelop_stop 65 "de kit bevat een bestand dat niet in het ondertekende manifest staat: $vreemd"
    if find "$kit" -type l | grep -q .; then envelop_stop 65 "de kit bevat een koppeling; alleen gewone bestanden horen erin"; fi
    envelop_register_vertrouwd "$kit/sleutelmap" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN" || envelop_stop 65 "$ENVELOP_REDEN"
    echo "[controle] de herstelkit is echt: versie $(envelop_veld "$m" kit), ondertekend door de wortel van de vertrouwenskaart (Ed25519 + SLH-DSA-SHA2-256s), $(wc -l < "$ENVELOP_WERK/kit.lijst" | tr -d ' ') bestanden gecontroleerd, register $ENVELOP_REGISTER_NR"
    ;;

  stand)
    f="$RTG_BACKUP_STATUS_FILE"
    [ -r "$f" ] || { echo "[controle] er is nog geen stand van de back-upsidecar"; exit 1; }
    envelop_stuk_vorm "$f" "$ENVELOP_STAND_KOP" 32 || { echo "[controle] de stand heeft een onbekende vorm"; exit 1; }
    uitslag="$(envelop_veld "$f" laatste-uitslag)" || uitslag='onbekend'
    laatste="$(envelop_veld "$f" laatste-geslaagd)" || laatste='-'
    if [ "$uitslag" != geslaagd ]; then
      echo "[controle] laatste ronde: $uitslag -- $(envelop_veld "$f" reden || true)"
      exit 1
    fi
    envelop_is_stempel "$laatste" || { echo "[controle] er is nog geen geslaagde set"; exit 1; }
    # De grens is het afgesproken maximale gegevensverlies (RPO). De sidecar
    # schrijft hem in zijn stand, zodat de healthcheck en de app hetzelfde
    # oordeel vellen; RTG_BACKUP_RPO_SECONDS is er om een andere vraag te stellen.
    rpo="${RTG_BACKUP_RPO_SECONDS:-$(envelop_veld "$f" grens || true)}"
    case "$rpo" in ''|*[!0-9]*) echo "[controle] de stand noemt geen afgesproken grens"; exit 1 ;; esac
    toen="$(envelop_stempel_seconden "$laatste")" || toen=0
    leeftijd=$(($(date -u +%s) - toen))
    if [ "$leeftijd" -gt "$rpo" ]; then
      echo "[controle] de laatste goede set ($laatste) is $leeftijd seconden oud; afgesproken is hoogstens $rpo"
      exit 1
    fi
    # En de bestanden van de app in die set: een verse set met oude uploads houdt de
    # afspraak ook niet. "-" is: de app leverde nog niets aan.
    app_van="$(envelop_veld "$f" app-van || true)"
    if envelop_is_stempel "$app_van"; then
      app_oud=$(($(date -u +%s) - $(envelop_stempel_seconden "$app_van")))
      if [ "$app_oud" -gt "$rpo" ]; then
        echo "[controle] de bestanden van de app in de laatste set zijn $app_oud seconden oud; afgesproken is hoogstens $rpo"
        exit 1
      fi
    fi
    echo "[controle] goed: laatste set $laatste, $leeftijd seconden oud (grens $rpo)"
    ;;

  *)
    envelop_stop 64 "onbekende opdracht '$sub'; zie de kop van dit script"
    ;;
esac
