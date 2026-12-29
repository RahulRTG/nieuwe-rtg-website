/* AAN DE GEWONE KASSA KRIJGT ELKE BETALING MET EEN BETAALCODE PRECIES EEN BON.

   Het geld beweegt eerst, met een eigen vastlegging. De bon komt daarna, met de rest van het verzoek. Valt dat laatste weg,
   dan is er betaald en staat er niets op de kassa. De betaling draagt daarom zelf het stuk waar zij voor was, tot het op de
   kassa staat (`stuk`, ../pay/kas-bezit.js).

   WIE OPNIEUW AFREKENT, BETAALT NIET TWEE KEER. Staat er voor hetzelfde nog een betaling zonder bon, dan begint er geen
   nieuwe: die eerste krijgt haar bon, en dat is het antwoord (`metBon`). Bij een verkoop is dat dezelfde klant met precies
   hetzelfde bedrag. Bij een rekening telt alleen om welke posten het ging; wie er nu betaalt, en waarmee, maakt niet uit.

   KOMT ER NIEMAND TERUG, dan maakt de ronde van elke vijf minuten de bon (../../opzet/herstelrondes.js). Pas na tien
   minuten, want een betaalcode leeft er vijf: zo doet de winkelvloer het ook (../retail/openbonnen.js). Blijkt er dan toch
   niet betaald te zijn, dan gaat de code terug naar het lid. Was de rekening intussen op een andere manier voldaan, dan
   staat er op de bon dat er dubbel betaald is: dat geld moet terug.

   DE ENE PLEK WAAR EEN BON VAN DE GEWONE KASSA ONTSTAAT is `zet`, hoe er ook betaald is. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');
const klok = require('../../lib/klok');
const { kan: samen } = require('../../db/metverzoek');
const { maakFactuurVoorLid } = require('../lidacties/factuur');
const { bonregels } = require('./bonregels');

const WACHT_MS = 10 * 60000;
const inEuro = bedrag => '€ ' + Number(bedrag || 0).toFixed(2).replace('.', ',');
const NIET_ZEKER = 'Het is nog niet zeker of de betaling gelukt is. Probeer het over een minuut opnieuw; de klant betaalt niet twee keer.';
const BEZIG = { status: 409, code: 'KASCODE_BEZIG',
  error: 'Hiervoor loopt nog een betaling met RTG Pay. Probeer het over een minuut opnieuw; er wordt niet twee keer betaald.' };
const STOND_ER_AL = { status: 409, error: 'De bon van deze betaling staat al op de kassa. Ververs het scherm.' };
const wasBinnen = sale => 'De betaling van ' + sale.betaler + ' was al binnen, en dit is de bon daarvan. Er is nu niet opnieuw betaald.';

module.exports = (kern) => {
  const { db, save, crypto, findSupplier, logActivity, sseToSupplier, facturatie } = kern;
  const bonnen = code => (db.data.posSales || {})[code] || [];
  const metNummer = (code, id) => bonnen(code).find(b => b.id === id);

  /* Het nummer volgt uit de sleutel van het verzoek. Komt hetzelfde verzoek nog eens, dan is het dezelfde bon. */
  const nummer = (soort, code, idem) => (idem
    ? crypto.createHash('sha256').update(['kassabon', soort, code, idem].join('|')).digest('hex')
    : crypto.randomBytes(8).toString('hex')).slice(0, 16);

  /* `posten`: de nummers van de posten die deze bon afsluit. Een losse verkoop heeft die niet. */
  function zet(zaak, sale, posten, door = { name: sale.actor }) {
    const lijst = db.data.posSales[zaak.code] = db.data.posSales[zaak.code] || [];
    const mijn = posten ? lijst.filter(b => posten.includes(b.id)) : [];
    const dubbel = mijn.length > 0 && mijn.every(b => b.settled);
    if (dubbel) sale.desc = ('DUBBEL BETAALD, geef dit terug: ' + sale.desc).slice(0, 140);
    for (const b of mijn) b.settled = true;
    lijst.unshift(sale);
    db.data.posSales[zaak.code] = lijst.slice(0, 300);
    if (posten && !dubbel) {
      // na het uitchecken staat de kamer automatisch op "vuil" voor housekeeping
      const kamer = (zaak.rooms || []).find(r => r.name === sale.room);
      if (kamer) kamer.hk = { status: 'vuil', by: 'Systeem (check-out)', at: klok.datum().toISOString() };
      // en een afgerekende tafel staat weer vrij voor de volgende gasten
      const tafel = (zaak.tables || []).find(t => t.name === sale.room);
      if (tafel) tafel.status = 'vrij';
    }
    save();
    // het keukenbrein boekt de ingredienten van de bon af via de recepten
    if (!posten) try { kern.keuken.boekVerkoopAf(zaak, sale.items || [], 'kassa (' + sale.actor + ')'); } catch (e) {}
    logActivity(zaak.code, door, dubbel ? 'LET OP: ' + sale.room + ' is dubbel betaald. Geef € ' + sale.total + ' terug aan ' + sale.betaler
      : posten ? 'checkte ' + sale.room + ' uit: € ' + sale.total + ' (' + sale.method + ')'
      : 'rekende € ' + sale.total + ' af (' + sale.method + (sale.room ? ', ' + sale.room : '') + ')');
    sseToSupplier(zaak.code, 'sync', { scope: 'pos' });
  }

  /* De factuur voor beide partijen. De koper wordt gekoppeld als er een codenaam bij de betaling zat, anders krijgt alleen
     de zaak de bon. */
  const factuurVan = (zaak, sale, codenaam = sale.betaler) => ({ supplierCode: zaak.code, supplierNaam: zaak.name, codenaam,
    koper: { naam: codenaam || sale.room || 'Kasklant' }, regels: bonregels(sale.items, sale.total, sale.desc),
    methode: sale.method, ref: sale.id });

  /* Het geld voor deze bon. Null: betaald, en de bon weet nu door wie; zet hem op de kassa. Anders het antwoord: een
     weigering, of de bon die er al stond. `bonStaat` hoort wat de kassa moet zeggen als de opslag het hierna laat afweten
     (../../db/opslagfout.js). */
  async function innen(zaak, { sale, posten = null }, { code, idem, oms, bonStaat }) {
    const supplierCode = zaak.code;
    bonStaat(NIET_ZEKER);
    /* TWEE DRAGERS, EEN INNING: de code die het lid voorleest, of de ondertekende code uit zijn QR. Welke het is, hoeft de
       kassa niet te weten (../pay/kasinnen.js). */
    const p = await kern.kasInnen({ supplierCode, supplierNaam: zaak.name, code, centen: Math.round(sale.total * 100), oms, idem,
      bon: sale.id, stuk: { sale, posten } });
    if (p.error) return { status: p.status || 400, code: p.code, error: p.error, bon: p.bon };
    bonStaat('De betaling van ' + inEuro(sale.total) + ' is binnen. Reken niet opnieuw af: de bon komt vanzelf, binnen een kwartier.');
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
    zet(zaak, sale, stuk.posten);
    if (!stuk.posten) await maakFactuurVoorLid(facturatie)(factuurVan(zaak, sale));
    return { sale };
  });

  /* Is er voor een van deze posten al betaald, en kwam de bon er niet? `mijn`: de bon van dit verzoek zelf telt niet mee. */
  function alBetaald(supplierCode, posten, mijn) {
    const al = kern.pay.kasZonderBon({ supplierCode }).find(b => b.bon !== mijn && b.posten.some(p => posten.includes(p)));
    return al ? { status: 409, code: 'KASCODE_ZONDER_BON', bon: al.bon } : null;
  }

  /* `doe` is de verkoop of het uitchecken zelf. Stuit die op een betaling zonder bon, dan gaat die voor. Dat gebeurt buiten
     `doe`, want die houdt zijn eigen vastlegging open (./herhaling.js). Wie contant wilde betalen, hoort dat het al is
     voldaan: dat geld mag de kassa niet aannemen. */
  async function metBon(zaak, { contant }, doe) {
    for (let keer = 0; ; keer++) {
      const r = await doe();
      if (r && r.ok && r.sale.betaler) return r.herhaald ? { ...r, melding: wasBinnen(r.sale) } : (await los(zaak.code, r.sale.id)) || r;
      if (!r || r.code !== 'KASCODE_ZONDER_BON') return r;
      const u = keer ? null : await maakAf({ supplierCode: zaak.code, bon: r.bon });
      if (!u || u.bezig) return BEZIG;
      if (u.sale) return contant ? { status: 409, code: 'AL_BETAALD', error: 'Hiervoor is al ' + inEuro(u.sale.total) + ' betaald met RTG Pay, door ' +
        u.sale.betaler + '. De bon staat er nu; neem hier geen geld voor aan.' }
        : { ok: true, sale: u.sale, betaler: u.sale.betaler, herhaald: true, melding: wasBinnen(u.sale) };
    }
  }

  async function ronde() {
    for (const b of kern.pay.kasZonderBon({ ouder: WACHT_MS })) await maakAf(b);
  }

  return { nummer, metNummer, bonnen, zet, factuurVan, innen, alBetaald, metBon, ronde };
};
