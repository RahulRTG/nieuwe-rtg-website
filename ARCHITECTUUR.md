# De architectuur van RTG

**Dit bestand is GEGENEREERD** door `node scripts/kaart.js`. Wijzig het niet met de
hand: regel 40 van `npm run keuring` genereert opnieuw en vergelijkt, dus een
handmatige wijziging wordt bij de eerste keuring rood. Verschuift de code, dan
draai je het commando en commit je de nieuwe kaart mee.

Er staat met opzet **geen datum** in dit bestand: een tijdstempel zou de controle
elke dag laten zakken, en dan wordt de regel binnen een week uitgezet. Wanneer de
kaart voor het laatst is bijgewerkt, staat in de git-historie.

Waarom dit bestaat: 1253 servermodules en 6008 endpoints houdt niemand in zijn hoofd.
Een meetkast vertelt je of er iets stuk is, niet waar de dingen staan.

---

## 1. De maat van het huis

| Wat | Aantal |
|---|---|
| API-endpoints | 6008 |
| servermodules (`server/**/*.js`) | 6141 |
| routebestanden (`server/routes/**`) | 769 |
| kernmodules (`server/kern/**`) | 3845 |
| schermen (`public/**/*.html`) | 334 |
| gedeelde browsermodules (`public/shared/*.js`) | 541 |
| toetsbestanden (`test/*.test.js`) | 3702 |
| schermtoetsen (`test/*.e2e.js`) | 786 |

## 2. De weg van een verzoek

De voordeurketen staat in `server/opzet/verzoekketen.js` en de volgorde daarin is
gedrag, geen smaak. Van buiten naar binnen:

1. **`schildwacht`** -- het schild en De Wacht (quarantaine, load shedding).
2. **`koppen`** -- de security-headers en de terugval-CSP.
3. **`poortwachters`** -- snelheidsremmen, functieschakelaars, scan-net, statische bestanden.
4. **`liegpoort`** -- inert zonder `RTG_LIEG`; laat een groep endpoints met opzet liegen zodat je ziet of een toets dat merkt.
5. **`lijfpoort`** -- webhooks vóór `express.json`, dieptebewaking, het zaakdoos-journaal.
6. **de routers** -- per domein opgehangen door `server/opzet/routes.js`.
7. **`afsluiters`** -- de 404 en de centrale foutafhandeling.

## 3. De opstartlagen

`server/server.js` bouwt één object `kern` en geeft dat aan alles. De samenstelling
is geknipt **op positie en niet op thema**, want de bouwvolgorde is gedrag; de volle
uitleg staat alleen in `server/opzet/kernlaag1.js` en de andere lagen wijzen daarheen.

Aangeroepen lagen, in volgorde:

```
web
db
toegangsmigraties
toegangsmigratie-bronnen
translate
accounts
eigenaar
mail
log
log-redactie
testomgeving
betaal
trust-bewijs
muntbetaal
talen
procesbewaking
config
betaalketen
inzagespoor
demo-eigenaar
demopersoneel
verzoekketen
poortwachters
ai
ai-stand
leverancierpoort
diensten
beschikbaarheidsroutes
clusterbesturing
media
webdiensten
kluis
stroomtoegang
meldingsroutes
pushregistratie
taalroutes
zegelroutes
aanwezigheidsroutes
ui-vertaalroutes
pinslot
eventsdiensten
kantoordeur
werktoegang
gastentoegang
handelstoegang
kernlaag1
kernlaag1b
kernlaag2
kernlaag2b
kernlaag3
kernlaag3c
kernlaag3w
kernlaag3b
kernlaag4
kernlaag4b
kernlaag4c
kernlaag5
kernlaag5f
kernlaag5g
kernlaag6
kernlaag6b
kernlaag7
kernlaag7b
start
afsluiters
backup
vergeetrest
opslagstart
onderhoud
herstelrondes
bewaarveger
startcontrole
luister
```

## 4. De domeinen

Acht domeinen, uit `server/opzet/routes.js`. Met `RTG_DOMAINS=member,social` draait
een proces alleen die domeinen; een gateway (`server/poort.js`) stuurt de
padvoorvoegsels dan naar het juiste proces. **Die belofte is nog niet waargemaakt:**
zie §5 -- er zijn nog 193 kern-namen die meer dan één domein aanraakt.

| Domein | Endpoints | Routebestanden | Zonder bewaker | Bereik in kern |
|---|---|---|---|---|
| `auth` | 21 | 6 | 8 | 54 |
| `member` | 798 | 84 | 16 | 332 |
| `supplier` | 724 | 154 | 5 | 261 |
| `office` | 98 | 23 | 3 | 96 |
| `staff` | 30 | 12 | 0 | 44 |
| `social` | 83 | 14 | 30 | 42 |
| `techniek` | 80 | 20 | 1 | 64 |
| `zakelijk` | 13 | 2 | 0 | 0 |
| `wereld` | 15 | 3 | 0 | 0 |

