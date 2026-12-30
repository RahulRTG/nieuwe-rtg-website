/* EEN MODEZAAK MET HAAR BETAALKANT, VAN DE ROUTE TOT HET GROOTBOEK EN DE FACTUUR, voor test/winkelvloer-*.test.js.

   Echt zijn: de route (server/routes/supplier/retail.js), de winkelvloer (kern/retail.js), het innen van een code
   (kern/pay/kasinnen.js, kassa.js en wat daaronder zit), de ondertekende code (kern/link/cap.js), de factuur
   (kern/facturatie.js) en de verzoekgrens van PostgreSQL (./verzoekdeur.js). Nagebouwd zijn de databaseverbinding, het
   grootboek zelf (./kaswereld.js) en de inlog. Gekeken wordt naar wat er in de DATABASE staat. */
'use strict';
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { opzet, save, state } = require('./verzoekdeur');
const kaswereld = require('./kaswereld');

const VSKU = 'JURK-M';
const zaak = () => ({ code: 'MODE', name: 'Mode', type: 'retail', caps: ['retail'], klanten: {},
  artikelen: [{ id: 'a1', naam: 'Jurk', price: 40, varianten: [{ vsku: VSKU, kleur: 'zwart', maat: 'M', voorraad: 5 },
    { vsku: 'JURK-L', kleur: 'zwart', maat: 'L', voorraad: 5 }] }] });

/* `ogen` ziet elke vraag aan de betaalkant langskomen en mag er zelf op antwoorden: `int(bon, echt)` en zo verder.
   `ogen.klaar` draait een keer als een verzoek zijn antwoord klaar heeft en het werk nog niet vastligt: wat daar gebeurt,
   valt dus tussen zijn laatste blik op de stand en de vastlegging aan het eind. `eerst` en `daarna` zijn voor een andere
   kassa van dezelfde zaak (./gewonekassa.js): wat er voor en na de routes van de winkelvloer hangt. */
