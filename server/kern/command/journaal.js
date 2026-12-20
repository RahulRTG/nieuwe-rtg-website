/* HET COMMAND-JOURNAAL -- iedere menselijke én automatische handeling, met de
   oude toestand, de nieuwe toestand, de actor, de reden en de gebruikte regel.

   ONVERANDERLIJK, EN NIET ALLEEN OP MIJN WOORD. Elke regel draagt de hash van
   de vorige (`vorig`) en van zichzelf (`zegel`). Wie er middenin iets wijzigt
   of wegknipt, breekt de keten, en `controleer()` wijst de eerste regel aan
   waar het misgaat. Een auditspoor waarvan je alleen kunt HOPEN dat er niets
   uit is gehaald, is geen auditspoor -- dat is de reden dat dit hier zo staat
   en niet als gewone lijst.

   WIE ER HANDELT KOMT NOOIT UIT DE BODY. De actor wordt door de route gezet
   uit de sessie. Een spoor dat de beller zelf invult, schrijft de naam van een
   ander onder jouw handeling; dat gebeurde al eens bij de identiteitskluis.

   DE STAART IS BEGRENSD, HET TOTAAL NIET. Het geheugen houdt de laatste
   MAX regels vast; `aantal` blijft het echte totaal tellen, zodat een scherm
   nooit een afgekapte lijst voor het geheel aanziet. */
'use strict';

const { NIVEAUS } = require('../frictie');

const MAX = 5000;

/* HET VAK. Standaard schrijft het journaal in db.data zelf -- dat is het
   RTG-journaal. Een aanroeper mag een ander vak meegeven: een object waarin
   dezelfde sleutels worden bijgehouden. Zo krijgt elke zaak zijn EIGEN keten,
   met zijn eigen zegel, in plaats van dat alle zaken in één lijst schrijven
   waar ze elkaars regels in zouden zien staan.

   Geen tweede journaal: dezelfde module, één keer per eigenaar (LAT.md regel 4). */
