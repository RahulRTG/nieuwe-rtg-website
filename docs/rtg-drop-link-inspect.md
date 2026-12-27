# Drop via RTG Link: actuele inspectie vóór bevestiging

Status: gebouwde, **niet gemonteerde** inspectieadapter. Vijf gerichte tests zijn
geslaagd op Node 26.15.0 onder het gedeelde hostslot; nul overgeslagen.
Geen productievrijgave of nieuwe beschikbare schermfunctie.

## Basis en afbakening

Vervolgtak `codex/rtg-drop-link-inspect-20261227` begint op
`438dccf2411bc8e7912f45433705debe033fd6fe` van concept-PR 809.
De centrale integrator beheert de gezamenlijke kandidaat inclusief Consent,
Diner, autorisatie, credentialclassificatie en registers. Deze vervolgstap wijzigt
uitsluitend drie nieuwe bestanden; overname vereist aansluiting op die kandidaat.

Dit is een deelstap van het bestaande SHARE-profiel: een geadresseerde inspecteert
het bestaande synthetische aanbod. Geen COPY, REQUEST, nieuw grantregister,
QR-parser, tokenuitgifte of transport. Geen echte documenten.

## Ingeziene aansluitpunten

- `server/kern/link/register.js` gebruikt de gedeelde RTGCode-parser en dyncode.
  Een nieuwe Drop-parser zou dezelfde verantwoordelijkheid dupliceren.
- `server/kern/link/cap.js` roept `def.lees` asynchroon aan, maar bewaart de
  beschrijving uit `def.beschrijf` bij uitgifte.
- `server/kern/link/cap-in.js` leest de capability uit de bron. `def.nog` wordt
  synchroon aangeroepen; `capKijk` toont `kaartVan(r.cap)` en berekent `mag` uit
  de toegestane rol. Dat levert nog geen actuele Drop-bronprojectie voor de
  exacte ontvanger. Een async Drop-functie als `nog` registreren is daarom geen
  geldige montage.
- `server/kern/bestanden-drop-contract.js` levert het bestaande gesloten schema
  en bronbeleid. `drop.execute(..., 'inspect', ...)` blijft de enige bronlezing.

Deze constateringen betreffen de bovenstaande basis, geen volledige Link-audit.

## Adaptercontract

`bestanden-drop-link-inspect.js` ontvangt een servergebonden context met `key`,
`sessionBinding` en een synchrone actuele `authority`-controle. Een HTTP-client mag
deze context niet invullen. De toekomstige montage moet de bestaande ledenpoort
gebruiken en de oorspronkelijke routebinding behouden.

De verwijzing bevat uitsluitend `intentId`, `expectedVersion` en
`confirmationDigest`, volgens het bestaande offer-schema. De adapter legt die
waarden vast vóór de eerste await, leest uitsluitend `inspect` bij Bestanden en
controleert de sessie ook daarna. De bronpoort ontvangt dezelfde controlefunctie.
Een gewijzigde actor, sessiebinding of controlefunctie geeft 401.

Alleen de exacte geadresseerde met status OFFERED en dezelfde versie, digest,
protocol- en beleidsversie krijgt een minimale kaart. Een verkeerde ontvanger,
ingetrokken/verlopen aanbod, gewijzigde bron, ander contract of onbekend object
geeft hetzelfde 404-antwoord. Bronuitval geeft 503 zonder interne foutdetails.
Iedere retry leest de bron opnieuw; er is geen kaartcache.

De kaart bevat uitsluitend de vaste synthetische titel, SHARE/view, doel,
MANAGED_REFERENCE en de vastgelegde intentieverwijzing. Geen namen, inhoud,
receipt, downloadadres, token, grant of uitvoeringsknop. Inspectie bevestigt niets.
Acceptatie blijft een afzonderlijke expliciete handeling via de bestaande
Bestanden-route; ook die herleest alle bevoegdheden en de bron.

## Kleinste acceptatieproef

Uitgevoerd in `test/bestanden-drop-link-inspect.test.js`:

1. Iedere inspectie doet exact één bronaanroep met actie inspect; alleen de
   toegestane kaartvelden verlaten de adapter.
2. Ongeldige verwijzingen en ontbrekende/ongeldige authority bereiken de bron niet.
3. Verkeerde ontvanger, revisie, digest, beleid en eindstatus geven dezelfde 404.
4. Een uitgestelde bronlezing plus sessiewijziging geeft 401. Verandering van het
   invoerobject tijdens wachten verandert de eerder vastgelegde verwijzing niet.
5. Ontbrekende of defecte bron geeft 503 zonder kaart of interne details.

De fixture gebruikt een gecontroleerde bronstub. Deze test bewijst
alleen adaptergedrag; geen echte opslagtransactie, Link-route, scanner of PWA.
De meting duurde 51 ms en staat buiten de checkout in
`rtg-drop-link-inspect-test.log`. Dit is geen prestatiemeting. De opdracht is:

