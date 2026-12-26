# RTG Systeemwetten — Uniform Fundament & Technische Nulmeting

Dit document legt de technische nulmeting over alle acht architectuurpijlers
vast, maakt expliciet onderscheid tussen **bestaand**, **gedeeltelijk** en
**nieuw**, en beschrijft het gedeelde fundament (`server/kern/systeemwetten/`)
met **RTG Horeca** als eerste referentie-implementatie.

Het doel is geen extra functionaliteit en geen tweede waarheid: het doel is
minder complexiteit voor de mens, onderbouwd door gedeelde systeemwetten en
reproduceerbare tests (`test/systeemwetten-fundament.test.js`).

---

## 1. Technische nulmeting (8 pijlers)

| # | Systeemwet | Bestaand (al gebouwd) | Gedeeltelijk (gat gemeten) | Nieuw in deze architectuur |
|---|---|---|---|---|
| 1 | **Intentieverwerking & gevalideerde capabilities** | `server/kern/stuur/plan.js`, `beleid.js`, `lusstap-plan.js`, `taakbeeld.js`, `public/shared/edge/taakbeeld.js` | `lusstap-plan.js` berekende `gevolg` en `tweeling`, maar `taakbeeld.js` liet ze vallen; `/api/supplier/ai` en `/api/staff/fluister` gaven geen `taak` mee | `server/kern/stuur/taakbeeld-vooruitblik.js` projecteert Plan Twin + gevolg in `taak`; uniforme `taak` + `zonderPlan` over lid (`LIFE`), partner (`WORK`) en personeel (`PDA`) |
| 2 | **Centrale bevoegdheids- & frictielogica** | `server/kern/frictie/motor.js` (`hand`/`assist`/`auto`), `bodem.js`, `stuur/beleid.js` | `server/kern/horeca/rahul-recht.js` gebruikte een losse 3-laags schaal (`mag`/`mensbevestigt`/`verboden`) zonder koppeling op `kern/frictie` | `server/kern/systeemwetten/gezag.js` beeldt domeinlagen af op het ene canonieke `NIVEAUS` uit `kern/frictie` + `bodemVoorPad` (geen zesde schaal) |
| 3 | **Lokale Rust/WebAssembly-verwerking** | `motor/` (zero-dep Rust: `aead.rs`, `sha256.rs`, `grootboek.rs`, `pay.rs`, `kluis.rs`, `magnaat.rs`, `sentinel.rs`); `public/shared/toestel/` (`cel.js`, `manifest.js`, `poorten.js`) | `motor/Cargo.toml` bouwt native server-binaries (`rtg-motor`, `rtg-sentinel`), nog geen `wasm32`-target voor de browser | Eerlijke grens zonder schijn-WASM: pure Rust-kernen (`aead.rs`, `sha256.rs`, `grootboek.rs`) zijn geschikt voor een latere `wasm32`-bouw naast het taakcontract van `TOESTEL.md`; tot die toolchain er staat rekent de browser via WebCrypto (`public/shared/zegelcheck.js`) en `public/shared/toestel/cel.js` |
| 4 | **Dry-run & deterministische simulaties** | `server/kern/stuur/plantweeling.js`, `gevolg.js`, `gevolgcontract/voorspelling.js`, `routes/supplier/horeca/simulation-bridge.js` | Plan Twin bereikte de Edge niet; `POST /api/supplier/horeca/rahul/doe` kende geen droogloop zonder opslagmutatie | Gedeeld droogloop-contract (`uitvoering.droogloopBeeld`, `verandertWerkelijkheid: false`) in zowel Edge `taakbeeld` als Horeca `recht.vooruitblik()` / `droogloop: true` |
| 5 | **Soft-commit, idempotentie & veilige compensatie** | `public/shared/gebaar/gebaar-04c.js` (optimistische veeg + terug), `kern/horeca/correctie.js` & `teruggave.js` (bevroren bedrag, nooit stille delete) | `POST /api/supplier/horeca/rahul/doe` had geen `idempotencyKey` (dubbele klik = dubbele bon/korting); wachtende voorstellen konden niet ingetrokken worden | `server/kern/systeemwetten/uitvoering.js`: `verzoekSleutel`, `idemAfdruk`, `vindIdempotent`, `compensatieContract`; Horeca ondersteunt `idempotencyKey`, soft-commit `actie: 'intrekken'` (append-only `ingetrokken`), en een expliciet compensatiepad per handeling |
| 6 | **Cryptografische herkomst & RTG-Zegel** | `public/shared/zegelcheck.js` (offline Ed25519), `kern/zegelfeiten.js`, `kern/fiscaal/herkomst.js`, `kern/stuur/waarborgcontract.js` | Horeca actiebonnen waren platte JSON-regels zonder cryptografische keten; Edge toonde de gevolg-/contractstand per stap niet | `server/kern/systeemwetten/herkomst.js`: SHA-256 twee-zegelketen (`herkomst` op onveranderlijke aanmaakvelden + `afwikkelingZegel` op latere bevestiging/intrekking), met `verifieerKeten()` |
| 7 | **Continuïteit tussen apparaten** | `public/shared/realtime.js` (SSE + push), `public/shared/edge/blikveld.js`, `kern/horeca/wijk-overdracht.js` | Lid-Edge had `taak`, partner- en PDA-routes gooiden `taak` weg | Zelfde `taak` + `vooruitblik` over Member, Partner en Staff/PDA + SSE-sync (`scope: 'horeca'`) bij bevestigen en intrekken |
| 8 | **Offline verwerking & gecontroleerde synchronisatie** | `public/shared/wachtrij.js` (6 bewezen regels, FIFO, zaak-gebonden, max 200), `public/apps/horeca/pda-lokaal.js`, `routes/supplier/horeca/offline.js` | `wachtrij.js` vereist een vaste idempotentiesleutel, maar `rahul/doe` ontdubbelde herhaalde verzoeken nog niet | Gedeelde idempotentiesleutel-semantiek tussen client-wachtrij (`Idempotency-Key` / `idempotencyKey`) en `uitvoering.vindIdempotent()` op de server |

