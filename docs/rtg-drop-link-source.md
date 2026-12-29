# Drop-broninspectie voor RTG Link

Status: gekoppeld aan Link; gerichte ketenproeven uitgevoerd, brede kwalificatie open.
Basis: `593b1309d90de98c9eaaf257f04fcd5d9c2d9e7f` van PR #810.
De uitvoering blijft in deze werkstroom; dit document draagt geen taak over.

## Gedrag

De adapter `server/kern/bestanden-drop-link-inspect.js` leest de bestaande
Bestanden-bron via `drop.execute(..., 'inspect', ...)`. De verwijzing bevat alleen
intent-ID, statusversie en bevestigingsdigest. De context komt van de server:
actor, sessiebinding en een synchrone actuele bevoegdheidscontrole.

Bestanden geeft bij inspectie nu expliciet `enabled` terug. De beheerinspectie
blijft beschikbaar bij een gesloten pilot; de Link-adapter vereist strikt
`enabled === true` en `ok === true`. Productie en onbekende omgevingen blijven
gesloten. De domeinpoort controleert beschikbaarheid binnen haar transactie.

De bronweergave vermeldt de opgeslagen beleidsversie van het aanbod. Voorheen
vulde zij altijd de huidige constante in. Een aanbod onder oud beleid leek zo
actueel. De adapter kan het nu correct weigeren. De bestaande read- en
acceptatiepoorten blijven eigenaar van het uiteindelijke toegangsbesluit.

Alleen de exacte ontvanger van een actueel OFFERED-aanbod met de verwachte
versie, digest, protocol en beleidsversie krijgt een minimale kaart. Die bevat
geen inhoud, namen, bronobject-ID, grant, ontvangstbon of downloadadres. Link
toont alleen een vervolg naar Bestanden, zonder uitvoeringsknop. Iedere inspectie leest opnieuw. De context wordt vóór en na
het wachten getoetst. Inspectie bevestigt niets en geeft geen leesrecht.

## Uitgevoerde proeven

Node 26.15.0, onder het lokale voorbereidingsslot:

```sh
node --test test/bestanden-drop-link-inspect.test.js test/bestanden-drop.test.js test/bestanden-drop-http.test.js
```

39 geslaagd, 0 gefaald, 0 overgeslagen: 10 adaptertests, 13 bestaande kerntests
en 16 bestaande HTTP-tests. De adaptertests omvatten zowel bronstubs als de
echte Drop-kern met een gecontroleerde transactiefixture. De HTTP-suite gebruikt
de echte sessiepoorten en SQLite, maar monteert de nieuwe adapter niet.

De eerste ronde faalde op de test voor een gewijzigde bron/beleid: de adapter
kreeg 200 in plaats van 404. Na herstel van de beleidsweergave slaagt dezelfde
ronde. De logs staan buiten de checkout als `rtg-drop-link-source-tests.log`
(eerste ronde: 38/39) en `rtg-drop-link-source-green.log` (39/39).

De drie voorafgaande registersuites uit PR #810 zijn op hun eigen basiscommit
ook uitgevoerd: 34 geslaagd, 0 gefaald, 0 overgeslagen. Dat is afzonderlijk bewijs
en geen volledige CI-uitslag voor deze nieuwe bronwijziging.

## Herstel van de broninventarissen

