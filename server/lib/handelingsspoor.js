/* ============================================================================
   HET HANDELINGSSPOOR -- wie deed wat, wanneer.

   WAAROM DIT ER IS. De bewijsmatrix telt elf schakels per route, en de kolom
   AUDIT stond op 0 van 3987. Niet omdat de meter ontbrak, maar omdat er niets
   te meten viel: van de bijna vierduizend routes lieten er een handvol een
   spoor na. De hashketen lag er (lib/keten.js), maar onder vier journalen --
   inzage in de kluis, inloggen, het onderzoekslab en de boardroom van een lid.
   Voor alle andere schrijfacties kon niemand achteraf navertellen wat er was
   gebeurd, ook de betrokkene zelf niet.

   ------------------------------------------------------------------------
   WAT ER WEL IN GAAT, EN VOORAL WAT NIET

   Per geslaagde schrijfactie: het tijdstip, WIE (de pseudonieme sleutel, dus
   `user-42` en nooit een naam), de methode, het pad, de statuscode en een
   AFDRUK van de body: een HMAC onder een sleutel buiten de database.

   DE BODY ZELF GAAT ER NOOIT IN, en dat is de dragende keuze van dit bestand.
   Een auditlog dat de inhoud bewaart, is een tweede kopie van alles wat er ooit
   is ingevuld -- adressen, gezondheidsgegevens, berichten -- op een plek die
   niet versleuteld is en die juist LANG bewaard blijft. Het verwerkingsregister
   zegt dat al over het inzagejournaal: "geen namen, anders was het een tweede
   onversleutelde kopie van de kluis". Dat geldt hier dubbel zo hard.

   Wat de afdruk wel kan: laten zien DAT twee handelingen hetzelfde verzoek
   waren. Wat hij niet mag kunnen: laten zien WAT er in stond. Dat laatste stond
   hier als feit en was niet waar. De afdruk was een kale hash, en een lijf dat
   je kunt raden, kun je dan ook narekenen: van een inlog het wachtwoord, van
   een pincodeveld de pincode. Vandaar drie grenzen, en ze staan alle drie in
   ./handelingwie.js en ./geheimpaden.js:

     - een inlog, een pincode, een passkey of een herstel krijgt GEEN afdruk;
     - de rest krijgt er een die zonder de sleutel niet na te rekenen is;
     - geen enkele afdruk verlaat dit proces (beeld() hieronder).

   DE REGELS VAN VOOR 22 DECEMBER 2026 hebben de kale hash nog. Ze blijven staan,
   want herschrijven breekt de keten. Ze gaan pas weg als de termijn om is en een
   mens ze opruimt, of als de ring (MAX) ze eruit duwt. Tot die tijd is dit spoor
   -- en elke back-up ervan -- zo gevoelig als een wachtwoord.

   ALLEEN GESLAAGDE SCHRIJFACTIES. Een 4xx of 5xx heeft niets veranderd, en een
   spoor dat elke mislukte poging bewaart, loopt vol met ruis van de
   schakelkast (elke gesloten functie geeft 503). Mislukte INLOGpogingen staan
   wel apart in het beveiligingslogboek: dat is een andere vraag met een ander
   doel, en die twee horen niet op een hoop.

   ------------------------------------------------------------------------
   WIE, EN WANNEER HET EERLIJKE ANTWOORD "NIEMAND" IS

   Bij een lid is `wie` de sessiesleutel: pseudoniem, herleidbaar via de
   gescheiden kluis, precies zoals de rest van dit huis met identiteit omgaat.

   Bij de GEDEELDE kantoorcode is er niemand aan te wijzen, en dan staat er
   'kantoor (gedeelde code)' in plaats van een verzonnen naam. Dat is dezelfde
   eerlijkheid als bij de pasbesluiten in routes/aanmeldingen.js, waar een
   terugval op 'RTG-personeel' ooit elk besluit ondertekende met iets wat geen
   naam is. Een auditlog dat altijd iemand aanwijst, wijst uiteindelijk niemand
   aan.

   ------------------------------------------------------------------------
   WAT ER GEBEURT BIJ "VERGEET MIJ"

   Het spoor blijft staan; de sleutel blijft. Dat is een keuze en geen
   vergissing: een auditspoor dat verdwijnt zodra de betrokkene erom vraagt, is
   geen auditspoor meer, en dat is precies waarom er codenamen in staan en geen
   namen. Na wissing verwijst `user-42` naar een account dat niet meer bestaat
   en is de kluis leeg -- de regel is er dan nog wel, en onherleidbaar.

   De bewaartermijn staat in server/bewaarbeleid.js (tak 'handelingLog') en het
   doel in VERWERKINGSREGISTER.md. Staat het daar niet, dan bestaat de termijn
   op papier en nergens anders.
   ========================================================================== */
'use strict';

const keten = require('./keten');
const klok = require('./klok');
const verzoekcontext = require('../db/verzoekcontext');
const burger = require('./burgerpad');
const antwoordspoor = require('./antwoordspoor');

const MAX = 50000;          // ruim genoeg voor een jaar bij dit verkeer, en begrensd
const SCHRIJFT = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/* De afdruk van een body en WIE er handelt: ./handelingwie.js (geknipt op de
   10 kB van keuringsregel 13 toen de regel een verzoek-id en release kreeg). */
const { afdrukVan, wieVan, maakRegel, isOud, naarBuiten } = require('./handelingwie');
const { selectie } = require('./handelingselectie');

