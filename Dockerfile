# syntax=docker/dockerfile:1.7
# Bouw de Rust-motor los van de kleine Node-runtime-image. Cargo gebruikt het
# vastgezette Cargo.lock; de uiteindelijke container krijgt alleen de binary.
FROM rust:1.99-slim@sha256:f6c4a35d21dbb3c89d7a8d056c193e94fc09037f2b58dd858b09c39a47dd02d7 AS motor-builder
WORKDIR /src/motor
COPY motor/Cargo.toml motor/Cargo.lock ./
COPY motor/src ./src
# De tests draaien vóór publicatie in CI en in de repositorykeuring. Een image-
# rebuild hoeft ze niet bij iedere bronwijziging opnieuw te compileren. De twee
# caches maken ook een koude dependencyronde herbruikbaar zonder in de runtime
# terecht te komen.
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/motor/target \
    cargo build --release --locked && \
    cp /src/motor/target/release/rtg-motor /tmp/rtg-motor && \
    cp /src/motor/target/release/rtg-sentinel /tmp/rtg-sentinel

# De back-upsidecar gebruikt pg_dump uit het officiële PostgreSQL-image en
# alleen de OpenSSL-CLI extra. Daarmee kan hij naar een publieke sleutel
# versleutelen zonder ooit de offline privésleutel te bezitten.
# De major volgt de database in Compose. Een pg_restore 19 stuurt onder
# andere transaction_timeout, dat PostgreSQL 16 weigert. De echte terugzetproef
# in CI bewaakt de combinatie, niet alleen het kunnen maken van een dump.
FROM postgres:16-alpine@sha256:cf78e76683b9ca8c5733cbbdce6c9262b45b6767934dd0a95e671f9a0fc20685 AS backup-runtime
# De basis staat op zijn digest en verandert dus nooit. Zonder `apk upgrade` nam een
# herbouw na een beveiligingsmelding daarom de oude pakketten gewoon weer mee.
# gosu (en su-exec, dat ernaar wijst) is voor het startscript van een databaseserver.
# Hier gebruikt niets dat script, Alpine werkt gosu niet bij en de
# kwetsbaarheidsscan zou er elke keer op zakken.
RUN apk upgrade --no-cache \
 && apk add --no-cache openssl \
 && rm /usr/local/bin/gosu /usr/local/bin/su-exec
COPY scripts/docker/backup.sh /usr/local/bin/rtg-backup
COPY scripts/docker/herstel.sh /usr/local/bin/rtg-herstel
COPY scripts/docker/backup-envelop.sh /usr/local/bin/rtg-backup-envelop
COPY scripts/docker/backup-controle.sh /usr/local/bin/rtg-backup-controle
COPY scripts/docker/backup-sleutel.sh /usr/local/bin/rtg-backup-sleutel
# Wat scripts/herstelkit.js naast het bestandssysteem van dit image in een
# herstelkit legt. Het zit in het image, zodat kit en gereedschap altijd bij
# elkaar horen en samen door de releaseproef zijn gegaan.
COPY scripts/docker/herstel-offline.sh /usr/local/share/rtg-herstelkit/herstel-offline.sh
COPY scripts/docker/herstelkit-leesmij.md /usr/local/share/rtg-herstelkit/LEESMIJ.md
# De zelftest maakt en opent een hybride envelop met precies de OpenSSL die dit
# image kreeg. Levert Alpine ooit een andere reeks dan de gevalideerde, of kan
# die ML-KEM of ML-DSA niet, dan mislukt de BOUW en niet de back-up van morgen.
# /stand is het kleine volume waarop de sidecar zijn stand aan de app laat zien.
# /app-data en /motor-data zijn hier van uid 1000, zodat Docker dat overneemt op
# een vers volume: op een lege server is het herstel de eerste die ze ziet, en
# het draait niet als root.
RUN chmod 0555 /usr/local/bin/rtg-backup /usr/local/bin/rtg-herstel /usr/local/bin/rtg-backup-envelop \
      /usr/local/bin/rtg-backup-controle /usr/local/bin/rtg-backup-sleutel \
 && mkdir -m 1777 /stand \
 && install -d -m 0700 -o 1000 -g 1000 /app-data /motor-data \
 && /bin/sh /usr/local/bin/rtg-backup-controle zelftest
COPY scripts/docker/eap-herstelblokkade.sh /usr/local/bin/rtg-eap-herstelblokkade
COPY scripts/docker/eap-herstelarchief.sh /usr/local/bin/rtg-eap-herstelarchief
RUN chmod 0555 /usr/local/bin/rtg-eap-herstelarchief /usr/local/bin/rtg-backup /usr/local/bin/rtg-herstel /usr/local/bin/rtg-eap-herstelblokkade

# RTG / RTFoundation productie-image.
# Node 26: dezelfde major als CI draait, zodat de GELEVERDE runtime ook de
# beproefde is. node:sqlite laadt hier zonder vlag (dat is zo sinds 22.13,
# vandaar dat --experimental-sqlite uit de hele boom is); de ondergrens staat
# in package.json (engines) en wordt afgedwongen in server/server.js, vóór
# het eerste require.
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS node-basis

