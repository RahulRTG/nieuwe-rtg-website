/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor FINANCE
   (MARKETING.md par. 6.5). Apart van ./kanalentoegang-afdelingen.js zodat elk deel
   klein blijft.

   LEZEN: de open facturen van de zaak (op codenaam, nooit de naam die er soms naast
   staat), de boekingen van de laatste 90 dagen OP haar eigen RTG-rekeningen, de
   afsluiting van vorige maand en wat de zaak zelf nog moet betalen. DOEN, en alleen
   wat de manager op de balie goedkeurde: een factuurplan boeken, en een factuur
   AFBOEKEN via de bestaande afboeking van de verkoper.

   WAT ER OPEN STAAT is niet het factuurbedrag. Een klant kan een deel betaald
   hebben, een betaalafspraak in termijnen hebben, of een deel betwisten; dat
   houdt Werk OS bij op de factuur. `totaal` en `posten` komen daarom uit dezelfde
   lezing als de debiteurenlijst (kern/facturatie/posten.js). `historie` zegt dat de
   gewone afboeking deze factuur weigert (kern/facturatie/afboeken.js). Meldde de koper
   zelf dat hij heeft voldaan, dan staat dat moment er als `koperVoldaanOp` bij; de
   factuur blijft open tot de verkoper hem afboekt. */
'use strict';
const { nu: klokNu } = require('../lib/klok');
const tijdzone = require('../kern/tijdzone');
const postenVan = require('../kern/facturatie/posten');
const { naarCenten, naarEuro, somCenten } = require('../kern/geld/eenheid');
const { dag } = require('../kern/marketing/woorden');

const tijd = (nuMs) => (Number.isFinite(nuMs) ? nuMs : klokNu());
/* Een laag van kern/onderneming krijgt haar zaak van de aanroeper. Hier vraagt de
   zaak het ZELF, achter haar eigen inlog; er zit geen onderneming tussen. */
const dezeZaak = (d, code) => () => ((d.data && d.data.suppliers) || []).find((s) => s && s.code === String(code || '')) || null;

function openFactuur(f, z) {
  const alle = postenVan([f], z, 'inkomend').filter((p) => p.soort !== 'terugbetaling');
  if (!alle.length) return null;
  const posten = alle.filter((p) => p.kasBedrag > 0).map((p) => ({ bedrag: p.kasBedrag, vervaldatum: p.vervaldatum || null }));
  const k = f.koper || {};
  return { id: f.id, nummer: f.nummer, klant: k.codenaam || null,
    // het postvak van de klant: alleen van een lid of een zaak die RTG zelf bij de factuur zette, nooit van een getypte naam
    adres: k.supplierCode || (k.key ? k.codenaam : null) || null,
    totaal: naarEuro(somCenten(alle.map((p) => naarCenten(p.totaal)))), origineel: f.totaal, posten,
    datum: f.datum || null,
    vervaldatum: posten.map((p) => p.vervaldatum).filter(Boolean).sort()[0] || null,
    beoordelen: alle.some((p) => p.regelingStand === 'herbeoordelen'),
    historie: [f.afwikkelingen, f.betaalregelingen, f.herinneringen].some((h) => h && h.length),
    laatsteHerinnering: (f.herinneringen || []).map((h) => String((h && h.datum) || '')).sort().pop() || null,
    ...(f.koperVoldaanOp ? { koperVoldaanOp: f.koperVoldaanOp } : {}) };
}