/* `sleutel(doel)` geeft de doelsleutel voor de afdruk (accounts.sleutelVoor).
   Zonder die functie schrijft dit spoor geen afdruk; het leest wel gewoon. */
function maakHandelingsspoor({ db, save, nu, max, sleutel }) {
  const tijd = nu || klok.nu;
  const grens = max || MAX;
  const opslag = save.audit?.open('handelingLog');
  const eigen = require('../kern/eigencollectie')({ db, domein: 'lib/handelingsspoor', bezit: { handelingLog: 'lijst' } });

  const rij = () => opslag ? opslag.view() : eigen.bak('handelingLog');

  /* De regel zelf, en die van een vroege commit: ./handelingwie.js. */
  const { regelVan, regelVoorVroegeCommit, afdrukVoor } = maakRegel(tijd, sleutel);

  function noteer(opdracht) {
    const regel = regelVan(opdracht);
    if (opslag) return opslag.append(vorige => keten.schakel(regel, vorige?.hash || null, (Number(vorige?.nr) || 0) + 1), r => Boolean(r?.hash));
    return keten.noteerIn(rij(), regel, grens);
  }

  /* De ketenstand: klopt dit spoor nog met zichzelf? Zelfde vorm als bij de
     andere journalen, zodat een scherm ze naast elkaar kan tonen. */
  function ketenstand() {
    const l = rij();
    return { top: keten.top(l), regels: l.length, ...keten.verifieer(l) };
  }

  /* Lezen, nieuwste eerst. `over` filtert op een sleutel -- zodat een
     betrokkene zijn EIGEN handelingen kan opvragen zonder die van een ander te
     zien. De ketenstand gaat over het HELE spoor en niet over de selectie: een
     filter mag nooit bepalen of het bewijs klopt. Zelfde regel als bij het
     auditspoor van het onderzoekslab. De selectie zelf leest niet het hele
     spoor: ./handelingselectie.js. */
  function lijst({ over, max: hoeveel } = {}) {
    const l = rij();
    const grens = Math.min(Number(hoeveel) || 200, 1000);
    const { totaal, regels } = over ? selectie(l, over, grens) : { totaal: l.length, regels: l.slice(0, grens) };
    return { totaal, regels, keten: ketenstand() };
  }

  /* Dezelfde lijst voor een ANTWOORD: het kantoorscherm en de AVG-export. Wat
     een regel naar buiten meeneemt, staat bij naarBuiten in ./handelingwie.js;
     de top van de keten is de hash van de nieuwste regel en volgt die regel. */
  function beeld(vraag) {
    const { totaal, regels, keten: stand } = lijst(vraag);
    return { totaal, regels: regels.map(naarBuiten), keten: isOud(rij()[0]) ? { ...stand, top: null } : stand };
  }

  /* De middleware, en hij hangt aan 'finish' EN NIET AAN res.json.

     Dat verschil is met een meter gevonden en het was een stil gat. De eerste
     opzet wikkelde res.json, want daar komt een API-antwoord uit. Maar
     server/middleware/compressie.js comprimeert elk antwoord boven ongeveer een
     kilobyte en stuurt dat met res.send -- volledig LANGS res.json heen. Elke
     geslaagde schrijfactie met een groot antwoord liet daardoor niets na, en
     precies de zwaarste handelingen hebben de grootste antwoorden.

     scripts/handelingproef-route.js vond het: /api/assets en
     /api/avond/voorkeuren gaven 200 en stonden niet in het spoor. Een auditlog
     dat zwijgt over wat er wél gebeurde is erger dan geen auditlog, want hij
     wekt vertrouwen.

     'finish' vuurt ongeacht hoe het antwoord is verstuurd -- json, send, end of
     een gecomprimeerde stroom. Bijkomend voordeel: het loggen gebeurt NA het
     antwoord, dus een journaalstoring kan de gebruiker niets meer kosten.

     'close' zonder 'finish' betekent een afgebroken verbinding: er is niets
     afgemaakt, en dan hoort er ook niets in het spoor. */
  function middleware(req, res, next) {
    if (!SCHRIJFT.has(req.method)) return next();
    const schrijf = () => {
      const status = res.statusCode || 200;
      if (!(status >= 200 && status < 300)) return;
      const pad = String(req.path || req.url || '');
      /* Een burgerpad komt erin zonder sleutel, zonder afdruk en met alleen de
         dag (lib/burgerpad.js): de regel blijft, de weg naar de mens niet. Een
         geheim pad houdt wie en wanneer, en mist alleen de afdruk. */
      const pseudoniem = burger.isBurgerpad(pad);
      noteer({ wie: pseudoniem ? burger.PSEUDONIEM : wieVan(req), methode: req.method,
        pad, status, afdruk: afdrukVoor(pad, req.body), grof: pseudoniem, verzoek: req.id });
      if (!opslag) { if (save.sleutels) save.sleutels(['handelingLog']); else save(['handelingLog']); }
    };
    if (!verzoekcontext.haakVoorCommit(schrijf)) {
      antwoordspoor(res, schrijf, save.audit?.batch);
    }
    next();
  }

  return { middleware, noteer, lijst, beeld, ketenstand, regelVoorVroegeCommit, MAX: grens };
}

module.exports = maakHandelingsspoor;
module.exports._afdrukVan = afdrukVan;
module.exports._wieVan = wieVan;
module.exports.wieVan = wieVan;
module.exports.MAX = MAX;
