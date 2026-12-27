'use strict';
// WorkOS verbindt een geaccepteerde opdracht aan de bestaande factuurmotor.
// Concern en Onderneming bepalen de verkoper; de browser kan hem niet kiezen.
// Namens een zaak factureert alleen wie er NU beheerder is: dezelfde vraag als
// de onderneming zelf stelt (kern/onderneming/zaakband.js).
const V = require('./praktijk-vorm');
const SOM = require('../kern/regelsom');
const UREN = require('./taak-uren-factuur');
const KETEN = require('./zaakketen');
const BAND = require('../kern/onderneming/zaakband');
module.exports = ({ kern, crypto, log }) => {
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const band = BAND({ findSupplier: code => kern.findSupplier(code), beheertZaak: (code, key) => KETEN.beheertZaak(kern.accounts, code, key) });
  const verkoper = band.eenmaal(g => {
    const e = g.w.entiteitId && kern.concernWerk.entiteitVind(g.w.entiteitId);
    const o = e?.onderneming && kern.ondernemingVind(e.onderneming);
    const s = band.zaakVan(o);
    if (!e || !o || !(s || band.verbroken(o)) || e.eigenaar !== o.eigenaar)
      return V.fout('Verbind de werkruimte eerst met de Concern-entiteit, onderneming en eigen zaak.', 409);
    if (!g.l.rtgKey || g.l.rtgKey !== e.eigenaar)
      return { ...V.fout('Factureren vraagt het eigen gekoppelde account van de entiteitseigenaar.', 403), recht: 'entiteit.eigenaar' };
    if (!s) return { ...band.weigering(o), recht: 'zaak.beheerder' };
    return { entiteitId: e.id, ondernemingId: o.id, code: s.code, naam: s.name, land: s.land };
  });
  /* Wie namens de zaak iets vastlegt of verstuurt. Dat houdt eerder op dan lezen: een door
     RTG stilgezette zaak leest haar beheerder nog, maar zij boekt niets meer. */
  const schrijver = g => {
    const v = verkoper(g); if (v.error) return v;
    const nee = band.stil(kern.findSupplier(v.code));
    return nee ? { ...nee, recht: 'zaak.actief' } : v;
  };
  function bron(g, b) {
    const p = V.project(g.w, b.projectId), x = V.details(g.w, p);
    if (!p) return V.fout('Deze opdracht is niet gevonden.', 404);
    const v = verkoper(g); if (v.error) return v;
    if (x.valuta !== 'EUR' || x.decimalen !== 2)
      return V.fout('Deze factuurmotor is voor EUR aangesloten.', 409);
    if (!['bevestigd', 'ingepland', 'uitgevoerd', 'afgerond'].includes(x.stand) || !x.akkoord || !x.voorstel)
      return V.fout('Factureren vraagt een geaccepteerde opdracht.', 409);
    const klant = V.pak(g.w.klanten, x.klantId);
    if (!klant) return V.fout('De klantbron ontbreekt.', 409);
    return { p, x, v, klant, ref: 'werk:' + g.w.code + ':' + p.id };
  }
  function voorbereiding(g, b) {
    if (b.documentSoort === 'betaalregeling') {
      const d = vind(g, b); if (d.error) return d;
      return kern.facturatie.regelingVoorbeeld({ ...b, factuurId: d.factuur.id, verkoperCode: d.factuur.verkoper.code, actor: g.l.id });
    }
    if (b.documentSoort === 'creditnota') {
      const d = vind(g, b); if (d.error) return d;
      return kern.facturatie.creditnotaVoorbeeld({ ...b, factuurId: d.factuur.id, verkoperCode: d.factuur.verkoper.code, actor: g.l.id });
    }
    const d = bron(g, b); if (d.error) return d;
    if (d.x.factuurRef) return V.fout('Deze opdracht heeft al een factuur. Open de bestaande factuur.', 409);
    if (d.x.wijzigingen?.some(r => r.stand === 'voorstel')) return V.fout('Handel het open wijzigingsvoorstel af vóór facturatie.', 409);
    if (!Number.isInteger(b.betaaltermijn) || b.betaaltermijn < 1 || b.betaaltermijn > 365)
      return V.fout('Kies een betaaltermijn van 1 tot 365 dagen.');
    if (!Array.isArray(b.regels) || !b.regels.length || b.regels.length > 60)
      return V.fout('Geef 1 tot 60 factuurregels.');
    const regels = [];
    for (const r of b.regels) {
      if (!r || !V.tekst(r.omschrijving, 120) || !Number.isInteger(r.aantal) || r.aantal < 1 || r.aantal > 10000 ||
          !V.prijs(r.stukMinor) || typeof r.btw !== 'number' || SOM.tariefVan(r.btw) === null)
        return V.fout('Iedere regel vraagt een omschrijving, geheel aantal, prijs inclusief btw en expliciet btw-percentage.');
      regels.push({ omschrijving: V.tekst(r.omschrijving, 120), aantal: r.aantal, stuk: r.stukMinor / 100, btw: r.btw });
    }
    const som = SOM.verwerkRegels(regels);
    if (Math.round(som.totaal * 100) !== d.x.bedragMinor || !(som.totaal > 0))
      return V.fout('De factuurregels moeten exact aansluiten op het geaccepteerde totaalbedrag.', 409);
    const uren = UREN.kies(g.w, d.p.id, b.urenIds); if (uren.error) return uren;
    const invoer = { regels, betaaltermijn: b.betaaltermijn, uren: uren.regels };
    return { ok: true, bronVersie: hash({ werkruimte: g.w.code, project: d.p.id, opdracht: d.x, verkoper: d.v, klant: d.klant, invoer }),
      projectId: d.p.id, verkoper: d.v, klant: { id: d.klant.id, naam: d.klant.naam }, valuta: 'EUR',
      ...som, betaaltermijn: b.betaaltermijn, uren: uren.regels,
      let: 'Controleer verkoper, klant en uw btw-keuze. Boeken maakt een open factuur; het verstuurt en incasseert niets.' };
  }
  function boek(g, b) {
    if (b.documentSoort === 'creditnota') {
      const d = vind(g, b); if (d.error) return d;
      const r = kern.facturatie.crediteerInBundel({ ...b, factuurId: d.factuur.id, verkoperCode: d.factuur.verkoper.code, actor: g.l.id });
      if (!r.error) log(g.w, g.l, 'factuur-gecrediteerd', d.factuur.id, r.factuur.id);
      return r;
    }
    const p = voorbereiding(g, b); if (p.error) return p;
    if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true || b.bronVersie !== p.bronVersie)
      return V.fout('Controleer en bevestig eerst het actuele factuurvoorbeeld.', 409);
    const d = bron(g, b);
    const r = kern.facturatie.boekInBundel({ soort: 'dienst', verkoperCode: d.v.code, verkoperNaam: d.v.naam,
      koper: { naam: d.klant.naam }, regels: p.regels, betaald: false, betaaltermijn: p.betaaltermijn,
      methode: null, classificatie: 'zakelijk', ref: d.ref });
    if (r.uit.error) return r.uit;
    UREN.verbind(g.w, p.uren, r.uit.factuur.id);
    d.x.factuurRef = r.uit.factuur.id; d.x.versie++;
    log(g.w, g.l, 'opdracht-gefactureerd', d.p.id, d.x.factuurRef);
    // Geen RTMail/automatisering aanroepen: verzending is een aparte keuze.
    return { ok: true, factuur: r.uit.factuur, projectId: d.p.id, versie: d.x.versie };
  }
  function vind(g, b) {
    // Een annulering of verwijderde klant verandert een reeds geboekte factuur
    // niet. Lezen en afwikkelen volgen haar bewaarde verwijzing en verkoper.
    const p = V.project(g.w, b.projectId), x = V.details(g.w, p);
    if (!p) return V.fout('Deze opdracht is niet gevonden.', 404);
    const v = verkoper(g); if (v.error) return v;
    const f = x.factuurRef && kern.facturatie.vind(x.factuurRef);
    if (!f || f.ref !== 'werk:' + g.w.code + ':' + p.id || f.verkoper.code !== v.code)
      return V.fout('Geen passende factuur gevonden voor deze opdracht en verkoper.', 404);
    return { ok: true, factuur: f };
  }
  return { voorbereiding, boek, vind, verkoper, schrijver };
};
