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
  echo "Gebruik: scripts/docker/live.sh check|deploy|pg-migratie|owner|golive|status|probe|backup|rollback sha256:<digest>|restore <timestamp>"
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

# PostgreSQL 16 -> 19 (PRODUCTION.md, "Van PostgreSQL 16 naar 19"). De
# overgangswacht leest alleen; zijn exitcode is het antwoord.
pg_vraag() {
  wacht_status=0
  wacht_uit="$(compose run --rm --no-deps pg-overgang 2>&1)" || wacht_status=$?
}

# De vraag vooraf, voor elke opdracht die een dienst stopt of `up` geeft. Compose
# vervangt daarbij de databasecontainer, en de wacht weigert de nieuwe pas als de
# oude al weg is. Alleen pg-migratie mag verder bij 78: dat is zijn werk.
pg_poort() {
  pg_vraag
  case "$wacht_status" in
    0) ;;
    78)
      if [ "$opdracht" = "pg-migratie" ]; then return 0; fi
      echo "[live] deze installatie heeft nog PostgreSQL 16-gegevens die niet zijn overgezet; er is niets stilgelegd of gewisseld" >&2
      echo "[live] maak eerst een back-up (npm run live:backup) en rol dan uit met: npm run live:pg-migratie" >&2
      echo "[live] de stappen en de terugweg staan in PRODUCTION.md, 'Van PostgreSQL 16 naar 19'" >&2
      exit 78 ;;
    79)
      echo "[live] de overgang naar PostgreSQL 19 is afgerond, maar PostgreSQL 16 heeft daarna nog gedraaid; er is niets stilgelegd of gewisseld" >&2
      echo "[live] welke van de twee de laatste gegevens heeft, is niet vast te stellen. Kies zelf welke stand blijft: PRODUCTION.md, 'Van PostgreSQL 16 naar 19', onder 'Terug naar 16'" >&2
      exit 79 ;;
    *)
      printf '%s\n' "$wacht_uit" >&2
      echo "[live] de overgangswacht van PostgreSQL kon niet draaien (code $wacht_status); er is niets stilgelegd of gewisseld" >&2
      exit 70 ;;
  esac
}

# De container van een dienst. `compose ps -q` noemt alleen wat draait, terwijl
# na een onderbroken overgang of een herstart van de host alles stilstaat en
# juist de gestopte container de terugweg is. Wat nooit gestart is (Created, een
# rest van een afgebroken wissel) telt niet mee, een eenmalige `run` ook niet.
dienst_container() {
  gevonden="$(compose ps -q "$1" 2>/dev/null || true)"
  if [ -n "$gevonden" ]; then printf '%s\n' "$gevonden"; return 0; fi
  for gevonden in $(compose ps -aq "$1" 2>/dev/null || true); do
    if [ "$(docker inspect --format='{{.State.Status}} {{index .Config.Labels "com.docker.compose.oneoff"}}' "$gevonden" 2>/dev/null)" = "exited False" ]; then
      printf '%s\n' "$gevonden"
    fi
  done
}

