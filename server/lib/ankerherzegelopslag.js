/* De opslag, de handtekening en de toetsing van HERZEGELINGEN (./ankerherzegel.js)
   voor de ankerdienst (./ankerdienst.js). Geknipt uit dat bestand toen het over
   de 10 kB van keuringsregel 13 ging; de regels zelf staan in ./ankerherzegel.js,
   hier staat alleen wat de SLEUTEL en de OPSLAG van de dienst nodig heeft. */
'use strict';

const crypto = require('crypto');
const { JOURNALEN, RUW } = require('./ankerjournalen');
const { kanoniek } = require('./ankerzegel');
const herzegel = require('./ankerherzegel');
const { commandHeel } = require('./zegelketen');

/* Hoeveel herzegelingen er bewaard blijven. Valt een record eraf terwijl er
   nog een anker van daarvoor buiten staat, dan is die herschrijving niet meer
   te verklaren en gaat het alarm af -- de veilige kant. */
const MAX_HERZEGELINGEN = 1000;

/* WAT ER TIJDENS EEN WISSING BIJKWAM, KRIJGT EEN VERVOLG. Op PostgreSQL is het record
   gerekend voordat de wissing landt. Bewaarde iemand in die seconden nog iets, dan
   krijgt ook die regel een andere zegel, en de ankertimer kan hem al naar buiten
   gebracht hebben. De samenvoeging (pg/verzoekspoor-wissing.js) legt die regels
   daarom getekend vast in de regel "wissing in het spoor". Zij heeft zelf geen
   sleutel: zij tekent met de dienst die in dit proces de wissing tekende. */
let pen = null;
function tekenVervolg(rec) {
  const uit = pen && pen(rec);
  return uit && uit.handtekening ? uit : null;
}

function maakHerzegelOpslag({ db, data, tijd, eigenPaar }) {
  /* DE HERZEGELINGEN (./ankerherzegel.js). Bewaard in een eigen collectie van
     deze dienst; ze zijn getekend, dus wie ze in de database bijstelt of er
     een bijzet zonder de sleutel, verklaart er niets mee. */
  const eigen = () => require('../kern/eigencollectie')({ db, domein: 'lib/ankerherzegelopslag',
    bezit: { ankerHerzegelingen: 'lijst' } });
  const herzegelingen = () => (db && db.data && Array.isArray(db.data.ankerHerzegelingen)) ? db.data.ankerHerzegelingen : [];

  function tekenRecord(rec) {
    const p = eigenPaar();
    if (!p) return rec;
    return Object.assign({}, rec, { handtekening: { alg: 'ed25519', sleutelId: p.sleutelId, publiek: p.publiekB64,
      waarde: crypto.sign(null, herzegel.teTekenen(rec, kanoniek), p.prive).toString('base64') } });
  }

  /* Is dit record door DEZE installatie getekend? Zelfde regel als bij het
     blok: alleen onze eigen publieke sleutel telt, nooit die in het record. */
  function herzegelingGeldig(rec) {
    const p = eigenPaar();
    if (!p) return null;
    const h = rec && rec.handtekening;
    if (!h || h.alg !== 'ed25519' || typeof h.waarde !== 'string') return false;
    try { return crypto.verify(null, herzegel.teTekenen(rec, kanoniek), p.publiek, Buffer.from(h.waarde, 'base64')); }
    catch (e) { return false; }
  }

  /* VOOR een AVG-wissing aanroepen: rekent uit wat de herzegeling doet, tekent
     dat en bewaart het. `door` komt uit de SESSIE van wie de wissing deed (een
     rol, nooit de gewiste sleutel); `actor` is de sleutel die gewist wordt en
     komt NIET in het record. Geeft null als er niets te herzegelen valt.

     EEN SPOOR DAT AL STUK IS, KRIJGT GEEN VERKLARING. De wissing zelf gaat door: dat
     recht hangt niet van andermans knoeiwerk af. Maar een handtekening hier zou de
     bijgestelde regel meetekenen. Zonder record houdt het externe anker de nieuwe
     zegels tegen, tot een mens gekeken heeft. */
  function herzegelVoor({ journaal, actor, door, reden, id, vorigAnker }) {
    const ruw = RUW[journaal];
    if (!ruw) throw new Error('ankerdienst: ' + journaal + ' is geen zegelketen en kent geen herzegeling');
    const { lijst, totaal } = ruw(data());
    if (!commandHeel(lijst)) {
      require('./auditwacht').meld(journaal, 'de zegelketen klopte al niet toen er een wissing kwam; ' +
        'die krijgt geen getekende verklaring voor het externe anker', 'wissing');
      return null;
    }
    const p = herzegel.plan(lijst, totaal, actor);
    if (!p.regels.length) return null;
    const rec = tekenRecord({ soort: 'herzegeling', versie: 1, id: String(id || crypto.randomUUID()), journaal,
      at: new Date(tijd()).toISOString(), door: door || null, reden: String(reden || ''),
      vorigAnker: vorigAnker || null, kopVoor: p.kopVoor, regels: p.regels });
    pen = tekenRecord;
    const bak = eigen().bak('ankerHerzegelingen');
    bak.push(rec);
    if (bak.length > MAX_HERZEGELINGEN) bak.splice(0, bak.length - MAX_HERZEGELINGEN);
    return rec;
  }

  /* Elk record met zijn vervolg uit het spoor eraan, als een doorlopend bereik. Het
     vervolg noemt de kop waarop het aansluit, dus het past op een wissing. De twee
     delen houden elk hun eigen handtekening; `delen` zegt welke het waren. */
  function metVervolg(lijst) {
    const vervolgen = lijst.map(r => r && r.herzegeling).filter(v => v && v.sluitAanOp), delen = new Map();
    for (const rec of herzegelingen()) {
      const kop = rec && rec.kopVoor;
      const v = kop && vervolgen.find(x => x.sluitAanOp.nr === kop.nr && x.sluitAanOp.hash === kop.hash);
      if (v) delen.set({ ...rec, regels: [...(rec.regels || []), ...(v.regels || [])] }, [rec, v]);
      else delen.set(rec, [rec]);
    }
    return delen;
  }

  /* Een `herschreven` oordeel over een zegelketen: verklaart een getekende
     herzegeling dat precies? Zo niet, dan blijft het oordeel staan. */
  function verklaarHerschrijving(naam, anker, oordeel) {
    if (!oordeel || !oordeel.herschreven || !RUW[naam]) return null;
    const { lijst, totaal } = RUW[naam](data()), delen = metVervolg(lijst);
    const huidig = JOURNALEN[naam](data()).find(r => r && Number(r.nr) === anker.nr);
    const uit = herzegel.verklaar({ naam, anker, lijst, totaal, records: [...delen.keys()],
      geldig: r => delen.get(r).every(d => herzegelingGeldig(d) === true), huidigeHash: huidig ? huidig.hash : null });
    // naar buiten gaan de getekende delen zelf
    return uit.verklaard ? { ...uit, gebruikt: uit.gebruikt.flatMap(r => delen.get(r)) } : uit;
  }

  return { herzegelVoor, herzegelingGeldig, verklaarHerschrijving };
}

module.exports = { maakHerzegelOpslag, tekenVervolg, MAX_HERZEGELINGEN };
