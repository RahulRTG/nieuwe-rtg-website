# Drop-broninspectie voor RTG Link

Status: gebouwd en gericht getoetst, nog niet gemonteerd in de scanner.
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
geen inhoud, namen, bronobject-ID, grant, ontvangstbon, downloadadres of knop
voor uitvoering. Iedere inspectie leest opnieuw. De context wordt vóór en na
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

## Nog nodig voor de scanner

De adapter is niet geregistreerd in Link en er is geen nieuwe HTTP-route.
Voor montage blijven nodig: bestaande ledenauth door de Link-resolverketen,
een passende code uit de bestaande capabilityeigenaar, actuele ontvangerprojectie
en expliciete doorgeleiding naar de afzonderlijke Bestanden-bevestiging.
Een generieke capabilityknop mag die domeinbevestiging niet vervangen.

Alle gegevens blijven synthetisch. Geen COPY, transport, E2EE, PostgreSQL- of
browserkwalificatie, nieuwe autoriteit, productieactivering, merge of deployment.
De brede CI-blokkades voor financiële herkomst en volledige routedekking blijven
open; deze deelproef verklaart het platform niet vrijgegeven.
