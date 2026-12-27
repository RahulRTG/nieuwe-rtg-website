# Link wacht op het actuele bronbesluit

Status: kleine geïmplementeerde Link-correctie met gerichte tests; geen activering
van Drop via scanner, geen volledige CI- of productievrijgave.

## Basis en gewijzigde grens

Basis: `267d6f855c87838b766af520284bb1beb11aec55`, gepubliceerd in PR 808.
Vervolgtak: `codex/rtg-link-async-source-20261227`.

De bestaande domeincontrole `def.nog(opdracht)` in `server/kern/link/cap-in.js`
bepaalt of een capability nog naar een geldig domeinobject verwijst. Voorheen
werd die functie synchroon beoordeeld. Een Promise was daardoor onmiddellijk
waarachtig, ook als het latere bronbesluit negatief was. Kijken kon al een kaart
leveren; aanvaarden kon al claimen en uitvoeren.

`openen` wacht nu op het bronbesluit vóór kaartweergave of claim. Alleen boolean
`true` laat door. Een negatieve, ontbrekende of verkeerd gevormde uitkomst geeft
het bestaande generieke 404-antwoord. Een synchrone fout of
Promise-reject geeft een begrensd 503-antwoord zonder interne foutdetails. Die
bronfout bevat bewust geen codeverwijzing: hij mag niet via het bestaande
hervatpad alsnog een claim starten. Er wordt geen nieuwe autorisatie of opslag
gebouwd. De bestaande synchrone booleancontrole blijft ondersteund.

Link blijft eigenaar van de capabilitylevenscyclus; het domein blijft eigenaar
van het bronbesluit en de uitvoering. De bestaande handeling zonder `nog` en het
bestaande hervatpad na een verlopen token zijn niet gewijzigd. Deze correctie
maakt geen nieuwe garantie dat een eerder bronbesluit atomair blijft gelden tot
het uiteindelijke domeineffect; daarvoor blijft de domeinpoort verantwoordelijk.

## Uitgevoerde proeven

Node 26.15.0, de rondes onder het bestaande hostslot:

- Rode uitgangsmeting op ongewijzigde basisbron: twee geselecteerde tests falen
  met `ERR_ASSERTION`: kijken en aanvaarden antwoorden voordat de wachtende
  negatieve broncontrole is afgerond. Selectie: `awaits .* source false`.
- Nieuwe regressiesuite na uitbreiding: 61 geslaagd, 0 gefaald, 0 overgeslagen. Controleert
  wachten vóór kaart/claim, async true/false/reject, synchrone true/false/fout,
  ongeldige tokens, ontbrekende optionele bronhook en het bestaande hervatpad.
  Daarvan zijn 44 gevallen de strikte booleancontrole: elf ongeldige resultaten,
  synchroon en asynchroon, voor kijken en aanvaarden.
- Rode boolean-uitgangsmeting op broncommit `8164f052a6`: vier geselecteerde
  tests falen met `ERR_ASSERTION` (200 in plaats van 404) wanneer de bron de
  tekst `true` teruggeeft. Selectie: `denies nonboolean .* source true string`.
- Bestaande `test/linkcap-credential.test.js`: 7 geslaagd, 0 gefaald,
  0 overgeslagen. Gebruikt de bestaande capabilityimplementatie, ondertekenaar
  en eenproces-collectieweg; omvat gelijktijdige aanvaarders, herstel na weigering,
  claimherstel, intrekking en verval.

De nieuwe tests gebruiken de echte `cap-in` met gecontroleerde bron- en
opslagfixtures. De bestaande suite gebruikt de eenprocesopslag; dit is geen
PostgreSQL-, HTTP-, browser- of volledige betalingsketenproef. De rode en groene
logs staan buiten de checkout als `rtg-link-async-source-{red,green,compat}.log`.
Een afzonderlijk manifest bindt die logs aan commit en bestandshashes.
De aanvullende booleanronde staat in `rtg-link-source-boolean-{red,green,compat}.log`.

Reproduceer de groene rondes met:

```sh
node --test test/linkcap-async-source.test.js
node --test test/linkcap-credential.test.js
```

## Relatie met RTG Drop

Dit is een voorwaarde voor een toekomstige actuele Drop-inspectie via Link,
geen montage ervan. De eerder gebouwde, ongemonteerde inspectieadapter staat
apart op `codex/rtg-drop-link-inspect-20261227`; hij is niet in deze tak opgenomen.
De echte montage vereist nog een servergebonden actuele sessiecontext door de
bestaande Link-keten, exacte ontvanger/revisie/digestcontrole, releasebeleid en
expliciete aansluiting op de afzonderlijke Bestanden-bevestiging.