let releaseidentiteit = null; // lui geladen en onthouden: zie opzet/handeling.js
function maakCommandJournaal({ db, save, crypto, vak, opslag, auditOpslag }) {
  /* sha256 bij het maken gebonden (het onthouden oordeel van controleer()
     rust erop), in een keer: een hashobject erft van prototypen van Node, die
     ongemoeid() niet ziet. crypto.randomUUID vult bij het eerste gebruik een
     tabel met indextoewijzingen: een index-setter van daarvoor kan ids laten
     afwijken; de zegel gaat over het opgeslagen id. */
  const { hash: sha } = crypto;
  let werkVak = null;
  const bron = typeof vak === 'function' ? vak : (() => opslag.vak());
  const V = () => werkVak || (auditOpslag ? auditOpslag.view() : bron());
  /* Vakvelden alleen als eigen data. Een veld dat er niet is zet
     defineProperty: een setter ERBIJ op Object.prototype voor die naam loopt
     niet. Een eigen accessor: zet gooit. Open: door de verzoekwikkel
     (descriptor met prototype) gooit elke functie bij een get of set ERBIJ;
     wisActor wist dan niets. */
  const eigen = (v, k) => { const d = Object.getOwnPropertyDescriptor(v, k); return d && Object.hasOwn(d, 'value') ? d.value : undefined; };
  function zet(v, k, w) {
    if (Object.hasOwn(v, k)) v[k] = w;
    else Object.defineProperty(v, k, { __proto__: null, value: w, writable: true, enumerable: true, configurable: true });
    if (!Object.is(eigen(v, k), w)) throw new Error('Command-journaal: ' + k + ' staat niet als eigen veld in het vak.');
  }
  function lijst() {
    const v = V();
    if (!Array.isArray(eigen(v, 'commandJournaal'))) zet(v, 'commandJournaal', []);
    return v.commandJournaal;
  }
  function tellerLees() { return Number(eigen(V(), 'commandJournaalTotaal') || 0); }

  function hash(v) {
    return sha('sha256', JSON.stringify(v), 'hex').slice(0, 32);
  }

  /* Noteren. `voor` en `na` mogen alles zijn wat JSON aankan; ze worden
     samengevat opgeslagen zodat een dossier van 40 kB het journaal niet
     opblaast, maar het VERSCHIL blijft leesbaar. */
  function beknopt(v) {
    if (v == null) return null;
    if (typeof v !== 'object') return String(v).slice(0, 300);
    const uit = {};
    for (const [k, w] of Object.entries(v)) {
      if (k === '__proto__') continue; // telde nooit mee: de setter ving hem
      const x = w == null || typeof w === 'object' ? (Array.isArray(w) ? w.length + ' stuk(s)' : (w ? '{…}' : null)) : String(w).slice(0, 200);
      // Op Object.prototype (ook ERBIJ): defineProperty, geen setter.
      if (k in uit) Object.defineProperty(uit, k, { __proto__: null, value: x, writable: true, enumerable: true, configurable: true });
      else uit[k] = x;
    }
    return uit;
  }

  function noteer(regel, vast) {
    const rij = auditOpslag && !werkVak ? null : lijst();
    const vorige = rij?.length ? rij[rij.length - 1] : null;
    const kern = {
      id: vast?.id || crypto.randomUUID(),
      /* Een aanroeper mag een GROVERE tijd meegeven (lib/burgerpad.js); nooit
         een tijd die niet van nu is, want de keten gaat over volgorde. */
      at: vast?.at || (typeof regel.at === 'string' && regel.at.slice(0, 10) === new Date().toISOString().slice(0, 10)
        ? regel.at : new Date().toISOString()),
      actor: String(regel.actor || 'onbekend'),
      actie: String(regel.actie || ''),
      objectType: regel.objectType ? String(regel.objectType) : null,
      objectId: regel.objectId != null ? String(regel.objectId) : null,
      niveau: regel.niveau || 'hand',
      risico: regel.risico == null ? null : Number(regel.risico),
      reden: String(regel.reden || ''),
      beleid: regel.beleid ? String(regel.beleid) : null,
      uitslag: String(regel.uitslag || 'gedaan'),
      voor: beknopt(regel.voor),
      na: beknopt(regel.na),
      vorig: vorige ? vorige.zegel : null,
      /* Audit P2-7: het verzoek en de release staan IN de regel en dus onder de
         zegel. Alleen wat bekend is; nooit een verzonnen waarde. Ieder veld,
         ook de zegel, in een letterlijk object: zonder [[Set]]. */
      ...(regel.verzoek ? { verzoek: String(regel.verzoek).slice(0, 40) } : {}),
      ...(r => r ? { release: r } : {})((releaseidentiteit || (releaseidentiteit = require('../../lib/releaseidentiteit'))).release())
    };
    if (auditOpslag && !werkVak) return auditOpslag.append(top => {
      const waarde = { ...kern, vorig: top?.zegel || null }; return { ...waarde, zegel: hash(waarde) };
    });
    const geschreven = { ...kern, zegel: hash(kern) };
    /* Eerst de teller (zet), dan de regel zonder push: een index-setter krijgt
       hem niet, ook niet door mutatietracker of verzoekwikkel. */
    zet(V(), 'commandJournaalTotaal', tellerLees() + 1);
    Object.defineProperty(rij, rij.length, { __proto__: null, value: geschreven, writable: true, enumerable: true, configurable: true });
    /* De staart afkappen mag, de teller niet: `aantal` blijft het echte
       totaal. splice van Array.prototype, niet van de lijst. */
    if (rij.length > MAX) Reflect.apply(Array.prototype.splice, rij, [0, rij.length - MAX]);
    if (save && !werkVak) save();
    return geschreven;
  }

  /* EEN ACTOR ONLEESBAAR MAKEN, EN DE HERSCHRIJVING IN DE KETEN ZETTEN.

     Hier botsen twee dingen die allebei waar zijn. Een auditspoor hoort niet
     herschreven te worden -- dat is de hele reden dat elke regel de hash van de
     vorige draagt. En een mens die zijn recht op vergetelheid uitoefent, hoort
     niet als sleutel in een spoor achter te blijven; test/vergeten.test.js veegt
     daarom door de HELE database en rekent af wat er nog van hem in staat.

     De uitweg is niet kiezen maar OPSCHRIJVEN. De actor wordt vervangen door
     "gewist", de keten wordt opnieuw gezegeld, en er komt een regel bij die
     zegt dát er is herschreven, hoeveel regels het betrof, en wat de KOP was
     vóór de wissing. Wie een eerder geexporteerd zegel naast dit spoor legt,
     ziet het verschil dus staan, met de reden erbij -- in plaats van een keten
     die stilletjes klopt over een verleden dat is aangepast.

     Wat blijft: WAT er is gebeurd en WANNEER. Wat weggaat: WIE, en dat is
     precies wat er gevraagd werd. */
  function wisActor(actor, reden, vast) {
    if (auditOpslag && !werkVak) {
      const identiteit = { id: crypto.randomUUID(), at: new Date().toISOString() };
      return auditOpslag.rewrite(waarde => {
        werkVak = waarde;
        try { return wisActor(actor, reden, identiteit); } finally { werkVak = null; }
      });
    }
    const wie = String(actor || '');
    if (!wie) return { geraakt: 0 };
    const rij = lijst();
    const kopVoor = rij.length ? rij[rij.length - 1].zegel : null;
    let geraakt = 0;
    for (const r of rij) if (r.actor === wie) { r.actor = 'gewist'; geraakt++; }
    if (!geraakt) return { geraakt: 0 };
    /* Opnieuw zegelen vanaf het begin van het venster: elke regel krijgt zijn
       nieuwe verwijzing en zegel, zodat controleer() weer klopt. */
    let vorig = rij.length ? rij[0].vorig : null;
    for (const r of rij) {
      r.vorig = vorig;
      const { zegel, ...zonder } = r;
      r.zegel = hash(zonder);
      vorig = r.zegel;
    }
    noteer({ actor: 'systeem', actie: 'wissing in het spoor', niveau: NIVEAUS.auto,
      reden: reden || 'recht op vergetelheid (AVG art. 17)',
      uitslag: 'gedaan', voor: { kopVoorWissing: kopVoor }, na: { regelsGewist: geraakt } }, vast);
    return { geraakt, kopVoor };
  }

  /* controleer() staat bij de andere lezingen in ./journaal-lezing.js en
     krijgt dezelfde hash mee waarmee noteer() en wisActor() zegelen. */
  const lezing = require('./journaal-lezing')(lijst, NIVEAUS, hash);
  return { noteer, ...lezing, wisActor,
    aantal: () => tellerLees(), venster: () => lijst().length, MAX };
}

module.exports = { maakJournaal: maakCommandJournaal };