```sh
node --test test/bestanden-drop-link-inspect.test.js
```

## Open montage- en vrijgavevoorwaarden

De adapter is nergens aangemeld en verschijnt niet in de app. Voordat dat kan:
expliciete asynchrone actuele inspectie in de bestaande Link-levenscyclus, binding
van de echte geadresseerde en sessie, controle van de server-side feature/release-
policy, keuze voor code-uitgifte en verval binnen de bestaande capabilityeigenaar,
en behoud van de gescheiden afzender- en ontvangerbevestiging. Codes dragen geen
inhoud of identiteit en mogen geen grant worden.

De echte ketenproef moet aantonen: resolver/inspectie veroorzaakt geen domeineffect;
vreemd lid ziet geen aanbod; intrekking en gewijzigde bron sluiten een eerder
uitgegeven code; flags-uit toont geen uitvoeringsknop; verloren sessie tijdens
bronlezing geeft geen kaart; acceptatie gebeurt alleen via de bestaande eigenaar.
Geen wijziging aan generieke Link-, Consent-, idem- of auth-montage in deze slice.

## Aansluitonderzoek: kleinste volgende wijziging

Onderzocht op dezelfde basis, nog niet geïmplementeerd:
`routes/link.js` → `kern/link/index.js` → `kern/link/oplossen.js` →
`kern/link/cap-in.js`. De eerste route gebruikt `wieScant`; die retourneert rol en
bij echte leden een sleutel, maar geen hercontroleerbare authority-functie.
`onderwerpVan` maakt opnieuw een klein kijkerobject. Een adapter aan capKijk
toevoegen alleen is dus geen veilige of complete Drop-montage.

De bestaande eis komt uit LINK.md: kijken voert niet uit. RXP voegt actuele
bronbevoegdheid, ontvangerbinding en voorrang van intrekking toe (I1, I3, I5).
Link blijft eigenaar van de capabilitylevenscyclus, Bestanden van de overdracht.

### Stap 1 — de bestaande domeincontrole afwachten

Voorgestelde exclusieve schrijfset voor de eerstvolgende kleine patch:

- `server/kern/link/cap-in.js`: `openen` wacht `def.nog(opdracht)` af voordat
  `capKijk` de kaart levert of `capAanvaard` een claim probeert. Een negatieve
  uitkomst blijft het bestaande generieke 404-antwoord. Een fout uit de
  domeincontrole wordt een begrensd 503-antwoord zonder interne foutdetails en
  zonder claim- of hervatpad. Geen nieuw handelingenregister of nieuwe route.
- `test/linkcap-async-source.test.js`: afzonderlijke tests met de echte cap-in
  en een gecontroleerde opslagfixture. Terwijl de controle wacht: geen kaart,
  claim, uitvoering of bon. Daarna false: dezelfde 404 bij kijken/aanvaarden;
  fout: 503 zonder effect; true: bestaande volgorde. Bestaande synchrone true en
  false blijven afzonderlijk getest. Een ongeldige/verlopen code bereikt deze
  broncontrole niet.
- Dit document: gemeten resultaat en resterende montagevoorwaarden bijwerken.

Huidig codegedrag: `!def.nog(...)` wacht een Promise niet af. Alleen een async
functie registreren zou daarom geen bronbesluit afwachten. De bestaande
`geld.kassa`-definitie levert een synchrone boolean uit `pay.kasStand`; dat pad
moet bij de wijziging hetzelfde blijven werken. Dit is een bronconstatering,
geen uitgevoerde regressieproef op deze vervolgstap.

### Stap 2 — pas daarna de echte Drop-montage

De server moet bij de ledenroute de bestaande auth/lidAuthority-binding verkrijgen,
het oorspronkelijke routepad vastleggen en die context langs de drie bestaande
Link-functies doorgeven. Geen actor of authority uit requestvelden. De definitieve
schrijfset hiervoor volgt uit de nieuwe centrale kandidaat; de gezamenlijke
Consent-, Diner- en auth-correcties mogen niet vanuit deze oudere basis worden
overschreven.

Voor het tonen van een Drop-kaart gelden achtereenvolgens: geldige servercontext,
geldige bestaande capability, huidige domeinbron, exacte ontvanger/revisie/digest,
en opnieuw geldige sessie na de bronlezing. De generieke Link-bevestigingsknop
mag geen Drop-acceptatie suggereren zolang het afzonderlijke bestaande
Bestanden-bevestigingspad niet expliciet en getest is aangesloten.

Stap 1 is dus geen activering van Drop via QR. De nieuwe gezamenlijke basis en
exclusieve schrijfset moeten eerst met de integrator vaststaan. Runtimeproeven
starten uitsluitend na diens expliciete overdracht van het gedeelde testslot;
een toevallig vrij slot vervangt die volgorde niet.
