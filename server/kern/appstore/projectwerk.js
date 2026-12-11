'use strict';

/* Het bewerkbare werk hoort bij de bestaande app-identiteit. Alleen een
   uitgever leest dit; een concept is nooit een gekeurde versie. Export betreft
   eigen bronbestanden, niet de gegevens van gebruikers of RTG-platformcode. */
const { neem } = require('./bundel');
const { lees } = require('./manifest');
const { BUDGET } = require('./keuring');
const weg = () => ({ status: 404, error: 'Dit project is niet van jouw uitgeversplek.' });
function maakProjectwerk({ S, app, norm, save, nu, boek, opslag, versie }) {
  const eigen = (org, sleutel) => { const a = app(sleutel); return a && a.org === norm(org) ? a : null; };
  function bewaar(org, makerKey, { manifest, bestanden, revisie }) {
    const raw = { ...manifest, publicatie: manifest && manifest.publicatie || 'prive' };
    const m = lees(raw), b = neem(bestanden);
    if (!m.ok || !b.ok) return { status: 400, error: 'Het project is nog niet op te slaan.', fouten: [...m.fouten, ...b.fouten] };
    if (new Set(b.bestanden.map(f => f.pad)).size !== b.bestanden.length)
      return { status: 400, error: 'Elk bestandspad mag maar eenmaal voorkomen.' };
    if (b.bestanden.length > BUDGET.bestanden || b.bestanden.reduce((n, f) => n + f.buf.length, 0) > BUDGET.totaal ||
        b.bestanden.some(f => f.buf.length > BUDGET.perBestand)) return { status: 413, error: 'Je project overschrijdt het bundelbudget.' };
    let a = app(m.manifest.sleutel);
    if (a && a.org !== norm(org)) return weg();
    if (a && Number(revisie) !== (a.werkRevisie || (a.werk ? a.werk.revisie : 0)))
      return { status: 409, error: 'Dit project is ondertussen gewijzigd. Haal de nieuwste versie op voordat je bewaart.' };
    if (!a) {
      if (Object.values(S().apps).filter(x => x.org === norm(org)).length >= 100)
        return { status: 409, error: 'Deze uitgeversplek heeft al honderd projecten.' };
      a = { sleutel: m.manifest.sleutel, org: norm(org), naam: m.manifest.naam,
        categorie: m.manifest.categorie, at: nu(), makerKey, live: null, ingetrokken: null };
      S().apps[a.sleutel] = a;
    }
    a.werkRevisie = (a.werkRevisie || (a.werk ? a.werk.revisie : 0)) + 1;
    const canon = { ...m.manifest, machtigingen: m.manifest.machtigingen.map(id => ({ id, doel: m.manifest.doelen[id] })) };
    delete canon.doelen;
    a.werk = { revisie: a.werkRevisie, at: nu(), manifest: canon,
      bestanden: b.bestanden.map(f => ({ pad: f.pad, inhoud: f.buf.toString('base64'), codering: 'base64' })) };
    boek('project-bewaard', a.sleutel, norm(org), { revisie: a.werk.revisie }); save();
    return { status: 200, ok: true, revisie: a.werk.revisie };
  }
  function leesWerk(org, sleutel) {
    const a = eigen(org, sleutel);
    if (!a) return weg();
    if (a.werk) return { status: 200, ok: true, werk: JSON.parse(JSON.stringify(a.werk)), eigendom: 'Het eigen werk blijft van de maker. RTG levert de uitvoeromgeving.' };
    const v = a.live ? versie(a.live) : Object.values(S().versies).reverse().find(v => v.sleutel === sleutel && ['gepubliceerd', 'ingetrokken', 'wacht-op-mens'].includes(v.status));
    if (!v) return { status: 404, error: 'Er is nog geen bewaard project of gepubliceerde bundel.' };
    const index = opslag.indexVan(sleutel, v.hash);
    if (!index) return { status: 409, error: 'De bronbundel is niet beschikbaar.' };
    const bestanden = [];
    for (const pad of Object.keys(index)) {
      const f = opslag.lees(sleutel, v.hash, pad, false);
      if (!f) return { status: 409, error: 'De bronbundel doorstaat de integriteitscontrole niet.' };
      bestanden.push({ pad, inhoud: f.buf.toString('base64'), codering: 'base64' });
    }
    const manifest = { ...v.manifest, machtigingen: v.manifest.machtigingen.map(id => ({ id, doel: v.manifest.doelen[id] })) };
    delete manifest.doelen;
    return { status: 200, ok: true, werk: { revisie: a.werkRevisie || 0, manifest, bestanden } };
  }
  function wisConcept(org, sleutel, revisie) {
    const a = eigen(org, sleutel);
    if (!a) return weg();
    if (!a.werk) return { status: 200, ok: true };
    if (a.werk.revisie !== Number(revisie)) return { status: 409, error: 'Haal eerst het actuele project op.' };
    a.werkRevisie = a.werk.revisie + 1;
    delete a.werk; boek('project-concept-gewist', sleutel, norm(org), {}); save();
    return { status: 200, ok: true, let: 'Het concept is gewist. Publicaties en hun beoordelingshistorie blijven afzonderlijk bestaan.' };
  }
  return { bewaar, lees: leesWerk, wisConcept };
}
module.exports = { maakProjectwerk };
