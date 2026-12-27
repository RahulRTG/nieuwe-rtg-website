#!/bin/sh
# Herhaalbare live-uitrol voor één Linux-host. Keurt en gebruikt uitsluitend
# een immutable CI-image, bewaart het huidige image als rollback en zet dat terug
# als de nieuwe app niet binnen de deadline ready wordt.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
LIVE_ENV="${RTG_LIVE_ENV_FILE:-$ROOT/deploy/live.env}"
STATE="$ROOT/.rtg-live-release"
ROLLBACK_STATE="$ROOT/.rtg-live-rollback"
COMPOSE="docker compose --env-file $LIVE_ENV -f $ROOT/docker-compose.yml -f $ROOT/docker-compose.live.yml"

gebruik() {
  echo "Gebruik: scripts/docker/live.sh check|deploy|owner|golive|status|probe|backup|rollback sha256:<digest>|restore <timestamp>|herstelproef <timestamp>|sleutelset <absolute lege map>|stop-app|start-app|beheer <kluisbeheer|opslagsleutel|sessiesleutel|bearercode-herseal> [opties]"
}
# De omgeving waarvoor de artefactketen (scripts/artefactketen.js) een besluit draagt.
OMGEVING="${RTG_OMGEVING:-productie}"
case "$OMGEVING" in staging|pilot|productie) ;; *) echo "[live] RTG_OMGEVING moet staging, pilot of productie zijn" >&2; exit 78;; esac

[ -r "$LIVE_ENV" ] || {
  echo "[live] $LIVE_ENV ontbreekt; kopieer deploy/live.env.example en vul de externe back-upmap in" >&2
  exit 78
}

# De waarde komt uit een door onszelf beheerd bestand met alleen KEY=value;
# geen shell-evaluatie en geen `source` van configuratie.
lees() {
  sleutel="$1"
  awk -F= -v k="$sleutel" '$1 == k { sub(/^[^=]*=/, ""); print; exit }' "$LIVE_ENV"
}

IMAGE="$(lees RTG_IMAGE)"
[ -n "$IMAGE" ] || IMAGE="rtg-app:live"
[ -r "$STATE" ] && IMAGE="$(sed -n '1p' "$STATE")"
BACKUP_IMAGE="rtg-backup:live"
[ -r "$STATE" ] && [ -n "$(sed -n '2p' "$STATE")" ] && BACKUP_IMAGE="$(sed -n '2p' "$STATE")"
PRODUCTIE_ENV="${RTG_ENV_FILE:-$ROOT/.env.productie}"
APP_URL="$(awk -F= '$1 == "APP_URL" { sub(/^[^=]*=/, ""); print; exit }' "$PRODUCTIE_ENV" 2>/dev/null)"

compose() {
  # shellcheck disable=SC2086 -- $COMPOSE is een vaste reeks argumenten uit ROOT.
  RTG_IMAGE="$IMAGE" RTG_APP_IMAGE="$IMAGE" RTG_BACKUP_IMAGE="$BACKUP_IMAGE" $COMPOSE "$@"
}

# Een kandidaat draait onder een afzonderlijke Compose-projectnaam. Zelfs als
# iemand later per ongeluk een kandidaatservice dezelfde naam geeft als een
# productiedienst, kan Compose daardoor nooit de live container recreëren of
# aan het live data-/queuenetwerk hangen.
KEUR_PROJECT=""
keur_compose() {
  [ -n "$KEUR_PROJECT" ] || { echo "[live] interne fout: keurproject ontbreekt" >&2; return 70; }
  RTG_IMAGE="$IMAGE" RTG_APP_IMAGE="$IMAGE" RTG_BACKUP_IMAGE="$BACKUP_IMAGE" \
    docker compose --project-name "$KEUR_PROJECT" --env-file "$LIVE_ENV" \
    -f "$ROOT/docker-compose.yml" -f "$ROOT/docker-compose.live.yml" "$@"
}

keur_opruimen() {
  if [ -n "$KEUR_PROJECT" ]; then
    keur_compose --profile release down --volumes --remove-orphans >/dev/null 2>&1 || true
  fi
  if [ -n "${RTG_KEUR_ENV_FILE:-}" ]; then rm -f "$RTG_KEUR_ENV_FILE"; fi
  if [ -n "${RTG_KEUR_MOTOR_STATE_KEY_FILE:-}" ]; then rm -f "$RTG_KEUR_MOTOR_STATE_KEY_FILE"; fi
}

wacht_ready() {
  teller=0
  while [ "$teller" -lt 60 ]; do
    # Alleen het TCP-doel is loopback. URL, Host, SNI, hostnamecontrole en de
    # publieke trustketen blijven APP_URL; een self-signed ACME-tussenstand kan
    # de release dus nooit meer gezond verklaren.
    if node "$ROOT/scripts/publieke-tls-proef.js" "$APP_URL" \
      --connect-host=127.0.0.1 --readiness-only --stil >/dev/null 2>&1; then return 0; fi
    teller=$((teller + 1))
    sleep 2
  done
  return 1
}

probe_lokaal() {
  node "$ROOT/scripts/publieke-tls-proef.js" "$APP_URL" \
    --connect-host=127.0.0.1 --stil
}

geldige_rollbackset() {
  node -e 'const r=/^sha256:[a-f0-9]{64}$/;const h=/^[a-f0-9]{64}$/;process.exit(r.test(process.argv[1])&&r.test(process.argv[2])&&h.test(process.argv[3])?0:1)' \
    "$1" "$2" "$3" &&
    docker image inspect "$1" >/dev/null 2>&1 && docker image inspect "$2" >/dev/null 2>&1 &&
    [ "$(docker run --rm --entrypoint sha256sum "$1" /app/release-bewijs.json 2>/dev/null | awk '{print $1}')" = "$3" ]
}

# Een back-upimage van voor de hybride envelop leest RTG_BACKUP_ENVELOP niet: het
# maakt zonder iets te zeggen klassieke sets, wat er ook in live.env staat.
backup_kent_hybride() {
  [ "$(lees RTG_BACKUP_ENVELOP)" = klassiek ] ||
    docker run --rm --network none --entrypoint /bin/sh "$1" -c 'test -r /usr/local/bin/rtg-backup-envelop' >/dev/null 2>&1
}