module.exports = async function winkelkassa(t, { bonnen = [], ogen = {}, zaak: extra = {}, eerst, daarna } = {}) {
  const db = { get data() { return state.db.data; }, capsVan: s => s.caps || [] };
  const vind = code => state.db.data.suppliers.find(s => s.code === code);
  let kas, retail, facturatie, kern, ander;
  const facturering = [];
  const basis = { suppliers: [{ ...zaak(), ...extra }], posSales: { MODE: bonnen }, retailApart: [{ id: 'r1', key: 'user-9', vsku: VSKU, status: 'apart' }],
    paySaldi: { 'lid:Kobalt': 20000, 'lid:Amber': 20000 }, payBoekingen: [], payKasToegang: {}, linkCapToegang: {},
    betaaldienstFees: [], facturen: [], factuurTeller: 0 };
  const k = await opzet(t, basis, (app, bewerkCollectie, o) => {
    ander = o.ander;
    if (eerst) eerst(app);
    app.use((q, r, verder) => { const json = r.json.bind(r);
      r.json = async b => { const doe = ogen.klaar; ogen.klaar = null; if (doe) await doe(); return json(b); }; verder(); });
    kas = kaswereld({ opslag: { db, save, bewerkCollectie, boekEenmaal: o.boek } });
    kas.klok.t = Date.now();
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-winkelkassa-'));
    t.after(() => fs.rmSync(map, { recursive: true, force: true }));
    const pay = { ...kas.kassa, KASCODE_MS: 300000 };
    const handelingen = require('../../server/kern/link/handelingen')();
    handelingen.registreer(require('../../server/kern/pay/kassacode')({ pay, schoon: (s, n) => String(s == null ? '' : s).slice(0, n) }));
    const dyncode = require('../../server/kern/dyncode')({ crypto, dataDir: map });
    const cap = require('../../server/kern/link/cap')({ db, crypto, bewerkCollectie, dyncodeGeef: () => dyncode,
      codenaamVan: key => key, bonSchrijf() {}, handelingen, rate: () => true, nu: () => kas.klok.t });
    retail = require('../../server/kern/retail').maakRetail({ db, save, crypto, findSupplier: vind, sseToSupplier() {}, sseToOffice() {},
      accounts: { getUserById: id => ({ id }) }, bewerkCollectie });
    const motor = require('../../server/kern/facturatie').maakFacturatie({ db, save, crypto, findSupplier: vind, bewerkCollectie,
      keyVanCodenaam: async c => { await new Promise(r => setImmediate(r)); return { key: 'user-' + c, codename: c }; } });
    facturatie = { ...motor, boekMetCodenaam: (...a) => { const p = motor.boekMetCodenaam(...a); facturering.push(p); return p; } };
    const oog = (naam, echt) => (...a) => (ogen[naam] ? ogen[naam](a[0], () => echt(...a)) : echt(...a));
    kern = { linkCapAanvaard: cap.capAanvaard, linkCapKijk: cap.capKijk,
      pay: { ...pay, kasInt: oog('int', pay.kasInt), kasVanBon: oog('vanBon', pay.kasVanBon), kasNaloop: oog('naloop', pay.kasNaloop) } };
    kern.kasInnen = require('../../server/kern/pay/kasinnen')(kern);
    kern.qr = codenaam => cap.capMaak({ soort: 'lid', key: codenaam, codenaam }, { handeling: 'geld.kassa', invoer: { maxCenten: 15000 } });
    const wie = (q, r, verder) => { q.supplier = vind('MODE'); q.actor = { name: 'Sam', role: 'manager' }; verder(); };
    require('../../server/routes/supplier/retail')({ app, express: require('../../server/web'), db, supplierAuth: wie, managerOnly: () => true,
      logActivity() {}, sseToOffice() {}, facturatie, kasInnen: kern.kasInnen, pay: kern.pay,
      retailZaak: { ...retail, retailVerkoop: retail.verkoop, retailAnnuleer: retail.annuleerVerkoop, retailBon: retail.bonBeeld } });
    // de gewone kassa van dezelfde zaak: zij int zonder bonnummer (server/routes/supplier/kassa/verkoop.js)
    app.post('/gewone-kassa', async (q, r) => { const u = await kern.kasInnen({ supplierCode: 'MODE', ...q.body }); r.status(u.error ? u.status : 200).json(u); });
    if (daarna) daarna({ app, kern, kas, db, vind, facturatie, supplierAuth: wie });
  });
  const bewaard = k.bewaard;
  // De factuur komt net na de vastlegging van de verkoop (kern/lidacties/factuur.js), dus ook net na het antwoord.
  const af = async uit => { const r = await uit; await new Promise(r => setTimeout(r, 2)); await Promise.allSettled(facturering); return r; };
  return { ...k, kas, kern, retail, facturatie, facturering, VSKU, stuk: kas.stuk, ander, ogen,
    code: async (wie = 'Kobalt', maxCenten = 15000) => (await kas.kassa.kasCode({ codenaam: wie, maxCenten })).code,
    qr: async (wie = 'Kobalt') => { const r = await kern.qr(wie); if (!r.token) throw new Error(JSON.stringify(r)); return r.token; },
    // een code in haar twee vormen: de QR, en wat het lid voorleest als de kassa geen camera heeft
    beide: async (wie = 'Kobalt') => { const r = await kern.qr(wie); return { qr: r.token, code: r.eigen.code }; },
    koop: (payCode, extra) => af(k.post('/api/supplier/retail/verkoop', { method: 'rtgpay', payCode, regels: [{ vsku: VSKU, aantal: 1 }], ...extra })),
    gewoneKassa: (code, centen, idem) => k.post('/gewone-kassa', { code, centen, idem }),
    annuleer: saleId => k.post('/api/supplier/retail/annuleer', { saleId, grond: 'vergissing' }),
    ronde: () => af(retail.openBonnen({ naloop: kern.pay.kasNaloop, facturatie })),
    // zoveel later: voor de betaalcode, voor de bonnen en voor de klok zelf
    later: ms => { const eerder = at => new Date(Date.parse(at) - ms).toISOString(); kas.klok.t += ms;
      return k.zet(d => { for (const b of d.posSales.MODE) { b.at = eerder(b.at); if (b.kwijting) b.kwijting.at = eerder(b.kwijting.at); } }); },
    voorraad: () => bewaard('suppliers')[0].artikelen[0].varianten[0].voorraad,
    klant: () => ((bewaard('suppliers')[0].klanten['user-9'] || {}).historie || []).map(h => [h.sku, h.bedrag]),
    bonnen: () => (bewaard('posSales').MODE || []),
    open: () => (bewaard('posSales').MODE || []).filter(b => b.betaling).length,
    geld: () => bewaard('payBoekingen').filter(b => b.soort === 'kassa').map(b => [b.van, b.centen]),
    facturen: () => bewaard('facturen').map(f => [f.ref, f.totaal, f.koper.codenaam]),
    vergoedingen: () => bewaard('betaaldienstFees').map(f => [f.centen, f.status]) };
};