# Het einde van een overzetting die niet goed afliep: mislukt, geweigerd of
# onderbroken. $1 is de eindcode, $2 de reden. Keert niet terug.
#
# Niet de exitcode maar de wacht zegt of er is overgezet: een fout of een Ctrl-C
# kan vlak NA de markering vallen. Alleen bij 78 gaat 16 weer aan. Staat de
# markering er, dan zou alles wat daarna op 16 wordt geschreven zoekraken. Het
# script gaat dan ook niet zelf door met de uitrol: er ging iets mis of een mens
# wilde stoppen, en live:deploy doet precies de rest, met alle controles vooraf.
overgang_af() {
  # Een tweede Ctrl-C of een terminal die er niet meer is, mag dit niet
  # halverwege afbreken: ook een mislukte echo niet. docker vangt zijn seinen zelf
  # op en stopt er dus wel van; hier krijgt hij geen terminal, ook niet als invoer.
  trap '' INT HUP TERM PIPE
  set +e
  exec </dev/null
  if command -v setsid >/dev/null 2>&1; then docker() { setsid -w docker "$@"; }; fi
  # Weigerde de oude server zelf te starten, dan staat de reden alleen in zijn
  # eigen log, en dat gaat hieronder met de container weg.
  compose --profile pg-migratie logs --no-color --no-log-prefix postgres16 2>/dev/null | grep '^\[postgres16\]' >&2
  # `compose rm` slaat een `compose run` over. Is alleen de client weggevallen,
  # dan loopt het overzetten nog door en zou het straks alsnog markeren.
  compose --profile pg-migratie rm --stop --force postgres16 >/dev/null 2>&1
  hulp="$(compose --profile pg-migratie ps -aq pg-migratie 2>/dev/null)"
  # shellcheck disable=SC2086 -- container-ID's, bewust gesplitst.
  if [ -n "$hulp" ]; then docker rm --force $hulp >/dev/null 2>&1; fi
  if ! hulp="$(compose --profile pg-migratie ps -aq --status running postgres16 pg-migratie 2>/dev/null)" || [ -n "$hulp" ]; then
    overgang_ligt_stil "$1" "$2" "de hulpdiensten postgres16 en pg-migratie zijn niet gestopt"
  fi
  pg_vraag
  case "$wacht_status" in
    78) ;;
    0)
      echo "[live] de overgang eindigde niet zoals het hoort ($2), maar de database IS overgezet, vergeleken en gemarkeerd. PostgreSQL 16 gaat daarom niet meer aan" >&2
      echo "[live] de site ligt stil. Breng hem op PostgreSQL 19 op met: npm run live:deploy" >&2
      exit "$1" ;;
    *)
      printf '%s\n' "$wacht_uit" >&2
      overgang_ligt_stil "$1" "$2" "of de database is overgezet, is niet vast te stellen (wacht: code $wacht_status)" ;;
  esac
  echo "[live] de database is NIET overgezet ($2); de gegevens van PostgreSQL 16 zijn niet gewijzigd" >&2
  # Twee servers op een gegevensmap beschadigen haar, en in containers zien ze
  # elkaar niet (scripts/docker/pg16-start.sh). Kijk dus eerst wie erop draait.
  [ -n "$oud_volume" ] || overgang_ligt_stil "$1" "$2" "er is geen container van PostgreSQL 16 gevonden om weer aan te zetten"
  bezet="$(docker ps -q --no-trunc --filter "volume=$oud_volume")" || overgang_ligt_stil "$1" "$2" "wie er op het oude volume draait, is niet vast te stellen"
  for cid in $bezet; do
    [ "$cid" = "$oude_db" ] || overgang_ligt_stil "$1" "$2" "er draait nog een andere container op het oude volume ($cid)"
  done
  # Precies de containers van daarvoor, zoals ze waren. Een onderbroken stop kan
  # nog lopen; zonder deze herhaling valt een net aangezette container alsnog uit.
  compose stop app motor sentinel backup postgres >/dev/null 2>&1
  docker start "$oude_db" >/dev/null || overgang_ligt_stil "$1" "$2" "de oude database start niet"
  teller=0
  while [ "$teller" -lt 30 ] && [ "$(docker inspect --format='{{.State.Health.Status}}' "$oude_db" 2>/dev/null)" != "healthy" ]; do
    teller=$((teller + 1)); sleep 2
  done
  terug_status=0
  # shellcheck disable=SC2086 -- container-ID's, bewust gesplitst.
  if [ -n "$oude_rest" ]; then docker start $oude_rest >/dev/null || terug_status=$?; fi
  if [ -n "$vorig" ] && [ "$terug_status" -eq 0 ] && wacht_ready && probe_lokaal; then
    echo "[live] de vorige release draait weer op PostgreSQL 16; er is niets gewisseld" >&2
    exit "$1"
  fi
  overgang_ligt_stil "$1" "$2" "PostgreSQL 16 staat weer aan, maar de site werd niet klaar"
}
overgang_ligt_stil() {
  echo "[live] de overgang is afgebroken ($2) en de vorige release kwam niet vanzelf terug: $3" >&2
  echo "[live] incidentingreep vereist: PRODUCTION.md, 'Van PostgreSQL 16 naar 19', onder 'Na een onderbreking'" >&2
  exit "$1"
}