De [GitHub-run op e7c4cc9638](https://github.com/RahulRTG/nieuwe-rtg-website/actions/runs/52042830537)
stopte bij twee huisregels: OBJECTMODEL en COMMERCE telden de nieuwe adapter
nog niet mee. De bestaande meetprogramma's hebben de registers bijgewerkt:
3521 naar 3522 bestanden; COMMERCE telt 839 naar 840 bronmodules als domeinen.
De koopbare vormen, vergelijkingsdrempels en normen zijn niet gewijzigd.

Op 27 december 2026 zijn onder het voorbereidingsslot met Node 26.15.0
`test/objectmodel.test.js` en `test/commerce.test.js` uitgevoerd: 23 geslaagd,
0 gefaald, 0 overgeslagen. Daarna slaagde `node scripts/check.js` volledig.
Logs buiten de checkout: `rtg-drop-source-register-tests.log` en
`rtg-drop-source-house-check.log`. Dit betreft inventarisconsistentie en
statische huisregels; de eerder gemeten 39 gedragstoetsen zijn niet opnieuw
uitgevoerd omdat de uitvoerbare code ongewijzigd bleef.

De [afzonderlijke basisrun op 593b1309d9](https://github.com/RahulRTG/nieuwe-rtg-website/actions/runs/52042252044)
haalde 795 van 798 registertests. Open blijven: 251 niet-volgbare geldvormen
bij een maximum van 182, 39 ongedekte routes van 5752 en de daardoor
achterhaalde kantoorweergave. Dit is bewijs op de basiscommit, geen volledige
CI-uitslag voor PR #811. Het gerichte Drop-routejournaal vervangt de volledige
routedekkingsmeting niet.

## Montage in Link

Vervolgbasis: `8e0a5fbae0f63d535e189a958a91fcbe3a48a501`.
Bestanden registreert `bestanden.inspectie` bij de bestaande capabilityeigenaar.
Alleen de afzender kan voor een bevestigd OFFERED-aanbod met exacte versie en
digest een twee minuten geldige code uitgeven. De bestaande codeopslag,
ondertekenaar, uitgifterem en intrekking blijven eigenaar van de drager.

De ledenrol van `/api/link/los` leent de bestaande ledenpoort. Zij geeft uitsluitend
servercontext door: actor, sessie-afdruk en de actuele bevoegdheidscontrole voor
Bestanden. Overige scannerrollen houden hun bestaande poort; zij krijgen geen
Drop-projectie. De inspectiehook leest telkens de domeinbron. Algemene
capabilityacceptatie weigert inspectiecodes vóór een claim of domeineffect.

Bestanden toont een QR en een selecteerbare tekstcode. Verbergen van de pagina,
sessiewisseling, verval en een niet meer aangeboden intent wissen de zichtbare
code. De scannerhandeling opent eerst de bestaande inspectiepoort en navigeert
naar Bestanden. Daar moet de ontvanger nog de volledige intentie bekijken en
expliciet accepteren. Een code is geen grant en geen acceptatiebewijs.

Een echte HTTP-regressie vond dat een transportcache met dezelfde herhaalsleutel
na acceptatie nog de oude Link-kaart kon tonen (200 in plaats van 404). De
bestaande `ontvangst-operatiepad`-uitsluiting omvat nu `/api/link/los`, zodat de
drie voorliggende transportlagen telkens actuele sessie en bron laten toetsen.
De mislukte ronde staat in `rtg-drop-link-cache-test.log` buiten de checkout.

De eerste gekoppelde ronde telde 132 tests: 131 geslaagd, 0 gefaald en 1
browserproef overgeslagen wegens een niet gevonden Playwright-runtime. Met de
reeds geinstalleerde Playwright 1.62.1 en Chromium is die browserproef daarna
apart uitgevoerd: 1 geslaagd, 0 overgeslagen. Zij bedient echte Drop-controls,
maakt een QR, inspecteert via HTTP en trekt toegang in via Consent Center.
Dit is een mobiele Chromium-opstelling met synthetische gegevens, geen fysieke
camera- of PWA-kwalificatie. Logs: `rtg-drop-link-chain-green.log` en
`rtg-drop-link-browser.log` buiten de checkout.

De aanvullende ronde slaagde met 14 tests, 0 gefaald en 0 overgeslagen:
werkelijke scannerbediening, navigatie naar de volledige Bestanden-pagina,
HTTP-herhaling met body- en headersleutel, vijf sessie/boardroomwijzigingen tijdens
bronwacht en zeven inspectiecontractproeven. Log: `rtg-drop-link-scanner-browser.log`.
Deze ronde overlapt de eerdere proeven; de aantallen worden niet opgeteld.

De definitieve bouwronde op 27 december 2026 gebruikt Node 26.15.0 en de
projectversie Playwright 1.66.1, met expliciet aangewezen reeds geinstalleerde
Chromium 160.0.8195.19 (cache 1259). De door Playwright verwachte browser 1260
was niet aanwezig; dit is dus geen bewijs voor die gepinde browserdistributie.

De regressie- en inventarisronde haalde 125/125 tests zonder overslaan, inclusief
de echte HTTP-keten, scanner/Bestanden-browserketen en de drie transportcaches.
Na herbouw van appstempel, serviceworker-cache en het daadwerkelijk vastgelegde
websitebeeld haalde de taalronde 27/27 en de laatste register/browserronde 32/32.
De statische huisregels slaagden. Logs buiten de checkout:
`rtg-drop-link-verification.log`, `rtg-drop-link-language-final.log`,
`rtg-drop-link-register-final.log` en `rtg-drop-link-house-final.log`.
De rondes overlappen; hun aantallen vormen geen totaal. Volledige taalvrijgave
blijft false. De huisregels melden 912 vervallen APPWERKT-bewijzen; een nieuwe
volledige appmeting en releasekwalificatie zijn nog vereist.

Alle gegevens blijven synthetisch. De latere COPY-server- en browserproeven
staan in `docs/rtg-drop-pilot.md`. Transport, E2EE, volledige PostgreSQL-HTTP-,
browser- en tenantkwalificatie blijven werk uit de volgende fasen. De volledige
twintig capabilityprofielen en vijf ontwikkelfasen zijn niet afgerond. Geen
productieactivering, merge of deployment. De brede CI-blokkades voor financiële
herkomst en volledige routedekking blijven open.

De opvolgende PostgreSQL-opslagproef en duurzaamheidsreparatie staan in
`docs/rtg-drop-pilot.md` onder PostgreSQL-opslag. Dit sluit alleen die gerichte
opslagproef; overige kwalificatiepoorten blijven open.

De daaropvolgende echte PostgreSQL-HTTP-proef omvat ook Link-uitgifte/inspectie
en Consent Center, inclusief rollback bij een geweigerde auditschrijving.
Zie de gerichte PostgreSQL-HTTP-keten in `docs/rtg-drop-pilot.md`; dit is geen
volledige cluster- of releasekwalificatie.
