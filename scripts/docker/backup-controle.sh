#!/bin/sh
# De controle die GEEN privesleutel vraagt. Iedereen met de back-ups, de
# vertrouwenskaart en dit script kan nagaan of een set echt en ongeschonden is:
# de back-upserver zelf, een auditor, of iemand die jaren later een off-site
# kopie in handen krijgt. Ontsleutelen kan hiermee niet.
#
#   zelftest             de envelop werkt met deze OpenSSL (ook bij de bouw van het image)
#   sets [MAP]           elke set onder MAP (standaard /backups)
#   set STEMPEL [MAP]    een set; MAP mag ook een off-site setmap zijn
#   keten [MAP]          de keten van ondertekende bewijsstukken onder MAP/uitvoeringen
#   sleutelmap [MAP]     het sleutelregister tegen de wortel-ID's, met een overzicht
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
[ -n "$sub" ] || { sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 64; }
shift

voorbereiden() {
  envelop_openssl_poort soepel
  envelop_werkmap soepel
  [ -n "$RTG_BACKUP_ROOT_IDS" ] ||
    envelop_stop 78 "RTG_BACKUP_ROOT_IDS ontbreekt: neem de twee wortel-ID's over van de vertrouwenskaart. Zonder die kaart valt er niets te controleren."
}

# Het register dat bij een set hoort: de opgegeven sleutelmap, of de
# momentopname in de set zelf. In beide gevallen telt alleen wat de wortel van
# de vertrouwenskaart heeft ondertekend.
register_voor() {
  if [ -n "$RTG_BACKUP_KEYS_DIR" ]; then
    envelop_register_vertrouwd "$RTG_BACKUP_KEYS_DIR" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN"
    return
  fi
  rm -rf "$ENVELOP_WERK/sleutelmap"
  if ! envelop_sleutelmap_uit_tar "$1/sleutels/$2.sleutels.tar" "$ENVELOP_WERK/sleutelmap"; then
    ENVELOP_REDEN="de momentopname van de sleutelmap in set $2 ontbreekt of bevat iets onverwachts"
    return 1
  fi
  envelop_register_vertrouwd "$ENVELOP_WERK/sleutelmap" "$RTG_BACKUP_ROOT_IDS" "$RTG_BACKUP_REGISTER_MIN"
}

stempels_in() {
  { ls "$1" 2>/dev/null; ls "$1/postgres" 2>/dev/null; ls "$1/app" 2>/dev/null; } |
    sed -n 's/^\([0-9]\{8\}T[0-9]\{6\}Z\)\..*$/\1/p' | sort -u
}

keur_set() {
  ENVELOP_INGETROKKEN=0
  if register_voor "$1" "$2" && envelop_controleer_set "$1" "$2" "$RTG_BACKUP_VERIFY"; then
    echo "[controle] goed       $2  (register $ENVELOP_REGISTER_NR; database $ENVELOP_DB_DELEN delen, app $ENVELOP_APP_DELEN delen)"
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
    map="${1:-/backups}"; goed=0; fout=0; oud=0; ingetrokken=0
    for s in $(stempels_in "$map"); do
      if [ -r "$map/$s.manifest" ]; then
        rc=0; keur_set "$map" "$s" || rc=$?
        case "$rc" in 0) goed=$((goed + 1)) ;; 2) ingetrokken=$((ingetrokken + 1)) ;; *) fout=$((fout + 1)) ;; esac
      elif [ -r "$map/$s.sha256" ]; then
        oud=$((oud + 1))
        echo "[controle] zonder handtekening  $s  (set van voor de hybride envelop; alleen de controlesom is na te gaan)"
        if ! (cd "$map" && sha256sum -c "$s.sha256" >/dev/null 2>&1); then
          fout=$((fout + 1)); echo "[controle] AFGEKEURD  $s  een bestand ontbreekt of wijkt af van de controlesom" >&2
        fi
      fi
    done
    echo "[controle] $goed goed, $oud zonder handtekening, $ingetrokken onder een ingetrokken sleutel, $fout afgekeurd"
    [ "$fout" -eq 0 ] || exit 65
    [ $((goed + oud + ingetrokken)) -gt 0 ] || envelop_stop 66 "er is geen enkele set gevonden onder $map"
    ;;

  keten)
    voorbereiden
    map="${1:-/backups}"
    if [ -n "$RTG_BACKUP_KEYS_DIR" ]; then
      register_voor "$map" - || envelop_stop 65 "$ENVELOP_REDEN"
    else
      # Zonder opgegeven sleutelmap: het nieuwste register dat onder MAP ligt.
      nieuwste="$(stempels_in "$map" | tail -n 1)"
      [ -n "$nieuwste" ] || envelop_stop 66 "er is geen set onder $map om een sleutelregister uit te nemen; geef RTG_BACKUP_KEYS_DIR op"
      register_voor "$map" "$nieuwste" || envelop_stop 65 "$ENVELOP_REDEN"
    fi
    envelop_controleer_keten "$map" || envelop_stop 65 "$ENVELOP_REDEN"
    echo "[controle] de keten van $ENVELOP_STUKKEN bewijsstukken is heel en elk stuk is echt (register $ENVELOP_REGISTER_NR)"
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
    (cd "$kit" && sha256sum -c "$ENVELOP_WERK/kit.lijst" >/dev/null 2>&1) ||
      envelop_stop 65 "een bestand van de kit ontbreekt of wijkt af van het ondertekende manifest; gebruik deze kit niet"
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
    interval="$(envelop_veld "$f" interval)" || interval=86400
    case "$interval" in ''|*[!0-9]*) interval=86400 ;; esac
    if [ "$uitslag" != geslaagd ]; then
      echo "[controle] laatste ronde: $uitslag -- $(envelop_veld "$f" reden || true)"
      exit 1
    fi
    envelop_is_stempel "$laatste" || { echo "[controle] er is nog geen geslaagde set"; exit 1; }
    # De grens is het afgesproken maximale gegevensverlies (RPO): het interval
    # plus een uur speling, tenzij RTG_BACKUP_RPO_SECONDS iets anders zegt.
    rpo="${RTG_BACKUP_RPO_SECONDS:-$((interval + 3600))}"
    case "$rpo" in ''|*[!0-9]*) rpo=$((interval + 3600)) ;; esac
    toen="$(envelop_stempel_seconden "$laatste")" || toen=0
    leeftijd=$(($(date -u +%s) - toen))
    if [ "$leeftijd" -gt "$rpo" ]; then
      echo "[controle] de laatste goede set ($laatste) is $leeftijd seconden oud; afgesproken is hoogstens $rpo"
      exit 1
    fi
    echo "[controle] goed: laatste set $laatste, $leeftijd seconden oud (grens $rpo)"
    ;;

  *)
    envelop_stop 64 "onbekende opdracht '$sub'; zie de kop van dit script"
    ;;
esac