# Een pg_dump of pg_restore weigert een server van een andere major. Het
# back-upimage wisselt mee met een release en de database niet, dus na een
# terugval horen ze niet vanzelf bij elkaar. De databasemajor komt uit het image
# van de wacht, dat test/release-hardening.test.js gelijk houdt aan dat van de database.
pg_majors() {
  major='s/^.*(PostgreSQL) \([0-9][0-9]*\).*$/\1/p'
  dump_major="$(docker run --rm --pull never --network none --entrypoint pg_dump "$BACKUP_IMAGE" --version 2>/dev/null | sed -n "$major")"
  db_major="$(compose run --rm --no-deps --entrypoint postgres pg-overgang --version 2>/dev/null | sed -n "$major")"
  [ -n "$dump_major" ] && [ "$dump_major" = "$db_major" ]
}
waarschuw_backup() {
  if pg_majors; then return 0; fi
  echo "[live] LET OP: het back-upimage heeft pg_dump ${dump_major:-onbekend} en de database is PostgreSQL ${db_major:-onbekend}. Zolang dat verschilt komen er GEEN nieuwe back-ups en kan live:restore niets terugzetten" >&2
  echo "[live] dat blijft zo tot een release met een back-upimage van dezelfde major live staat; wat tot dan wel kan, staat in PRODUCTION.md, 'Van PostgreSQL 16 naar 19', onder 'Zonder back-up na een terugval'" >&2
}