module.exports = (bronnen) => ({
  financeStand(code, nuMs) {
    const d = bronnen.db();
    const data = (d && d.data) || {};
    const z = String(code || '');
    const open = (data.facturen || []).filter((f) => f && f.verkoper && f.verkoper.code === z && f.betaald === false)
      .map((f) => openFactuur(f, z)).filter(Boolean);
    const eigen = new Set(Object.values(data.bankRekeningen || {}).filter((m) => m && m.codenaam === 'zaak:' + z).map((m) => m.iban));
    const sinds = tijd(nuMs) - 90 * 86400000;
    const inkomend = (Array.isArray(data.bankBoekingen) ? data.bankBoekingen : [])
      .filter((b) => b && eigen.has(b.naar) && !eigen.has(b.van) && Date.parse(b.at) >= sinds)
      .map((b) => ({ id: b.id, at: b.at, centen: Math.round(Number(b.centen)), oms: b.oms || '' }));
    return { open, inkomend };
  },
  /* SINDS DE FINANCE-OCHTEND: de afsluiting van vorige maand en wat de zaak
     zelf nog moet betalen. Alleen lezen. */
  afsluiting(code, nuMs) {
    const a = bronnen.aansluiting && bronnen.aansluiting();
    if (!a) return null;
    const [j, m] = tijdzone.datumIn(new Date(tijd(nuMs))).split('-').map(Number);
    const vorige = new Date(Date.UTC(j, m - 2, 1)).toISOString().slice(0, 7);
    return a.sluiting({ code: String(code || '') }, vorige);
  },
  uitgaven(code, nuMs) {
    const d = bronnen.db();
    return d ? require('../kern/onderneming/crediteuren')({ db: d, zaakVan: dezeZaak(d, code) }).crediteuren(null, nuMs) : null;
  },
  /* Een goedgekeurd factuurplan boeken, duurzaam (boekVast, zoals een factuur
     met de hand). Wacht op de kluis, dus een belofte. De factuur draagt het
     voorstel als herkomst (`ref`), en daar wordt eerst op gezocht: ging het na het
     boeken mis en keurt de manager nog eens goed, dan is dit dezelfde factuur en
     geen tweede. */
  async factuurBoeken(code, concept, voorstel, actueel) {
    // na het wachten op de kluis mag het nog steeds: boekVast vraagt het vlak voor het vastleggen opnieuw
    if (typeof actueel !== 'function' || actueel() !== true) return { error: 'uw actuele bevoegdheid voor deze factuur ontbreekt; er is niets geboekt' };
    const f = bronnen.facturatie();
    if (!f) return { error: 'de facturatie is niet beschikbaar' };
    const p = require('../kern/facturatie/plan').uitTekst(concept);
    if (p.error) return { error: p.error };
    const d = bronnen.db(), z = String(code || '');
    const zaak = ((d && d.data && d.data.suppliers) || []).find((s) => s && s.code === z);
    const ref = voorstel ? 'balie:' + voorstel : null;
    const al = ref && ((d && d.data && d.data.facturen) || []).find((x) => x && x.ref === ref && x.verkoper && x.verkoper.code === z);
    if (al) return { ok: true, uitkomst: 'factuur ' + al.nummer + ' was al geboekt; er is geen tweede gemaakt' };
    const r = await f.boekVast({ soort: 'dienst', verkoperCode: z, verkoperNaam: zaak ? zaak.name : z, koper: { naam: p.plan.koper }, ref,
      regels: [{ omschrijving: p.plan.omschrijving, aantal: p.plan.aantal, stuk: p.plan.stuk }], methode: 'factuur' }, p.plan.koper, { actueel });
    if (!r || r.error) return { error: (r && r.error) || 'de factuur is niet geboekt' };
    return { ok: true, uitkomst: 'factuur ' + r.factuur.nummer + ' geboekt: EUR ' + Number(r.factuur.totaal).toFixed(2) + ' inclusief btw' +
      (r.factuur.vervaldatum ? ', te betalen uiterlijk ' + dag(r.factuur.vervaldatum) : '') };
  },
  factuurAfboeken(code, id) {
    const f = bronnen.facturatie();
    if (!f) return { error: 'de facturatie is niet beschikbaar' };
    return f.factuurBetaald(String(id || ''), String(code || ''), true);
  }
});
module.exports.dezeZaak = dezeZaak;