# DE KALE BASIS: wat de server zelf nodig heeft, en verder niets. Van de tachtig
# HIGH-meldingen op de Node-basis zat bijna alles in gereedschap dat hier nooit
# draait: npm met zijn pakketten, apt, perl, tar, mount en login. Wat er niet in
# zit, hoeft niemand te beoordelen en kan een inbreker niet gebruiken.
# De lijst zegt wat BLIJFT: komt er in een volgende basis een pakket bij, dan gaat
# het vanzelf weg. Is een pakket van de lijst er niet meer, dan mislukt de bouw.
#   coreutils      sha256sum, cat en rm: live.sh, uitrol.js en herstel.sh roepen ze aan
#   dpkg           de stuklijst leest hiermee wat er in het image zit (imageherkomst.js)
#   dash           de RUN-regels hieronder
#   de lib-namen   wat node, coreutils en dpkg inladen
# Niets in dit image mag als een ander draaien, dus de setuid-bits gaan er ook af.
FROM node-basis AS app-kaal
RUN set -eu; \
    houden='base-files base-passwd coreutils dash debianutils dpkg gcc-14-base libacl1 libatomic1 libattr1 libc6 libcap2 libgcc-s1 libgmp10 libmd0 libpcre2-8-0 libselinux1 libssl3t64 libstdc++6 libzstd1 openssl-provider-legacy tzdata zlib1g '; \
    weg=''; \
    for p in $(dpkg-query -W -f='${Package}\n'); do \
      case " $houden" in *" $p "*) ;; *) weg="$weg $p" ;; esac; \
    done; \
    rm -rf /usr/local/lib/node_modules /usr/local/include/node \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/docker-entrypoint.sh; \
    find / -xdev -perm /6000 -type f -exec chmod a-s {} +; \
    for p in $weg; do \
      rm -f "/var/lib/dpkg/info/$p".prerm "/var/lib/dpkg/info/$p".postrm \
        "/var/lib/dpkg/info/$p":*.prerm "/var/lib/dpkg/info/$p":*.postrm; \
    done; \
    dpkg --purge --force-all $weg > /tmp/weg.log 2>&1 || { cat /tmp/weg.log; exit 1; }; \
    over="$(dpkg-query -W -f='${Package} ')"; \
    [ "$over" = "$houden" ] || { echo "de kale basis bevat iets anders dan afgesproken: $over"; exit 1; }; \
    rm -rf /tmp/* /var/cache/* /var/log/* /var/lib/apt

# Vanaf een leeg image, zodat de weggehaalde bestanden ook niet meer in een
# onderliggende laag staan.
FROM scratch AS app-basis
COPY --from=app-kaal / /
ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

# npm draait alleen hier, en deze trap levert niets af. Het project heeft GEEN
# afhankelijkheden (ook de minifier is eigen code), dus dit installeert niets.
# We doen het toch: npm ci faalt als de lockfile en package.json uit elkaar
# lopen, en dat is precies de bewaking die we willen.
FROM node-basis AS lockcontrole
WORKDIR /slot
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

FROM app-basis AS app-runtime

ENV NODE_ENV=production
# Threadpool voor scrypt (wachtwoord-hashing): server.js zet hem standaard op
# het aantal CPU-kernen van de host. Alleen expliciet zetten als je wilt afwijken:
#   docker run -e UV_THREADPOOL_SIZE=8 ...
WORKDIR /app

# Uit de lockcontrole, zodat de bouw daar niet omheen kan.
COPY --from=lockcontrole /slot/package.json /slot/package-lock.json ./

# Alleen expliciete, door het inhoudsbewijs gekende bron. `COPY . .` nam ook
# ontwerpbestanden, lokale artefacten en ongehashte rootregisters mee; dan kon
# de runtime veranderen zonder dat Sentinel het zag. Root-JSON wordt hieronder
# bewust volledig meegenomen en door release-bewijs.js volledig gehasht.
COPY server ./server
COPY public ./public
COPY scripts ./scripts
COPY motor/Cargo.toml motor/Cargo.lock ./motor/
COPY motor/src ./motor/src
COPY deploy ./deploy
COPY *.json ./
COPY index.html Dockerfile .dockerignore docker-compose.yml docker-compose.live.yml .env.example ./
COPY VERWERKINGSREGISTER.md DATALEK.md ./
COPY --from=motor-builder /tmp/rtg-motor /app/rtg-motor
COPY --from=motor-builder /tmp/rtg-sentinel /app/rtg-sentinel

# Frontend-build: minify de serveerbare JS naar public/dist/min en stempel de
# service-worker caches. Alles met eigen scripts, dus niets om achteraf te
# snoeien. Rechtstreeks met node: npm zit niet in dit image.
RUN node scripts/build.js

# Inhoudsbewijs in het image: na uitrol kan exact worden gecontroleerd welke
# Node-bron, frontend-build en Rust-binary deze container draagt.
ARG RTG_RELEASE_COMMIT
RUN node -e "if(!/^[a-f0-9]{40,64}$/i.test(process.env.RTG_RELEASE_COMMIT||''))throw Error('RTG_RELEASE_COMMIT ontbreekt: bouw productie-images alleen via de vrijgaveketen')"
RUN RTG_RELEASE_COMMIT="$RTG_RELEASE_COMMIT" node scripts/release-bewijs.js --uit /app/release-bewijs.json

# Data en back-ups op een volume, zodat ze een herbouw van de container
# overleven. De niet-root gebruiker 'node' moet erin kunnen schrijven.
RUN mkdir -p /app/server/data /app/motor-data /app/sentinel-data && \
    chown -R node:node /app/server/data /app/motor-data /app/sentinel-data /app/rtg-motor /app/rtg-sentinel
VOLUME ["/app/server/data"]

# Nooit als root draaien.
USER node

STOPSIGNAL SIGTERM

EXPOSE 3000 3100

# Container-gezondheid: de load balancer/orchestrator gebruikt /api/health.
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

# node:sqlite laadt sinds Node 22.13 zonder vlag; server.js start direct.
CMD ["node", "server/server.js"]