opdracht="${1:-}"
case "$opdracht" in
  check)
    cd "$ROOT"
    RTG_LIVE_ENV_FILE="$LIVE_ENV" node scripts/docker/controle.js --publiek
    compose config --quiet
    ;;
  # pg-migratie is dezelfde uitrol met één stap ervoor: de database gaat eerst
  # van PostgreSQL 16 naar 19. Het is een eigen opdracht omdat de site er
  # langer voor stilligt en een mens daar bewust voor kiest.
  deploy|pg-migratie)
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
    pg_poort
    if [ "$opdracht" = "pg-migratie" ]; then
      if [ "$wacht_status" -eq 0 ]; then
        echo "[live] er valt niets over te zetten: deze installatie is al overgezet of nieuw; gebruik deploy" >&2
        exit 64
      fi
      # Het overzetten wist nooit een 19 die niet van een eigen poging is. Is dat
      # de database van deze site, dan zou hij alleen stilvallen: pg-migratie
      # weigert, en er is geen container van 16 om weer aan te zetten. Een
      # container zonder het volume van 16 is niet de oude database.
      oude_db="$(dienst_container postgres)"
      oud_volume="$(docker inspect --format='{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$oude_db" 2>/dev/null || true)"
      if [ -n "$oude_db" ] && [ -z "$oud_volume" ]; then
        echo "[live] er zijn twee databases: deze site gebruikt er een die niet op het volume van PostgreSQL 16 staat, en daar liggen ook nog gegevens. Er is niets stilgelegd of gewisseld" >&2
        echo "[live] kies zelf welke van de twee blijft: PRODUCTION.md, 'Van PostgreSQL 16 naar 19', in de tabel onder 'er zijn twee databases'" >&2
        exit 78
      fi
    fi
    app_id="$(dienst_container app)"
    vorig=""
    if [ -n "$app_id" ]; then
      vorig="$(docker inspect --format='{{.Image}}' "$app_id" 2>/dev/null || true)"
      # Een stilstaande app is alleen een terugweg als hij live is geweest. Een
      # eerste kandidaat die niet klaar werd, staat hier ook gestopt.
      if [ -z "$(compose ps -q app 2>/dev/null || true)" ] && [ "$vorig" != "$(sed -n '1p' "$STATE" 2>/dev/null)" ]; then vorig=""; fi
    fi
    vorig_backup=""
    backup_id="$(dienst_container backup)"
    if [ -n "$backup_id" ]; then vorig_backup="$(docker inspect --format='{{.Image}}' "$backup_id" 2>/dev/null || true)"; fi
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
    vrijgave_na="$(node scripts/live-vrijgave.js)"
    [ "$vrijgave_na" = "$vrijgave" ] || {
      echo "[live] releasebron, READY of kandidaatbewijs veranderde vóór de wissel" >&2
      exit 65
    }
    # De kwalificatie en promotie van deze kandidaat worden bewaard bij zijn
    # actieve record in de artefactketen; lukt dat niet, dan gaat hij ook niet live.
    node scripts/promotieboek.js --archiveer --image-id="$kandidaat_id" \
      --backup-id="$kandidaat_backup_id" --pin="$bewijs_pin" --omgeving="$OMGEVING" || exit 65
    if [ "$opdracht" = "pg-migratie" ]; then
      # De schrijvers en de oude database gaan uit; het overzetten weigert zelf
      # zolang er nog iemand verbonden is. De containers worden alleen
      # gestopt: gaat het mis, dan zet overgang_af precies deze weer aan. Dat
      # moet met docker zelf, want `compose start` eist de wacht van de nieuwe
      # databasedienst en krijgt de oude container daar niet langs
      # (scripts/pgmigratieproef.js, stap 1c). Ze liggen dus vast voor er iets
      # stopt (oude_db al hierboven), en vanaf dan leidt ook een onderbreking
      # naar overgang_af.
      if [ -n "$vorig" ]; then
        oude_rest="$(for dienst in motor app sentinel backup; do dienst_container "$dienst"; done)"
      else
        oude_rest="$(compose ps -q motor app sentinel backup 2>/dev/null || true)"
      fi
      trap 'overgang_af 129 "de terminal viel weg"' HUP
      trap 'overgang_af 130 "onderbroken"' INT
      trap 'overgang_af 143 "onderbroken"' TERM
      echo "[live] de site ligt stil tot de database is overgezet naar PostgreSQL 19" >&2
      migratie_status=0
      compose stop app motor sentinel backup postgres || migratie_status=$?
      if [ "$migratie_status" -eq 0 ]; then
        compose --profile pg-migratie run --rm pg-migratie || migratie_status=$?
      fi
      if [ "$migratie_status" -eq 75 ]; then
        # Een ander is bezig, of een eerdere poging loopt zonder live.sh door.
        # Opruimen zou die overzetting afbreken.
        trap - INT HUP TERM
        echo "[live] er loopt al een overzetting; die is met rust gelaten en de site ligt nog stil" >&2
        echo "[live] wacht tot zij klaar is (docker ps) en draai npm run live:pg-migratie opnieuw: dat zegt dan wat er nog moet" >&2
        exit 75
      fi
      [ "$migratie_status" -eq 0 ] || overgang_af 1 "code $migratie_status"
      trap - INT HUP TERM
      echo "[live] de database is overgezet; de release komt nu op PostgreSQL 19 op" >&2
    fi
    # Image-ID's zijn immutable; een verplaatste lokale tag kan hier niets meer
    # verwisselen tussen controle en `compose up`.
    IMAGE="$kandidaat"
    BACKUP_IMAGE="$kandidaat_backup"
    # De oude hulpserver is nu klaar. Ook bij een gewone uitrol: is live.sh hard
    # afgebroken, dan heeft het overzetten zich zelf afgemaakt en draait hij nog.
    compose --profile pg-migratie rm --stop --force postgres16 >/dev/null 2>&1 || true
    start_status=0
    compose up -d --no-build postgres redis motor app sentinel backup || start_status=$?
    if [ "$start_status" -eq 0 ] && wacht_ready && probe_lokaal; then
      printf '%s\n%s\n%s\n' "$kandidaat_id" "$kandidaat_backup_id" "$bewijs_pin" > "$STATE"
      echo "[live] klaar: $kandidaat ($kandidaat_id) op $APP_URL"
      waarschuw_backup
      node scripts/artefactketen.js noteer-uitgevoerd --soort=promotie --omgeving="$OMGEVING" --auditboek || {
        echo "[live] WAARSCHUWING-ALS-FOUT: de uitrol is gewisseld maar de uitgevoerd-regel kon niet in het auditboek; herstel dit vóór de volgende stap" >&2; exit 70;
      }
    else
      echo "[live] nieuwe release werd niet ready" >&2
      if [ -n "$vorig" ]; then
        IMAGE="$vorig"
        BACKUP_IMAGE="$vorig_backup"
        RTG_RELEASE_BEWIJS_SHA256="$vorige_pin"
        export RTG_RELEASE_BEWIJS_SHA256
        rollback_status=0
        compose up -d --no-build motor app sentinel backup || rollback_status=$?
        if [ "$rollback_status" -eq 0 ] && wacht_ready && probe_lokaal; then
          printf '%s\n%s\n%s\n' "$vorig" "$vorig_backup" "$vorige_pin" > "$STATE"
          echo "[live] automatisch naar de volledige immutable rollbackset teruggezet" >&2
        else echo "[live] ook de rollback werd niet ready; incidentingreep vereist" >&2; fi
        waarschuw_backup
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
    pg_poort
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
    # Zonder --no-deps vervangt Compose eerst de draaiende database door die van
    # deze checkout. Een back-up leest wat er draait en verandert dat nooit.
    compose run --rm --no-deps -e RTG_BACKUP_ONCE=1 backup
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
    pg_poort
    compose up -d --no-build motor app sentinel backup
    wacht_ready && probe_lokaal
    printf '%s\n%s\n%s\n' "$IMAGE" "$BACKUP_IMAGE" "$RTG_RELEASE_BEWIJS_SHA256" > "$STATE"
    echo "[live] volledige immutable rollbackset actief: $doel"
    waarschuw_backup
    node scripts/artefactketen.js noteer-uitgevoerd --soort=rollback --omgeving="$OMGEVING" --auditboek || {
      echo "[live] de rollback is uitgevoerd maar de uitgevoerd-regel kon niet in het auditboek; herstel dit eerst" >&2; exit 70;
    }
    ;;
  restore)
    stamp="${2:-}"
    case "$stamp" in ????????T??????Z) ;; *) echo "[live] geef de exacte back-uptimestamp" >&2; exit 78 ;; esac
    private="${RTG_BACKUP_PRIVATE_KEY_FILE:-}"
    [ -r "$private" ] || {
      echo "[live] sluit het offline medium aan en zet RTG_BACKUP_PRIVATE_KEY_FILE op de privésleutel" >&2
      exit 78
    }
    pg_poort
    # herstel.sh weigert dit verschil zelf ook, maar pas als de site al stilligt.
    pg_majors || {
      echo "[live] het back-upimage heeft pg_restore ${dump_major:-onbekend} en de database is PostgreSQL ${db_major:-onbekend}; daarmee is niets terug te zetten. Er is niets stilgelegd" >&2
      echo "[live] gebruik het back-upimage van dezelfde major als de database: PRODUCTION.md, 'Van PostgreSQL 16 naar 19', onder 'Zonder back-up na een terugval'" >&2
      exit 78
    }
    echo "[live] stop eerst schrijvers en herstel daarna $stamp"
    compose stop app motor backup
    RTG_BACKUP_PRIVATE_KEY_FILE="$private" RTG_RESTORE_STAMP="$stamp" RTG_RESTORE_CONFIRM="HERSTEL-$stamp" compose --profile ops run --rm herstel
    compose up -d postgres redis motor app backup
    wacht_ready
    echo "[live] herstel klaar; controleer nu expliciet een bestaande login en echte naam"
    ;;
  *) gebruik; exit 64 ;;
esac