"Zonder bewaker" betekent: geen `auth`/`supplierAuth`/`officeAuth`-achtige middleware
als EIGEN LAAG voor de handler -- gelezen uit de router zelf (`app._routes()`), niet
meer geraden uit de brontekst. Dat is niet hetzelfde als onbeveiligd, en dat verschil
is hier echt: honderden routes controleren een capability-token IN de handler (de
lessen en schoolborden van de RTFoundation bijvoorbeeld) en hebben dus geen
bewakerslaag. Regel 28 van de keuring eist per route een poort **of** een plek op de
publieke lijst met reden. Deze kolom is een wegwijzer, geen verdict.

Daarnaast 4131 `/api/`-endpoints buiten deze acht: de infra (health, stream, push,
cluster, translate), de foundation-mount, SSO, SCIM, onboarding en de losse takken
(school, bank, pay, bestanden, agenda). Die draaien altijd mee.

## 5. De gedeelde kern, en wat er niet in hoort

| Meting | Nu |
|---|---|
| kern-namen die routes aanraken | 1317 |
| daarvan door **meer dan één** domein (de echte koppeling) | 193 |
| daarvan door precies één domein | 1124 |
| breedste enkele routebestand | 44 namen |
| gepakt uit kern en nergens gebruikt | 0 |

Dat derde getal is de opening: 85% van wat er in de gedeelde zak zit, wordt door
precies één domein gebruikt. Dat hoort geen gedeelde kern te zijn maar bezit van dat
domein. Alle vijf getallen staan in `NORM.json` aan een ratel en mogen alleen zakken.

**De echte interface** -- namen die vijf of meer domeinen aanraken. Dit is wat een
domein van buiten nodig heeft, en dus wat er zou moeten overblijven:

```
app(221) auth(140) supplierAuth(73) officeAuth(50) liveCodename(37) status(33)
accounts(32) db(28) managerOnly(26) schoon(25) rtf(24) boardroomWie(21) save(20)
codenaamVan(17) findSupplier(15) tooManyTries(14) geenGast(14) express(14)
boardroomAuth(14) keyVanCodenaam(14) payrollOS(13) appUrl(12) crypto(12) pay(12)
notifySupplier(11) anthropic(11) gegevensStop(10) noteFailedTry(10) sseToOffice(10)
rtmail(10) logActivity(9) kern(9) sseToSupplier(8) onboarding(8) loginFails(8) stuur(8)
naamAuth(8) resolveSession(8) notify(8) mail(7) logInlog(6) zwaarbewijs(6) veilig(6)
afdelingen(6) talen(6) tweefactor(5) sessieregister(5) kluisAuth(5) tenant(5)
facturatie(5) boardroomBaas(5) zaakAbonnement(5) overheid(5) sseToCustomer(5)
```

**De breedste routebestanden** -- hier zou je beginnen:

| Namen uit kern | Bestand |
|---|---|
| 44 | `server/routes/auth/account.js` |
| 40 | `server/routes/staff.js` |
| 35 | `server/routes/auth.js` |
| 33 | `server/routes/auth/verificatie.js` |
| 33 | `server/routes/member/voertuigen.js` |
| 33 | `server/routes/vonk.js` |
| 32 | `server/routes/techniek.js` |
| 30 | `server/routes/member/voertuigen/charter.js` |
| 30 | `server/routes/member/voertuigen/verkoop.js` |
| 30 | `server/routes/staff/dienst.js` |

## 6. Waar de waarheid staat

| Vraag | Waar |
|---|---|
| Hoe start ik dit, hoe zet ik het live, hoe herstel ik het? | `RUNBOOK.md` |
| Hoe hoort er code geschreven te worden? | `LAT.md` (negen regels, elk uit een echte fout) |
| Welke merkregels gelden? | `CLAUDE.md` |
| Waar bouwen we naartoe, en wat staat daarbij in de weg? | `PLATFORM.md` |
| Wat moet er nog, en welke schuld staat er open? | `TAKEN.md` |
| Welke toets bewijst wat? | `BEWIJS.md` |
| Wat is er gemeten, en welke kant mag het op? | `NORM.json` + `npm run norm` |
| Welke endpointgroepen kunnen liegen zonder dat een toets omvalt? | `LEUGENS.json` + `npm run leugens` |
| Wat draait er in productie en wat moet er nog geregeld? | `PRODUCTION.md` |
| Wat doet de code technisch? | `README.md` |

## 7. Hoe je dit bestand bijwerkt

```
node scripts/kaart.js              # opnieuw genereren
node scripts/kaart.js --controle   # zakt als de kaart achterloopt (regel 40)
```