De productiecorrectie raakt uitsluitend `server/kern/link/cap-in.js`; het
bronhookcontract is verduidelijkt in `server/kern/link/handelingen.js`. De nieuwe
regressietest, dit document en de afgeleide inventarissen horen erbij. Auth,
Consent, Diner, routes, transport en CI zijn niet gewijzigd. De oorspronkelijke
synthetische Drop-beperking blijft gelden.

## GitHub-controle en afgeleide inventarissen

GitHub-run `52034757612` op PR #810 stopte bij `huisregels`: `ARCHITECTUUR.md`,
`BEWIJS.md` en `FUNCTIES.md` telden het nieuwe testbestand nog niet mee. De
zeventien voorafgaande preflightstappen slaagden; de stappen vanaf `registers`
zijn niet uitgevoerd. Dit is geen geslaagde volledige CI-ronde.

De drie bestanden zijn opnieuw gegenereerd met `scripts/kaart.js`,
`scripts/bewijs.js` en `scripts/functielijst.js`. Het bewijsregister telt statische
`test(...)`-aanroepen: zeven in dit bestand. De lussen leveren 61 gevallen
tijdens uitvoering. De beschrijving in de testkop maakt dat onderscheid zichtbaar.
De regeneratie registreert geen nieuwe runtime-uitslagen of productiegeschiktheid.

## Aanvullende HTTP- en routewaarneming

Run `52037212799` op de volgende PR-kandidaat haalt alle achttien preflightstappen
tot en met `huisregels`. De registerronde slaagt niet: 786 van 792 tests slagen,
zes falen. De meldingen betreffen `doorbelasting`, `EXPERIENCEWERKT.json`,
`GASTSPLITSING.json`, `MAKERS.json` en twee controles op routedekking. Het
dekkingsregister mist 39 routes, waaronder de acht Drop-routes. De norm voor
herleidbare geldvormen is eveneens overschreden (251 tegenover maximaal 182);
die grens is niet aangepast.

Daarom is de bestaande Drop-HTTP-suite afzonderlijk gedraaid met het echte
serverroutejournaal aan. De inboxassertions zijn uitgebreid: een concept is niet
zichtbaar voor de ontvanger, een aanbod wel, en een buitenstaander ziet het niet.
De ronde slaagt met 16 tests, zonder fouten of overgeslagen tests, op Node
26.15.0 met SQLite en synthetische gegevens. Alle acht Drop-routes komen in het
journaal voor, ieder ook met een 2xx-waarneming. De suite toetst daarnaast
afzonderlijke bevestigingen, weigering, intrekking en begrensde retries via
de bestaande sessie- en domeinpoorten.

`rtg-drop-http-evidence.json` naast dit document bevat de bronbestandshashes,
testaantallen, beperkingen en de hash van `rtg-drop-http-routejournal.log`.
Dat journaal is een ongewijzigde serverwaarneming uit deze ene ronde.
`DEKKING.json` is niet vervangen: deze deelmeting levert geen bewijs voor de
overige routes of voor een volledige actuele CI-ronde. De zes genoemde
registerfouten blijven dus open totdat hun eigen bewijs is aangevuld of de
onderliggende oorzaak is opgelost. De Drop-scanner is nog niet aangesloten.

## Herafleiding van drie registers

Op broncommit `e55ab4b4e6` zijn de bestaande generators voor gasttoegang, makers
en Experience opnieuw uitgevoerd, alle met exitcode 0. De volledige broninvoer
van die generators was aanwezig; de codestand was schoon. De aanpassingen zijn:

- `GASTSPLITSING.json`: 138 gastcontroles, waaronder 33 expliciete
  onderscheidingen tussen bezoeker en account. De vervallen vermelding en
  verschoven regelnummers volgen de huidige `lid-auth.js` en Bestanden-route.
- `MAKERS.json`: 36 vormen in dezelfde 111 bestanden van acht makers, met
  dezelfde drempel 0,6 en hetzelfde ene paar met gedeelde kern.
- `EXPERIENCEWERKT.json`: alleen de bronvingerafdruk verandert. Status,
  bewijsdekking en kwalificatie blijven ongewijzigd.

De gerichte testopdracht voor deze drie registers kon in deze ronde niet
starten doordat het lokale voorbereidingsslot bezet bleef. Exitcode 0 van de
generators is geen geslaagde registertestsuite. De nieuwe GitHub-ronde moet de
registervergelijkingen nog bevestigen. De financiële herkomstnorm en volledige
routedekking zijn met deze herafleiding niet opgelost.
