/* AAN DE GEWONE KASSA KRIJGT ELKE BETALING MET EEN BETAALCODE PRECIES EEN BON.

   Het geld beweegt eerst, met een eigen vastlegging. De bon komt daarna, met de rest van het verzoek. Valt dat laatste weg,
   dan is er betaald en staat er niets op de kassa. De betaling draagt daarom zelf het stuk waar zij voor was, tot het op de
   kassa staat (`stuk`, ../pay/kas-bezit.js).

   WIE OPNIEUW AFREKENT, BETAALT NIET TWEE KEER. Staat er voor hetzelfde nog een betaling zonder bon, dan begint er geen
   nieuwe: die eerste krijgt haar bon, en dat is het antwoord (`metBon`). Bij een verkoop is dat dezelfde klant met precies
   hetzelfde bedrag. Bij een rekening telt alleen om welke posten het ging; wie er nu betaalt, en waarmee, maakt niet uit.

   KOMT ER NIEMAND TERUG, dan maakt de ronde van elke vijf minuten de bon (../../opzet/herstelrondes.js). Pas na tien
   minuten, want een betaalcode leeft er vijf (../retail/openbonnen.js). Blijkt er dan toch niet betaald te zijn, dan gaat
   de code terug naar het lid. Was de rekening intussen anders voldaan, dan zegt de bon dat er dubbel betaald is.

   EEN BON IS NOOIT HOGER DAN WAT ER BETAALD IS. Kwam er iets bij terwijl de betaling liep, dan krijgt zij de bon van toen
   en blijft de rest open staan. De ENE plek waar een bon van de gewone kassa ontstaat is `zet`, hoe er ook betaald is. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');
const klok = require('../../lib/klok');
const { kan: samen } = require('../../db/metverzoek');
const { maakFactuurVoorLid } = require('../lidacties/factuur');
const { factuurVan } = require('./bonregels');
const zin = require('./bonzinnen'), { bonErbij } = require('./bonlade');

const WACHT_MS = 10 * 60000;
const { inEuro, BEZIG, STOND_ER_AL } = zin;

module.exports = (kern) => {
  const { db, save, crypto, findSupplier, logActivity, sseToSupplier, facturatie } = kern;
  const bonnen = code => (db.data.posSales || {})[code] || [];
  const metNummer = (code, id) => bonnen(code).find(b => b.id === id);
  // wat er op een kamer of tafel nog niet is afgerekend, en de zin bij een bon die er al was
  const open = (code, room) => bonnen(code).filter(b => (b.method === 'kamer' || b.method === 'tafel') && !b.settled && b.room === room);
  const wasBinnen = (code, sale, waarom) => zin.wasBinnen(sale, sale.room ? open(code, sale.room).reduce((som, b) => som + b.total, 0) : 0, waarom);

  /* Het nummer volgt uit de sleutel van het verzoek. Komt hetzelfde verzoek nog eens, dan is het dezelfde bon. */
  const nummer = (soort, code, idem) => (idem
    ? crypto.createHash('sha256').update(['kassabon', soort, code, idem].join('|')).digest('hex')
    : crypto.randomBytes(8).toString('hex')).slice(0, 16);

  /* `posten`: de nummers van de posten die deze bon afsluit. Een losse verkoop heeft die niet. */
  function zet(zaak, sale, posten, door = { name: sale.actor }) {
    const lijst = db.data.posSales[zaak.code] = db.data.posSales[zaak.code] || [];
    const mijn = posten ? lijst.filter(b => posten.includes(b.id)) : [];
    const dubbel = mijn.length > 0 && mijn.every(b => b.settled);
    if (dubbel) sale.desc = (zin.DUBBEL + sale.desc).slice(0, 140);
    // de post weet welke bon haar sloot: sluiten twee kassa's haar tegelijk, dan botst dat
    for (const b of mijn) if (!b.settled) { b.settled = true; b.afgerekendMet = sale.id; }
    db.data.posSales[zaak.code] = bonErbij(lijst, sale);
    // staat er niets meer open, dan gaat de kamer op "vuil" voor housekeeping en is de tafel vrij voor de volgende gasten
    if (posten && !dubbel && !open(zaak.code, sale.room).length) {
      const kamer = (zaak.rooms || []).find(r => r.name === sale.room);
      if (kamer) kamer.hk = { status: 'vuil', by: 'Systeem (check-out)', at: klok.datum().toISOString() };
      const tafel = (zaak.tables || []).find(t => t.name === sale.room);
      if (tafel) { tafel.status = 'vrij'; kern.reserveringUitzondering?.geld.tafelVerlaten(zaak.code, tafel.name, { voor: sale.at }); }
    }
    save();
    // het keukenbrein boekt de ingredienten van de bon af via de recepten
    if (!posten) try { kern.keuken.boekVerkoopAf(zaak, sale.items || [], 'kassa (' + sale.actor + ')'); } catch (e) {}
    logActivity(zaak.code, door, zin.logregel(sale, posten, dubbel));
    sseToSupplier(zaak.code, 'sync', { scope: 'pos' });
    return dubbel ? { melding: zin.dubbel(sale) } : {};
  }

  /* Wat de gast vooraf voor de tafel betaalde, hoort bij dezelfde bon (../ervaring/tafel-verrekenen.js). */
  const verreken = (zaak, sale, uit) => kern.reserveringUitzondering?.geld.bijBon(
    { lijst: () => bonnen(zaak.code), zet: l => { db.data.posSales[zaak.code] = l; } }, sale, !!uit.melding);

  /* Het geld voor deze bon. Null: betaald, en de bon weet nu door wie. Anders het antwoord: een weigering, of de bon die
     er al stond. `bonStaat` hoort wat de kassa zegt als de opslag het hierna laat afweten (../../db/opslagfout.js). */
  async function innen(zaak, { sale, posten = null }, { code, idem, oms, bonStaat }) {
    const supplierCode = zaak.code;
    bonStaat(zin.NIET_ZEKER);
    // twee dragers, een inning: de voorgelezen code of de ondertekende uit de QR (../pay/kasinnen.js)
    const p = await kern.kasInnen({ supplierCode, supplierNaam: zaak.name, code, centen: Math.round(sale.total * 100), oms, idem,
      bon: sale.id, stuk: { sale, posten } });
    // al betaald, voor een ander bedrag (er kwam iets bij) of met een QR die daardoor op is: zij krijgt haar eigen bon
    if (p.code === 'KASCODE_ANDERE_VERKOOP' || p.status === 404) {
      const eigen = eigenBetaling(supplierCode, sale.id), eerder = !eigen && p.bon ? eigenBetaling(supplierCode, p.bon) : null;
      if (eigen || eerder) return eigen || { ...eerder, waarom: 'andere-bon' };
    }
    if (p.error) return { status: p.status || 400, code: p.code, error: p.error, bon: p.bon, waarom: p.waarom };
    bonStaat(zin.binnen(sale));
    const al = metNummer(supplierCode, sale.id);
    if (al) return { ok: true, sale: al, betaler: al.betaler, herhaald: true };
    sale.betaler = p.van;
    // de kosten van de betaaldienst, per transactie DIRECT verrekend met de zaak
    sale.betaaldienstKosten = p.kosten || null;
    return null;
  }

  /* De bon staat er, dus het stuk kan van de betaling af. Op PostgreSQL gaan die twee in een vastlegging; was het stuk al
     weg, dan maakte iemand anders deze bon net iets eerder, en blijft er van dit verzoek niets over. Op de andere opslagen
     is de bon hier al bewaard. Lukt dit daar niet, dan ziet de ronde straks dat hij er staat. */
  async function los(supplierCode, bon) {
    try { return (await kern.pay.kasVerwerkt({ supplierCode, bon })) || !samen() ? null : STOND_ER_AL; }
    catch (e) { console.error('[kassa] het stuk van bon ' + bon + ' hangt nog aan de betaling:', (e && e.message) || e); return null; }
  }

  /* Een betaling zonder bon krijgt hem alsnog, in een eigen beurt. `{ sale }`, `{ bezig }`, of `{}`: er was niet betaald.
     Is het stuk al weg en de bon hier nog niet te zien, dan maakte een andere server hem net. */
  const maakAf = ({ supplierCode, bon }) => klokbeurt('kassabon', async () => {
    const u = await kern.pay.kasNaloop({ supplierCode, bon });
    if (!u.ok) return u;
    const stuk = await kern.pay.kasVerwerkt({ supplierCode, bon }), al = metNummer(supplierCode, bon), zaak = findSupplier(supplierCode);
    if (al || !stuk || !zaak) return al ? { sale: al } : { bezig: true };
    const sale = { ...stuk.sale, betaler: u.van, betaaldienstKosten: u.kosten || null };
    await verreken(zaak, sale, zet(zaak, sale, stuk.posten));
    if (!stuk.posten) await maakFactuurVoorLid(facturatie)(factuurVan(zaak, sale));
    return { sale, los: !stuk.posten };
  });

  /* Is er voor een van deze posten al betaald, en kwam de bon er niet? `mijn`: de bon van dit verzoek zelf telt niet mee.
     `eigenBetaling`: juist die, als wat er nu op de kassa ligt niet meer is waar zij voor was. */
  const wacht = (supplierCode, welke) => { const al = kern.pay.kasZonderBon({ supplierCode }).find(welke);
    return al ? { status: 409, code: 'KASCODE_ZONDER_BON', bon: al.bon } : null; };
  const alBetaald = (supplierCode, posten, mijn) => wacht(supplierCode, b => b.bon !== mijn && b.posten.some(p => posten.includes(p)));
  const eigenBetaling = (supplierCode, bon) => wacht(supplierCode, b => b.bon === bon);

  /* `doe` is de verkoop of het uitchecken zelf. Stuit die op een betaling zonder bon, dan gaat die voor. Dat gebeurt buiten
     `doe`, want die houdt zijn eigen vastlegging open (./herhaling.js). Wie contant wilde betalen, hoort dat het al is
     voldaan: dat geld mag de kassa niet aannemen. */
  async function metBon(zaak, { contant }, doe) {
    for (let keer = 0; ; keer++) {
      const r = await doe();
      if (r && r.ok && r.sale.betaler) return r.herhaald ? { ...r, melding: wasBinnen(zaak.code, r.sale) } : (await los(zaak.code, r.sale.id)) || r;
      if (!r || r.code !== 'KASCODE_ZONDER_BON') return r;
      const u = keer ? null : await maakAf({ supplierCode: zaak.code, bon: r.bon });
      if (!u || u.bezig) return BEZIG;
      if (u.sale) return contant ? { status: 409, code: 'AL_BETAALD', error: 'Hiervoor is al ' + inEuro(u.sale.total) + ' betaald met RTG Pay, door ' +
        u.sale.betaler + '. De bon staat er nu; neem hier geen geld voor aan.' }
        : { ok: true, sale: u.sale, betaler: u.sale.betaler, herhaald: true, melding: wasBinnen(zaak.code, u.sale, u.los && r.waarom) };
    }
  }

  async function ronde() {
    for (const b of kern.pay.kasZonderBon({ ouder: WACHT_MS })) await maakAf(b);
  }

  return { nummer, metNummer, bonnen, open, zet, verreken, factuurVan, innen, alBetaald, eigenBetaling, metBon, ronde };
};