# Een instelling uit de omgeving of live.env, als absoluut hostpad. Docker leest
# een los woord zonder schuine streep als de naam van een volume.
hostpad() {
  eval "hp_pad=\"\${$1:-}\""
  [ -n "$hp_pad" ] || hp_pad="$(lees "$1")"
  [ -n "$hp_pad" ] || hp_pad="$2"
  case "$hp_pad" in ''|/*) ;; *) hp_pad="$ROOT/$hp_pad" ;; esac
  printf '%s\n' "$hp_pad"
}

# Beheer draait in het image dat live staat. Zonder uitrol is dat er niet, en dan zou
# compose er zelf een willen bouwen.
eis_release() {
  [ -r "$STATE" ] || { echo "[live] er is op deze host nog geen release uitgerold" >&2; exit 78; }
}

# Alles wat een herstel nodig heeft, VOORDAT er iets stopt.
herstel_vooraf() {
  stamp="$1"
  case "$stamp" in ????????T??????Z) ;; *) echo "[live] geef de exacte back-uptimestamp" >&2; exit 78 ;; esac
  RTG_RESTORE_ENVELOP="${RTG_RESTORE_ENVELOP:-hybride}"
  case "$RTG_RESTORE_ENVELOP" in
    hybride)
      RTG_RESTORE_HOLDERS_HOST_DIR="$(hostpad RTG_RESTORE_HOLDERS_HOST_DIR '')"
      [ -d "$RTG_RESTORE_HOLDERS_HOST_DIR" ] && ls "$RTG_RESTORE_HOLDERS_HOST_DIR" >/dev/null 2>&1 || {
        echo "[live] een hybride set gaat alleen open met genoeg sleutelhouders samen: zet RTG_RESTORE_HOLDERS_HOST_DIR op de map met hun media, een map per houder (deploy/HERSTELKIT.md)." >&2
        echo "[live] is dit een set van voor de hybride envelop, zet dan bewust RTG_RESTORE_ENVELOP=klassiek en RTG_BACKUP_PRIVATE_KEY_FILE" >&2
        exit 78
      }
      wortel="${RTG_BACKUP_ROOT_IDS:-$(lees RTG_BACKUP_ROOT_IDS)}"
      [ -n "$wortel" ] || {
        echo "[live] RTG_BACKUP_ROOT_IDS ontbreekt: neem de twee wortel-ID's over van de vertrouwenskaart, niet uit de back-up zelf" >&2
        exit 78
      }
      echo "[live] deze set telt alleen als hij van wortel $wortel is; vergelijk dat met de vertrouwenskaart op papier"
      export RTG_RESTORE_HOLDERS_HOST_DIR
      ;;
    klassiek)
      RTG_BACKUP_PRIVATE_KEY_FILE="${RTG_BACKUP_PRIVATE_KEY_FILE:-}"
      [ -r "$RTG_BACKUP_PRIVATE_KEY_FILE" ] || {
        echo "[live] sluit het offline medium aan en zet RTG_BACKUP_PRIVATE_KEY_FILE op de privésleutel" >&2
        exit 78
      }
      export RTG_BACKUP_PRIVATE_KEY_FILE
      ;;
    *) echo "[live] RTG_RESTORE_ENVELOP moet hybride of klassiek zijn" >&2; exit 78 ;;
  esac
  # Past de geopende set niet in de 512 MiB werkgeheugen van de container, dan
  # komt hij hier te staan. Tijdens het herstel is dat klaartekst op schijf.
  RTG_RESTORE_WORK_HOST_DIR="$(hostpad RTG_RESTORE_WORK_HOST_DIR '')"
  if [ -n "$RTG_RESTORE_WORK_HOST_DIR" ]; then
    [ -d "$RTG_RESTORE_WORK_HOST_DIR" ] || {
      echo "[live] RTG_RESTORE_WORK_HOST_DIR ($RTG_RESTORE_WORK_HOST_DIR) bestaat niet; maak een lege map die van uid 1000 is" >&2; exit 78;
    }
  fi
  # Alleen om te vergelijken met de laatste sleutelset. Kan het herstel hem niet
  # lezen, dan zegt het dat er niet vergeleken is.
  RTG_RESTORE_ENV_HOST_FILE="$(hostpad RTG_ENV_FILE .env.productie)"
  [ -r "$RTG_RESTORE_ENV_HOST_FILE" ] || RTG_RESTORE_ENV_HOST_FILE=''
  RTG_RESTORE_COMPOSE="$COMPOSE"
  export RTG_RESTORE_WORK_HOST_DIR RTG_RESTORE_ENV_HOST_FILE RTG_RESTORE_COMPOSE
  # Een nieuwe server heeft nog geen draaiende database; een bestaande blijft wat hij is.
  compose up -d --no-build --no-recreate --wait postgres || {
    echo "[live] PostgreSQL wordt niet gezond; er is niets gestopt en niets teruggezet" >&2; exit 70;
  }
  export RTG_RESTORE_ENVELOP
}

# herstel_draai herstel|proef BEVESTIGING
herstel_draai() {
  RTG_RESTORE_MODE="$1"; RTG_RESTORE_CONFIRM="$2"; RTG_RESTORE_STAMP="$stamp"
  export RTG_RESTORE_MODE RTG_RESTORE_CONFIRM RTG_RESTORE_STAMP
  compose --profile ops run --rm herstel
}

opdracht="${1:-}"
case "$opdracht" in
  check)
    cd "$ROOT"
    RTG_LIVE_ENV_FILE="$LIVE_ENV" node scripts/docker/controle.js --publiek
    compose config --quiet
    ;;
  deploy)
    cd "$ROOT"
    # Nog vóór de eerste Docker-aanroep: alleen een schone HEAD met READY en
    # een vooraf intern gekeurd kandidaatimage. Deze stap bouwt niets meer.
    vrijgave="$(node scripts/live-vrijgave.js)"
    release_commit="$(printf '%s\n' "$vrijgave" | sed -n '1p')"
    kandidaat="$(printf '%s\n' "$vrijgave" | sed -n '2p')"
    kandidaat_id="$(printf '%s\n' "$vrijgave" | sed -n '3p')"
    kandidaat_backup="$(printf '%s\n' "$vrijgave" | sed -n '4p')"
    kandidaat_backup_id="$(printf '%s\n' "$vrijgave" | sed -n '5p')"
    bewijs_pin="$(printf '%s\n' "$vrijgave" | sed -n '6p')"
    export RTG_RELEASE_COMMIT="$release_commit"
    export RTG_RELEASE_BEWIJS_SHA256="$bewijs_pin"
    RTG_LIVE_ENV_FILE="$LIVE_ENV" node scripts/docker/controle.js --publiek
    compose config --quiet
    [ "$(docker image inspect --format='{{.Id}}' "$kandidaat")" = "$kandidaat_id" ] || {
      echo "[live] het lokale kandidaatimage wijkt af van zijn READY-bewijs" >&2; exit 65;
    }
    [ "$(docker image inspect --format='{{.Id}}' "$kandidaat_backup")" = "$kandidaat_backup_id" ] || {
      echo "[live] het lokale kandidaat-backupimage wijkt af van zijn bewijs" >&2; exit 65;
    }
    app_id="$(compose ps -q app 2>/dev/null || true)"
    vorig=""
    if [ -n "$app_id" ]; then vorig="$(docker inspect --format='{{.Image}}' "$app_id" 2>/dev/null || true)"; fi
    vorig_backup=""
    backup_id="$(compose ps -q backup 2>/dev/null || true)"
    if [ -n "$backup_id" ]; then vorig_backup="$(docker inspect --format='{{.Image}}' "$backup_id" 2>/dev/null || true)"; fi
    # `ps -q` noemt alleen wat draait. Staat de app stil (stop-app, een crash), dan is de
    # vorige release die van de laatste geslaagde wissel, en is dit geen eerste uitrol.
    if [ -z "$vorig" ] && [ -e "$STATE" ]; then
      vorig="$(sed -n '1p' "$STATE")"
      vorig_backup="$(sed -n '2p' "$STATE")"
      [ -n "$vorig" ] || { echo "[live] $STATE noemt geen release; zonder vorige release geen uitrol op een host die er al een had" >&2; exit 65; }
      echo "[live] de app draait niet; de vorige release komt uit $STATE" >&2
    fi
    vorige_pin=""
    if [ -n "$vorig" ]; then
      # Alleen een artefact dat de keten kent (gebouwd, getest, goedgekeurd) is een
      # geldig rollbackdoel. Een onbewezen draaiend image wordt NIET overschreven:
      # er zou niets zijn om op terug te vallen.
      node scripts/artefactketen.js eis-actief --image-id="$vorig" --omgeving="$OMGEVING" || {
        echo "[live] het draaiende image is geen goedgekeurd artefact in de artefactketen; uitrol geweigerd" >&2; exit 65;
      }
      [ -n "$vorig_backup" ] || { echo "[live] bestaande release mist een immutable backupimage; uitrol geweigerd" >&2; exit 65; }
      vorige_pin="$(docker run --rm --entrypoint sha256sum "$vorig" /app/release-bewijs.json 2>/dev/null | awk '{print $1}')"
      geldige_rollbackset "$vorig" "$vorig_backup" "$vorige_pin" || {
        echo "[live] bestaande release heeft geen volledige immutable rollbackset" >&2; exit 65;
      }
      # De keten zei hierboven dat dit image gepromoveerd is; het promotieboek
      # leest dezelfde keten en eist daarbij de BEWAARDE kwalificatie en
      # promotie van exact deze image-ID's (scripts/lib/promotieboek.js).
      node scripts/promotieboek.js --rollback --image-id="$vorig" --backup-id="$vorig_backup" --pin="$vorige_pin" --omgeving="$OMGEVING" || {
        echo "[live] de draaiende release staat niet als bewezen rollbackdoel in het promotieboek; uitrol geweigerd" >&2; exit 65;
      }
      printf '%s\n%s\n%s\n' "$vorig" "$vorig_backup" "$vorige_pin" > "$ROLLBACK_STATE"
    else
      [ "$(lees RTG_EERSTE_UITROL)" = "BEVESTIGD-ZONDER-ROLLBACK" ] || {
        echo "[live] eerste uitrol heeft geen rollbackdoel; zet RTG_EERSTE_UITROL=BEVESTIGD-ZONDER-ROLLBACK bewust in deploy/live.env" >&2
        exit 78
      }
      echo "[live] expliciet eerste-uitrolbeleid actief: bij falen worden kandidaatdiensten gestopt" >&2
      rm -f "$ROLLBACK_STATE"
    fi
    # Kan DIT back-upimage met DEZE sleutels een geldige set maken? Dezelfde
    # startcontroles als de sidecar, zonder iets te schrijven. Een release die
    # daarna geen back-up kan maken, hoort niet live te komen.
    (BACKUP_IMAGE="$kandidaat_backup"; compose run --rm --no-deps -T -e RTG_BACKUP_KEUR=1 backup) || {
      echo "[live] de kandidaat kan met deze sleutels geen back-up maken; uitrol geweigerd, de draaiende release is niet aangeraakt" >&2
      exit 65
    }
    vrijgave_na="$(node scripts/live-vrijgave.js)"
    [ "$vrijgave_na" = "$vrijgave" ] || {
      echo "[live] releasebron, READY of kandidaatbewijs veranderde vóór de wissel" >&2
      exit 65
    }
    # De kwalificatie en promotie van deze kandidaat worden bewaard bij zijn
    # actieve record in de artefactketen; lukt dat niet, dan gaat hij ook niet live.
    node scripts/promotieboek.js --archiveer --image-id="$kandidaat_id" \
      --backup-id="$kandidaat_backup_id" --pin="$bewijs_pin" --omgeving="$OMGEVING" || exit 65
    # Na de wissel hoort deze uitrol verankerd in het auditboek te komen (hieronder).
    # Kan deze host geen anker zetten, dan blijkt dat hier en niet pas als er al
    # gewisseld is: de sleutels ontbreken, er antwoorden te weinig bestemmingen, er
    # staan ankers van een ander boek of sleutelpaar, of zijn Node is ouder dan 24.7.
    # Een rollback wacht hier met opzet niet op.
    # Alleen bij een eerste uitrol (geen draaiende app en geen $STATE) mag de database nog
    # niet te bereiken zijn. NODE_ENV zet
    # op de host dezelfde eisen als in de app, ook aan het aantal bestemmingen.
    eerste_uitrol=""
    [ -n "$vorig" ] || eerste_uitrol="--eerste-uitrol"
    NODE_ENV=production node scripts/auditboek.js kan-ankeren ${eerste_uitrol:+"$eerste_uitrol"} || {
      echo "[live] deze host kan de uitrol straks niet in het auditboek verankeren; er is niets gewisseld" >&2; exit 78;
    }
    # Image-ID's zijn immutable; een verplaatste lokale tag kan hier niets meer
    # verwisselen tussen controle en `compose up`.
    IMAGE="$kandidaat"
    BACKUP_IMAGE="$kandidaat_backup"
    start_status=0
    compose up -d --no-build postgres redis motor app sentinel backup || start_status=$?
    if [ "$start_status" -eq 0 ] && wacht_ready && probe_lokaal; then
      printf '%s\n%s\n%s\n' "$kandidaat_id" "$kandidaat_backup_id" "$bewijs_pin" > "$STATE"
      echo "[live] klaar: $kandidaat ($kandidaat_id) op $APP_URL"
      NODE_ENV=production node scripts/artefactketen.js noteer-uitgevoerd --soort=promotie --omgeving="$OMGEVING" --auditboek || {
        echo "[live] WAARSCHUWING-ALS-FOUT: de uitrol is gewisseld maar de uitgevoerd-regel kon niet in het auditboek; herstel dit vóór de volgende stap" >&2; exit 70;
      }
    else
      echo "[live] nieuwe release werd niet ready" >&2
      if [ -n "$vorig" ]; then
        IMAGE="$vorig"
        BACKUP_IMAGE="$vorig_backup"
        RTG_RELEASE_BEWIJS_SHA256="$vorige_pin"
        export RTG_RELEASE_BEWIJS_SHA256
        backup_kent_hybride "$BACKUP_IMAGE" ||
          echo "[live] LET OP: het vorige back-upimage kent de hybride envelop niet; tot de volgende uitrol zijn nieuwe back-ups ALLEEN KLASSIEK versleuteld" >&2
        rollback_status=0
        compose up -d --no-build motor app sentinel backup || rollback_status=$?
        if [ "$rollback_status" -eq 0 ] && wacht_ready && probe_lokaal; then
          printf '%s\n%s\n%s\n' "$vorig" "$vorig_backup" "$vorige_pin" > "$STATE"
          echo "[live] automatisch naar de volledige immutable rollbackset teruggezet" >&2
        else echo "[live] ook de rollback werd niet ready; incidentingreep vereist" >&2; fi
      else
        compose stop app motor sentinel backup >/dev/null 2>&1 || true
        echo "[live] eerste kandidaat gestopt; er was volgens expliciet beleid nog geen vorige release" >&2
      fi
      exit 1
    fi
    ;;
  status)
    compose ps
    ;;
  owner)
    # Eerste eigenaar op een verse host: NIET eerst publiek uitrollen. Een
    # eerdere live:golive-ronde moet hebben bewezen dat RTG_OWNER_BOOTSTRAP de
    # enige blokkade is en welk immutable kandidaatimage die uitspraak deed.
    # Dat image schrijft het account via een eenmalige, niet-gepubliceerde
    # container naar de echte datalaag; een tweede schoon proces leest het uit
    # PostgreSQL terug voordat de host het bootstrapgeheim atomisch verwijdert.
    cd "$ROOT"
    shift
    release_commit="$(git rev-parse --verify HEAD)"
    bootstrap="$(node scripts/live-kandidaat.js --controle-bootstrap --commit="$release_commit")"
    bootstrap_image="$(printf '%s\n' "$bootstrap" | sed -n '1p')"
    bootstrap_id="$(printf '%s\n' "$bootstrap" | sed -n '2p')"
    bootstrap_pin="$(printf '%s\n' "$bootstrap" | sed -n '5p')"
    [ -n "$bootstrap_image" ] && [ -n "$bootstrap_id" ] && [ -n "$bootstrap_pin" ] || {
      echo "[live] bootstrapkandidaatbewijs gaf geen image" >&2; exit 65;
    }
    [ "$(docker image inspect --format='{{.Id}}' "$bootstrap_image")" = "$bootstrap_id" ] || {
      echo "[live] lokale bootstrap-image wijkt af van het gekeurde image" >&2; exit 65;
    }
    IMAGE="$bootstrap_image"
    compose up -d --no-build --wait postgres
    owner_nonce="$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("base64url"))')"
    owner_status=0
    owner_uitvoer="$(compose run --rm --no-deps -e NODE_ENV=production \
      -e RTG_RELEASE_COMMIT="$release_commit" -e RTG_OWNER_IMAGE_ID="$bootstrap_id" \
      -e RTG_OWNER_IMAGE_IMMUTABLE="$bootstrap_image" \
      -e RTG_OWNER_CANDIDATE_SHA256="$bootstrap_pin" -e RTG_OWNER_PROOF_NONCE="$owner_nonce" \
      ownerproof 2>&1)" || owner_status=$?
    if [ "$owner_status" -ne 0 ]; then
      printf '%s\n' "$owner_uitvoer"
      compose run --rm --no-deps -e NODE_ENV=bootstrap app \
        node scripts/docker/start.js owner-init "$@"
      owner_uitvoer="$(compose run --rm --no-deps -e NODE_ENV=production \
        -e RTG_RELEASE_COMMIT="$release_commit" -e RTG_OWNER_IMAGE_ID="$bootstrap_id" \
        -e RTG_OWNER_IMAGE_IMMUTABLE="$bootstrap_image" \
        -e RTG_OWNER_CANDIDATE_SHA256="$bootstrap_pin" -e RTG_OWNER_PROOF_NONCE="$owner_nonce" \
        ownerproof 2>&1)"
    fi
    printf '%s\n' "$owner_uitvoer" | sed '/^RTG_OWNER_READBACK_JSON=/d'
    owner_json="$(printf '%s\n' "$owner_uitvoer" | sed -n 's/^RTG_OWNER_READBACK_JSON=//p')"
    [ -n "$owner_json" ] && [ "$(printf '%s\n' "$owner_uitvoer" | grep -c '^RTG_OWNER_READBACK_JSON=')" -eq 1 ] || {
      echo "[live] eigenaar werd niet met één machineleesbare PostgreSQL-readback teruggegeven" >&2; exit 70;
    }
    owner_tmp="$(mktemp "$ROOT/.release/.owner-readback.XXXXXX")"
    printf '%s\n' "$owner_json" > "$owner_tmp"
    node scripts/live-kandidaat.js --owner-readback-bewijs --commit="$release_commit" \
      --bootstrap --nonce="$owner_nonce" --attestatie-bestand="$owner_tmp"
    rm -f "$owner_tmp"
    RTG_ENV_FILE="$PRODUCTIE_ENV" node scripts/eigenaar-claim.js --sluit-offline
    rm -f "$ROOT/.release/live-bootstrap-kandidaat.json" \
      "$ROOT/.release/golive-bewijs.json" "$ROOT/.release/live-kandidaat.json"
    echo "[live] eigenaar in de productiedatalaag teruggelezen en bootstrapdeur gesloten"
    echo "[live] draai nu live:golive opnieuw; pas daarna kan READY en live:deploy ontstaan"
    ;;
  golive)
    # Haal een NIET-PUBLIEKE CI-kandidaat op en keur precies dat image
    # in een eigen Compose-project met vluchtige database, cache en queue. Het
    # neemt geen app/motor-servicenaam, productievolume of publieke poort over.
    # Pas een latere `live:deploy`, na READY, wisselt.
    cd "$ROOT"
    umask 077
    bewijs_map="$ROOT/.release"
    bewijs_doel="$bewijs_map/golive-bewijs.json"
    mkdir -p "$bewijs_map"
    rm -f "$bewijs_map/live-kandidaat.json" "$bewijs_map/live-kandidaat-image-bewijs.json" \
      "$bewijs_map/live-kandidaat-runtime-bewijs.json" "$bewijs_map/pg-bewijs.json" \
      "$bewijs_map/owner-readback-bewijs.json" \
      "$bewijs_map/keur.env" "$bewijs_map/keur-motor-state.key"
    release_commit="$(node scripts/live-kandidaat-bron.js)"
    release="$(printf '%s' "$release_commit" | cut -c1-12)"
    KEUR_PROJECT="rtg-keur-$release"
    RTG_KEUR_ENV_FILE="$bewijs_map/keur.env"
    RTG_KEUR_MOTOR_STATE_KEY_FILE="$bewijs_map/keur-motor-state.key"
    export RTG_KEUR_ENV_FILE RTG_KEUR_MOTOR_STATE_KEY_FILE
    node scripts/keur-omgeving.js "$RTG_KEUR_ENV_FILE" "$RTG_KEUR_MOTOR_STATE_KEY_FILE"
    RTG_KEUR_MOTOR_EXPECT_GENESIS="$(awk -F= '$1 == "RTG_MOTOR_EXPECT_GENESIS" { print $2; exit }' "$RTG_KEUR_ENV_FILE")"
    export RTG_KEUR_MOTOR_EXPECT_GENESIS
    trap 'keur_opruimen' EXIT
    trap 'exit 129' HUP
    trap 'exit 130' INT
    trap 'exit 143' TERM
    export RTG_RELEASE_COMMIT="$release_commit"
    RTG_LIVE_ENV_FILE="$LIVE_ENV" node scripts/docker/controle.js --publiek
    keur_compose config --quiet
    # Productie keurt uitsluitend de unieke, in CI gebouwde en ondertekende
    # registrykandidaten. Een lokale herbouw kan dezelfde broncommit noemen
    # maar andere base-imagebytes bevatten en is daarom geen uitrolinvoer.
    kandidaat="$(lees RTG_CANDIDATE_IMAGE)"
    kandidaat_backup="$(lees RTG_CANDIDATE_BACKUP_IMAGE)"
    [ -n "$kandidaat" ] && [ -n "$kandidaat_backup" ] || {
      echo "[live] RTG_CANDIDATE_IMAGE en RTG_CANDIDATE_BACKUP_IMAGE ontbreken" >&2
      exit 78
    }
    docker pull "$kandidaat"
    docker pull "$kandidaat_backup"
    kandidaat_id="$(docker image inspect --format='{{.Id}}' "$kandidaat")"
    kandidaat_backup_id="$(docker image inspect --format='{{.Id}}' "$kandidaat_backup")"
    kandidaat_registry="$(docker image inspect --format='{{index .RepoDigests 0}}' "$kandidaat")"
    backup_registry="$(docker image inspect --format='{{index .RepoDigests 0}}' "$kandidaat_backup")"
    kandidaat_repo="${kandidaat%:*}"
    backup_repo="${kandidaat_backup%:*}"
    case "$kandidaat_registry" in "$kandidaat_repo"@sha256:*) ;; *)
      echo "[live] kandidaat heeft geen bij zijn registry horende immutable digest" >&2; exit 65;; esac
    case "$backup_registry" in "$backup_repo"@sha256:*) ;; *)
      echo "[live] backupkandidaat heeft geen bij zijn registry horende immutable digest" >&2; exit 65;; esac
    kandidaat_digest="${kandidaat_registry#*@}"
    backup_digest="${backup_registry#*@}"
    # Verifieer de digest en de getekende herkomst VOORDAT code of zelfs een
    # hulpprogramma uit het kandidaatimage wordt uitgevoerd. De geverifieerde
    # hostkopie van het inhoudsbewijs kwam uit hetzelfde CI-artefact.
    image_inhoud="$(node -e 'const j=require(process.argv[1]);process.stdout.write(j.inhoudSha256||"")' \
      "$bewijs_map/image-release-bewijs.json")"
    case "$image_inhoud" in *[!a-f0-9]*|'')
      echo "[live] CI-artefact mist een geldige runtime-inhoudshash" >&2; exit 65;; esac
    [ "${#image_inhoud}" -eq 64 ] || {
      echo "[live] CI-artefact mist een geldige runtime-inhoudshash" >&2; exit 65;
    }
    node scripts/imageherkomst.js --controle --eis-kandidaat \
      --herkomst=.release/herkomst.json --sbom=.release/sbom.json \
      --image="$kandidaat" --draait="$kandidaat_digest" --commit="$release_commit" \
      --bewijs-inhoud="$image_inhoud" --rol=app --image-id="$kandidaat_id"
    node scripts/imageherkomst.js --controle --eis-kandidaat \
      --herkomst=.release/herkomst-backup.json --sbom=.release/sbom-backup.json \
      --image="$kandidaat_backup" --draait="$backup_digest" --commit="$release_commit" \
      --bewijs-inhoud="$image_inhoud" --rol=backup --image-id="$kandidaat_backup_id"
    docker run --rm --entrypoint node "$kandidaat_registry" \
      scripts/release-bewijs.js --controle /app/release-bewijs.json
    bewijs_tmp="$(mktemp "$bewijs_map/.image-bewijs.XXXXXX")"
    docker run --rm --entrypoint cat "$kandidaat_registry" /app/release-bewijs.json > "$bewijs_tmp"
    ingebakken_inhoud="$(node -e 'const j=require(process.argv[1]);process.stdout.write(j.inhoudSha256||"")' \
      "$bewijs_tmp")"
    [ "$ingebakken_inhoud" = "$image_inhoud" ] || {
      rm -f "$bewijs_tmp"
      echo "[live] ingebakken runtimebewijs wijkt af van de getekende CI-herkomst" >&2
      exit 65
    }
    cmp -s "$bewijs_tmp" "$bewijs_map/image-release-bewijs.json" || {
      rm -f "$bewijs_tmp"
      echo "[live] ingebakken runtimebewijs wijkt byte-voor-byte af van het CI-imageartefact" >&2
      exit 65
    }
    mv "$bewijs_tmp" "$bewijs_map/live-kandidaat-image-bewijs.json"
    IMAGE="$kandidaat_registry"
    BACKUP_IMAGE="$backup_registry"
    owner_image_immutable="$kandidaat@$kandidaat_digest"
    export RTG_OWNER_IMAGE_ID="$kandidaat_id"
    export RTG_OWNER_IMAGE_IMMUTABLE="$owner_image_immutable"

    # Op de allereerste ronde bestaat de eigenaar nog niet. Dan laat de
    # geïsoleerde keuring uitsluitend RTG_OWNER_BOOTSTRAP blokkeren en ontstaat
    # daarna het begrensde bootstrapbewijs. Elke volgende ronde moet HIER een
    # verse, read-only waarneming uit echte productie-PostgreSQL maken. De
    # ownerproof-service heeft geen productievolume; keurgolive ziet vervolgens
    # alleen het gesanitiseerde bewijsbestand en nooit het datanetwerk.
    owner_bootstrap="$(awk -F= '$1 == "RTG_OWNER_BOOTSTRAP" { sub(/^[^=]*=/, ""); print; exit }' "$PRODUCTIE_ENV" 2>/dev/null || true)"
    if [ -z "$owner_bootstrap" ]; then
      owner_binding="$(node scripts/live-kandidaat.js --owner-kandidaatbinding \
        --commit="$release_commit" --image-verwijzing="$kandidaat" \
        --image-digest="$kandidaat_digest" --image-id="$kandidaat_id")"
      owner_nonce="$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("base64url"))')"
      productie_pg="$(compose ps -q postgres 2>/dev/null || true)"
      [ -n "$productie_pg" ] || {
        echo "[live] productie-PostgreSQL draait niet; kandidaatraadpleging start of recreëert geen productiedienst" >&2
        exit 69
      }
      [ "$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$productie_pg")" = "healthy" ] || {
        echo "[live] productie-PostgreSQL is niet healthy; vers eigenaarsbewijs geweigerd" >&2
        exit 69
      }
      owner_status=0
      owner_uitvoer="$(compose run --rm --no-deps -e NODE_ENV=production \
        -e RTG_RELEASE_COMMIT="$release_commit" -e RTG_OWNER_IMAGE_ID="$kandidaat_id" \
        -e RTG_OWNER_IMAGE_IMMUTABLE="$owner_image_immutable" \
        -e RTG_OWNER_CANDIDATE_SHA256="$owner_binding" \
        -e RTG_OWNER_PROOF_NONCE="$owner_nonce" ownerproof 2>&1)" || owner_status=$?
      printf '%s\n' "$owner_uitvoer" | sed '/^RTG_OWNER_READBACK_JSON=/d'
      [ "$owner_status" -eq 0 ] || {
        echo "[live] verse eigenaar kon niet read-only uit productie-PostgreSQL worden bewezen" >&2
        exit "$owner_status"
      }
      owner_json="$(printf '%s\n' "$owner_uitvoer" | sed -n 's/^RTG_OWNER_READBACK_JSON=//p')"
      [ -n "$owner_json" ] && [ "$(printf '%s\n' "$owner_uitvoer" | grep -c '^RTG_OWNER_READBACK_JSON=')" -eq 1 ] || {
        echo "[live] verse eigenaar werd niet met één PostgreSQL-readback teruggegeven" >&2; exit 70;
      }
      owner_tmp="$(mktemp "$bewijs_map/.owner-readback.XXXXXX")"
      printf '%s\n' "$owner_json" > "$owner_tmp"
      if ! node scripts/live-kandidaat.js --owner-readback-bewijs \
        --commit="$release_commit" --nonce="$owner_nonce" --attestatie-bestand="$owner_tmp" \
        --image-verwijzing="$kandidaat" --image-digest="$kandidaat_digest" \
        --image-id="$kandidaat_id"; then
        rm -f "$owner_tmp"
        exit 70
      fi
      rm -f "$owner_tmp"
    fi
    # De kandidaat krijgt een eigen projectvolume. Alleen deze expliciete
    # golive-handeling initialiseert het; `up` en een restart doen dat nooit.
    keur_compose run --rm --no-deps --entrypoint /app/rtg-motor keurmotor init-state
    keur_compose --profile release up -d --no-build --wait \
      keurpostgres keurredis keurclamav keurmotor keurapp
    if ! keur_compose exec -T keurapp node scripts/sonde.js http://127.0.0.1:3000; then
      echo "[live] het werkelijk gestarte kandidaatproces zakte voor zijn SLO-reis" >&2
      exit 1
    fi
    keurapp_container="$(keur_compose ps -q keurapp)"
    keurapp_image_id="$(docker inspect --format='{{.Image}}' "$keurapp_container")"
    node scripts/live-kandidaat.js --runtime-bewijs --commit="$release_commit" \
      --verwachte-image-id="$kandidaat_id" --image-id="$keurapp_image_id" \
      --image-verwijzing="$kandidaat" --image-digest="$kandidaat_digest" \
      --inhoud-sha256="$image_inhoud"
    # Herhaal de duurzaamheidsproef IN exact het kandidaatimage. De gecommitte
    # testboom is alleen-lezen gemount; een broncheck na de ronde sluit ook een
    # wijziging tijdens deze langdurige proef uit.
    pg_status=0
    pg_uitvoer="$(keur_compose run --rm --no-deps \
      --volume "$ROOT/test:/app/test:ro" \
      keurapp node scripts/pgtoetsen.js --bewijs-stdout 2>&1)" || pg_status=$?
    printf '%s\n' "$pg_uitvoer" | sed '/^RTG_PG_BEWIJS_JSON=/d'
    pg_json="$(printf '%s\n' "$pg_uitvoer" | sed -n 's/^RTG_PG_BEWIJS_JSON=//p')"
    [ -n "$pg_json" ] || {
      echo "[live] kandidaat gaf geen commitgebonden PostgreSQL/Redis-bewijs terug" >&2
      exit 70
    }
    bewijs_tmp="$(mktemp "$bewijs_map/.pg-bewijs.XXXXXX")"
    printf '%s\n' "$pg_json" > "$bewijs_tmp"
    if ! node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if(j.formaat!=="rtg-pg-bewijs-v1"||j.geslaagd!==true||j.tapVolledig!==true||j.mislukt!==0||j.geannuleerd!==0||j.overgeslagen!==0||j.todo!==0)process.exit(1)' "$bewijs_tmp"; then
      rm -f "$bewijs_tmp"
      echo "[live] ontvangen PostgreSQL/Redis-bewijs heeft een ongeldig contract" >&2
      exit 70
    fi
    mv "$bewijs_tmp" "$bewijs_map/pg-bewijs.json"
    [ "$pg_status" -eq 0 ] || {
      exit "$pg_status"
    }
    status=0
    uitvoer="$(keur_compose run --rm --no-deps \
      keurgolive node scripts/golive.js --bewijs-stdout 2>&1)" || status=$?
    printf '%s\n' "$uitvoer" | sed '/^RTG_GOLIVE_BEWIJS_JSON=/d'
    bewijs_json="$(printf '%s\n' "$uitvoer" | sed -n 's/^RTG_GOLIVE_BEWIJS_JSON=//p')"
    [ -n "$bewijs_json" ] || {
      echo "[live] go-live-keuring gaf geen geldig overdraagbaar bewijs terug" >&2
      exit 70
    }
    bewijs_tmp="$(mktemp "$bewijs_map/.golive-bewijs.XXXXXX")"
    printf '%s\n' "$bewijs_json" > "$bewijs_tmp"
    if ! node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if(j.formaat!=="rtg-golive-bewijs-v1"||typeof j.geslaagd!=="boolean"||!Number.isInteger(j.blokkers))process.exit(1)' "$bewijs_tmp"; then
      rm -f "$bewijs_tmp"
      echo "[live] ontvangen go-live-bewijs heeft een ongeldig contract" >&2
      exit 70
    fi
    mv "$bewijs_tmp" "$bewijs_doel"
    echo "[live] go-live-bewijs host-side bewaard: .release/golive-bewijs.json"
    if [ "$status" -ne 0 ]; then
      # Is de eerste eigenaar werkelijk het ENIGE open punt, dan maken we een
      # smal tussenbewijs. Het blijft een rode go-live en kan nooit door de
      # productiepoort of live:deploy als READY worden gebruikt.
      if node scripts/live-kandidaat.js --maak-bootstrap --commit="$release_commit" \
        --image-verwijzing="$kandidaat" --image-digest="$kandidaat_digest" \
        --image-id="$kandidaat_id" --backup-verwijzing="$kandidaat_backup" \
        --backup-digest="$backup_digest" --backup-id="$kandidaat_backup_id"; then
        echo "[live] uitsluitend de eerste eigenaar staat nog open; draai nu npm run live:owner"
      fi
      exit "$status"
    fi
    keur_opruimen
    trap - EXIT HUP INT TERM
    release_commit_na="$(node scripts/live-kandidaat-bron.js)"
    [ "$release_commit_na" = "$release_commit" ] || {
      echo "[live] releasebron veranderde tijdens de kandidaatkeuring" >&2; exit 65;
    }
    node scripts/live-kandidaat.js --maak --commit="$release_commit" \
      --image-verwijzing="$kandidaat" --image-digest="$kandidaat_digest" \
      --image-id="$kandidaat_id" --backup-verwijzing="$kandidaat_backup" \
      --backup-digest="$backup_digest" --backup-id="$kandidaat_backup_id"
    echo "[live] kandidaat is intern groen; maak nu PRODUCTION_STATUS=READY (of READY_ZONDER_RAIL voor een beperkte release) vóór live:deploy"
    ;;
  probe)
    [ -n "$APP_URL" ] || { echo "[live] APP_URL ontbreekt in $PRODUCTIE_ENV" >&2; exit 78; }
    cd "$ROOT"
    mkdir -p .release
    # Bind het externe TLS-bewijs aan de commit uit het werkelijk draaiende,
    # read-only imagebewijs. Een losse werkboom-HEAD zegt niet wat er live staat.
    probe_commit="$(compose exec -T app node -e '
      const j=require("/app/release-bewijs.json");
      const c=String(j&&j.bron&&j.bron.commit||"").toLowerCase();
      if(!/^[a-f0-9]{40,64}$/.test(c))process.exit(1);
      process.stdout.write(c);
    ' 2>/dev/null)" || { echo "[live] draaiend image gaf geen geldige releasecommit" >&2; exit 65; }
    RTG_RELEASE_COMMIT="$probe_commit" node scripts/publieke-tls-proef.js "$APP_URL" \
      --eis-release-commit --bewijs=.release/publieke-tls-bewijs.json
    node scripts/sonde.js "$APP_URL"
    node scripts/rand.js "$APP_URL"
    ;;
  backup)
    compose run --rm -e RTG_BACKUP_ONCE=1 backup
    ;;
  rollback)
    # Terugdraaien benoemt een EERDER GOEDGEKEURD DIGEST. Een tag, branch, commit of
    # "de vorige" is geen artefact en kan ongemerkt een herbouw betekenen.
    cd "$ROOT"
    doel="${2:-}"
    case "$doel" in sha256:*) ;; *)
      echo "[live] rollback benoemt een digest (sha256:...), geen tag, branch of commit" >&2; exit 64;; esac
    besluit="$(node scripts/artefactketen.js eis-rollback --naar="$doel" --omgeving="$OMGEVING")" || {
      echo "[live] geen ondertekend terugdraaibesluit naar dit goedgekeurde digest" >&2; exit 65;
    }
    doel_backup_digest="$(printf '%s\n' "$besluit" | sed -n '2p')"
    doel_image_id="$(printf '%s\n' "$besluit" | sed -n '3p')"
    doel_backup_id="$(printf '%s\n' "$besluit" | sed -n '4p')"
    # Geen pull op naam en geen build: het doel moet LOKAAL staan met exact het
    # goedgekeurde image-id en het digest uit het besluit.
    docker image inspect --format='{{.Id}} {{json .RepoDigests}}' "$doel_image_id" 2>/dev/null | grep -q "^$doel_image_id .*@$doel" || {
      echo "[live] het lokale image heeft niet het goedgekeurde id en digest; rollback geweigerd" >&2; exit 65;
    }
    docker image inspect --format='{{.Id}} {{json .RepoDigests}}' "$doel_backup_id" 2>/dev/null | grep -q "^$doel_backup_id .*@$doel_backup_digest" || {
      echo "[live] het lokale backupimage heeft niet het goedgekeurde id en digest; rollback geweigerd" >&2; exit 65;
    }
    IMAGE="$doel_image_id"
    BACKUP_IMAGE="$doel_backup_id"
    RTG_RELEASE_BEWIJS_SHA256="$(docker run --rm --entrypoint sha256sum "$IMAGE" /app/release-bewijs.json 2>/dev/null | awk '{print $1}')"
    export RTG_RELEASE_BEWIJS_SHA256
    geldige_rollbackset "$IMAGE" "$BACKUP_IMAGE" "$RTG_RELEASE_BEWIJS_SHA256" || {
      echo "[live] rollbackset of zijn bewijs-pin is beschadigd" >&2; exit 65;
    }
    # Het besluit kwam hierboven uit de keten; het promotieboek leest dezelfde
    # keten en eist de bewaarde kwalificatie van exact dit doel.
    node scripts/promotieboek.js --rollback --image-id="$IMAGE" --backup-id="$BACKUP_IMAGE" \
      --pin="$RTG_RELEASE_BEWIJS_SHA256" --omgeving="$OMGEVING" || exit 65
    backup_kent_hybride "$BACKUP_IMAGE" || {
      echo "[live] het back-upimage van dit doel kent de hybride envelop niet (of is niet te onderzoeken) en zou voortaan stil klassieke back-ups maken; rollback geweigerd." >&2
      echo "[live] is terugdraaien toch nodig, zet dan bewust RTG_BACKUP_ENVELOP=klassiek in $LIVE_ENV en haal dat na de volgende uitrol weer weg" >&2
      exit 65
    }
    compose up -d --no-build motor app sentinel backup
    wacht_ready && probe_lokaal
    printf '%s\n%s\n%s\n' "$IMAGE" "$BACKUP_IMAGE" "$RTG_RELEASE_BEWIJS_SHA256" > "$STATE"
    echo "[live] volledige immutable rollbackset actief: $doel"
    NODE_ENV=production node scripts/artefactketen.js noteer-uitgevoerd --soort=rollback --omgeving="$OMGEVING" --auditboek || {
      echo "[live] de rollback is uitgevoerd maar de uitgevoerd-regel kon niet in het auditboek; herstel dit eerst" >&2; exit 70;
    }
    ;;
  restore)
    herstel_vooraf "${2:-}"
    echo "[live] stop eerst schrijvers en herstel daarna $stamp"
    compose stop app motor backup
    herstel_status=0
    herstel_draai herstel "HERSTEL-$stamp" || herstel_status=$?
    # Elke andere uitgang van het herstelscript betekent: er is niets gewisseld.
    # Alleen 74 niet, en van een proces dat van buitenaf is afgebroken weet
    # niemand het. Starten met een half teruggezette stand maakt het erger.
    if [ "$herstel_status" -eq 74 ] || [ "$herstel_status" -ge 128 ]; then
      echo "[live] HET HERSTEL IS NIET AFGEMAAKT (code $herstel_status) en kan halverwege zijn: app, motor en back-up blijven UIT." >&2
      echo "[live] los op wat hierboven staat en draai exact dezelfde opdracht opnieuw; die maakt het af" >&2
      exit "$herstel_status"
    fi
    if [ "$herstel_status" -ne 0 ]; then
      echo "[live] het herstel is geweigerd of mislukt (code $herstel_status) voordat er iets werd vervangen; de diensten gaan weer aan" >&2
      compose up -d --no-build redis motor app backup ||
        echo "[live] de diensten komen niet terug; incidentingreep vereist" >&2
      exit "$herstel_status"
    fi
    compose up -d --no-build postgres redis motor app backup || {
      echo "[live] de gegevens zijn teruggezet, maar de diensten starten niet; bekijk de logs voordat je iets opnieuw terugzet" >&2; exit 70;
    }
    wacht_ready || {
      echo "[live] de gegevens zijn teruggezet, maar de app werd niet ready; bekijk de logs voordat je iets opnieuw terugzet" >&2; exit 1;
    }
    echo "[live] herstel klaar; controleer nu expliciet een bestaande login en echte naam"
    echo "[live] is dat in orde, ruim dan op wat het herstel opzij zette; de opdrachten staan hierboven bij LET OP"
    ;;
  herstelproef)
    # Een echte set met de echte sleutelhouders, in een aparte database. Er stopt
    # niets en er wordt niets vervangen; het verslag is de gemeten hersteltijd.
    herstel_vooraf "${2:-}"
    mkdir -p "$ROOT/.release"
    proef_uitvoer="$(mktemp "$ROOT/.release/.herstelproef.XXXXXX")"
    # De uitslag gaat langs een eigen regel: achter een pijp telt alleen die van tee.
    {
      proef_status=0
      herstel_draai proef "PROEF-$stamp" || proef_status=$?
      printf 'herstelproef-code=%s\n' "$proef_status"
    } | tee "$proef_uitvoer"
    proef_status="$(sed -n 's/^herstelproef-code=//p' "$proef_uitvoer" | tail -n 1)"
    proef_verslag="$(sed -n 's/^.*\[herstel\] verslag: //p' "$proef_uitvoer" | tail -n 1 | tr -d '\r')"
    rm -f "$proef_uitvoer"
    [ -n "$proef_status" ] || proef_status=70
    [ "$proef_status" -eq 0 ] && [ -n "$proef_verslag" ] || {
      echo "[live] de herstelproef is NIET geslaagd (code $proef_status): deze set is op dit moment niet terug te zetten" >&2
      [ "$proef_status" -ne 0 ] || proef_status=70
      exit "$proef_status"
    }
    # De app leest hier de datum en de duur van de laatste proef (BAK-02).
    printf '%s %s\n' "$(date -u +%Y%m%dT%H%M%SZ)" "$proef_verslag" >> "$ROOT/.release/herstelproeven.txt"
    chmod 644 "$ROOT/.release/herstelproeven.txt"
    echo "[live] herstelproef geslaagd en genoteerd in .release/herstelproeven.txt"
    ;;
  sleutelset)
    # Wat een NIEUWE server nodig heeft en bewust niet in de back-up zit: de
    # sleutelbestanden van de app en de geheimen van deze host. Alleen de
    # sleutelhouders samen kunnen hem openen.
    doel="${2:-}"
    case "$doel" in /*) ;; *) echo "[live] geef een absolute, lege map, niet bij de back-ups" >&2; exit 64 ;; esac
    [ -d "$doel" ] || { echo "[live] $doel bestaat niet; maak een lege map die van uid 1000 is" >&2; exit 78; }
    doel="$(CDPATH='' cd -- "$doel" && pwd -P)"
    for soort in RTG_BACKUP_HOST_DIR RTG_BACKUP_OFFSITE_HOST_DIR; do
      opslag="$(hostpad "$soort" '')"
      [ -d "$opslag" ] || continue
      opslag="$(CDPATH='' cd -- "$opslag" && pwd -P)"
      case "$doel/" in "$opslag"/*)
        echo "[live] $doel ligt in $soort; wie dan de back-ups heeft, heeft ook de sleutels" >&2; exit 78 ;;
      esac
    done
    set -- --volume "$doel:/sleutelset"
    live_env_abs="$(CDPATH='' cd -- "$(dirname -- "$LIVE_ENV")" && pwd)/$(basename -- "$LIVE_ENV")"
    for geheim in "env.productie=$(hostpad RTG_ENV_FILE .env.productie)" "live.env=$live_env_abs" \
      "postgres_password=$(hostpad RTG_POSTGRES_PASSWORD_FILE .rtg-secrets/postgres_password)" \
      "motor_state_key=$(hostpad RTG_MOTOR_STATE_KEY_SECRET_FILE .rtg-secrets/motor_state_key)"; do
      pad="${geheim#*=}"
      [ -r "$pad" ] || { echo "[live] $pad ontbreekt of is niet te lezen; de sleutelset zou onvolledig zijn" >&2; exit 78; }
      set -- "$@" --volume "$pad:/run/rtg-geheimen/${geheim%%=*}:ro"
    done
    compose run --rm --no-deps -T -e RTG_BACKUP_SLEUTELSET=/sleutelset "$@" backup
    ;;
  stop-app)
    compose stop app
    ;;
  start-app)
    # Altijd een nieuwe container. Zonder --force-recreate laat compose een draaiende app
    # staan, en die houdt dan de sleutels uit RTG_ENV_FILE van voor de wijziging.
    cd "$ROOT"
    eis_release
    compose up -d --no-build --no-deps --force-recreate app
    wacht_ready || { echo "[live] de app werd niet ready; bekijk de logs" >&2; exit 1; }
    echo "[live] de app draait weer"
    ;;
  beheer)
    # De sleutelwissels uit DATALEK.md, in een losse container met de sleutels, de datamap
    # en de database van de app. Alleen deze vier scripts en alleen deze opties: een sleutel
    # op de opdrachtregel staat in de proceslijst en in de geschiedenis van de shell. De
    # oude RTG_SECRET_KEY gaat daarom op naam mee, uit de omgeving van wie dit draait.
    eis_release
    shift
    beheer_script="${1:-}"
    case "$beheer_script" in
      kluisbeheer|opslagsleutel|sessiesleutel|bearercode-herseal) shift ;;
      *) gebruik; exit 64 ;;
    esac
    for optie in "$@"; do
      case "$beheer_script $optie" in
        "kluisbeheer --migreer"|"kluisbeheer --roteer"|"kluisbeheer --laat-onleesbaar"|"opslagsleutel --hersleutel"|"sessiesleutel --afronden") ;;
        "bearercode-herseal --uitvoeren"|"bearercode-herseal --roteer"|"bearercode-herseal --controleer") ;;
        "bearercode-herseal --bevestig=HERZEGEL-BEARERCODE-V2") ;;
        *) echo "[live] onbekende optie voor $beheer_script; er is niets gedraaid. Zet een sleutel nooit op de opdrachtregel." >&2; exit 64 ;;
      esac
    done
    compose run --rm --no-deps -T ${RTG_SECRET_KEY_OUD:+-e RTG_SECRET_KEY_OUD} app \
      node "scripts/$beheer_script.js" "$@"
    ;;
  *) gebruik; exit 64 ;;
esac
