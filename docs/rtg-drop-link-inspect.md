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