---

## 2. Gedeeld fundament (`server/kern/systeemwetten/`)

Elke RTG-app sluit aan op vier kleine, pure modules zonder externe afhankelijkheden:

1. **`gezag.js`** — beeldt elke domeinlaag af op het ene canonieke `NIVEAUS` uit `server/kern/frictie` (`hand`, `assist`, `auto`) en dwingt `bodemVoorPad()` af.
2. **`herkomst.js`** — levert een SHA-256 hashketen met twee gebonden zegels (`herkomst` voor aanmaak, `afwikkelingZegel` voor bevestiging/intrekking), zodat ook uit-volgorde bevestigingen de keten intact laten terwijl elke manipulatie aan aanmaak of afwikkeling direct faalt op `verifieerKeten()`.
3. **`uitvoering.js`** — levert het uniforme droogloop-contract (`verandertWerkelijkheid: false`), idempotentiesleutel-normalisatie en -herkenning, en expliciete compensatiecontracten.
4. **`../stuur/taakbeeld-vooruitblik.js`** — projecteert de bestaande `gevolg`-voorspelling en `plantweeling` naar het Edge-`taakbeeld`, en deelt `zonderPlan` voor alle drie de AI-werelden.

---

## 3. Referentie-implementatie: RTG Horeca

RTG Horeca (`server/kern/horeca/rahul-register.js`, `rahul-recht.js`, `server/routes/supplier/horeca/rahul.js`, `public/apps/horeca/beheer-rahul.js`) past alle systeemwetten concreet toe zonder een tweede route- of rechtenmodel toe te voegen:

- **Droogloop:** `POST /api/supplier/horeca/rahul/doe` met `{ droogloop: true, handeling, gegevens }` levert direct oordeel, canoniek frictieniveau en compensatiepad terug met nul opslagmutaties en nul bonnen.
- **Idempotentie:** herhalen met dezelfde `idempotencyKey` (body of `Idempotency-Key`-header) geeft exact dezelfde bon terug (`herhaald: true`) zonder dubbele korting of dubbele bon.
- **Soft-commit intrekken:** `POST /api/supplier/horeca/rahul/bevestig` met `{ bonId, actie: 'intrekken', reden }` zet een wachtend voorstel append-only op `ingetrokken` en blokkeert latere bevestiging.
- **Zegelketen:** `POST /api/supplier/horeca/rahul/bonnen` verifieert de volledige keten en rapporteert `keten` + `ketenGeldig` in de manager-UI (`beheer-rahul.js`).

---

## 3b. Doorgetrokken naar de lanceerbare kern: RTG Geld & TravelOS

Dezelfde vier modules uit `server/kern/systeemwetten/` draaien zonder kopieën ook op **RTG Geld** en **TravelOS**:

- **RTG Geld (`server/kern/geldbeleid/actielog.js`, `index.js`, `server/routes/geld.js`):**
  - Elke beleidsregel projecteert zijn centrale frictieniveau uit `kern/frictie` (`frictie`) en expliciet compensatiepad (`compensatie`).
  - `POST /api/geld/beleid/zet` ondersteunt `{ droogloop: true }` met nul opslagmutaties en nul logregels.
  - Het append-only actielog (`POST /api/geld/actielog`) is cryptografisch geketend (`herkomst`) en levert geverifieerde `keten` + `ketenGeldig`.
- **TravelOS (`server/kern/reisgezelschap-instemming.js`, `reisgezelschap-werkruimte.js`, `server/routes/reis-opgave.js`):**
  - `POST /api/reis/gezelschap/voorstel/leg` ondersteunt `{ droogloop: true }` (toetst alle groepsvoorwaarden met nul opgeslagen versies).
  - Bevroren voorstelversies zijn cryptografisch geketend (`herkomst` + `afwikkelingZegel` bij intrekken), met `ketenGeldig` in het gedeelde groepsbeeld en canonieke `frictie` + `compensatie` in de werkruimte.

---

## 4. Reproduceerbare bewijsvoering

Alle claims worden getoetst in:
- `node --test test/systeemwetten-fundament.test.js`
- `node --test test/taakbeeld.test.js test/taakbeeld-lezen.test.js test/taakbeeld-model.test.js`
- `node --test test/horeca-rahul.test.js test/geldbeleid.test.js test/reisgezelschap-instemming.test.js`
- `npm run pr:ready:voorbereiding` en `node scripts/gezag.js`
