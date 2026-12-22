/* WAT IS ER OP UW BESTEMMING ECHT TE REGELEN? Verblijf, tafel, club, vip-
   shopping, wellness, activiteit en huurauto, in een lijst voor de plaats, de
   dagen en het aantal mensen van deze reis.

   GEEN AANBOD, GEEN REGEL. Elke rij is nagekeken bij het domein dat hem bezit:
   een kamer die vrij is, een tafel met plaats, een avond die de club zelf heeft
   gepubliceerd, een tijdvak dat openstaat. Een soort zonder aanbod komt niet
   terug; er is dus ook nooit een lege knop of "binnenkort". De voorbeeldavond
   die kern/uitgaan.js zaait telt niet mee: die heeft geen club bedacht.
   `bron` noemt het eigen aanbod van de zaak waar de prijs uit komt (haar prijs,
   maal nachten of personen). Dat is waar het bedrag vandaan komt, geen oordeel
   over wie eraan verdient; de interne zaakvlag gaat niet mee naar buiten.

   DEZE LAAG BEZIT NIETS EN BOEKT NIETS. `regel` zegt hoe het verder gaat:
     vraag   het lid kan het hier aanvragen, langs de gewone weg van dat domein
     open    er hoort een betaling bij, en die blijft in de eigen app
   VIP-SHOPPING is een dienst die een modehuis of juwelier zelf aanbiedt (een
   prive-afspraak, een passessie). RTG verzint die niet namens een winkel. */
'use strict';

const { dichtOp } = require('./activiteitendicht');
const { SLAAPHUIS } = require('./logies');
const DAG = 86400000, MAX_DAGEN = 14, MAX_PER_SOORT = 6;
const LABEL = { verblijf: 'Slapen', tafel: 'Uit eten', club: 'Clubs en uitgaan', shopping: 'Vip-shopping', wellness: 'Wellness', activiteit: 'Activiteiten', auto: 'Huurauto' };
const VOLWASSEN = ['club', 'bar', 'beachclub'];
const isDag = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d));
const plaats = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const cent = n => Math.round((Number(n) || 0) * 100);

function maakBestemmingsaanbod({ kern }) {
  const isVolwassen = sess => kern.leeftijdVan(kern.geborenVan(sess)) >= 18;
  /* De eerste dag in de reis waarop `lees(dag)` iets oplevert. */
  const eersteDag = (dagen, lees) => { for (const d of dagen) { const t = lees(d); if (t.length) return { datum: d, tijden: t }; } return null; };
  const diensten = (s, w, soort) => (s.services || []).filter(x => x.soort !== 'product').map(x => {
    const vrij = eersteDag(w.dagen, d => (kern.vakwerk.slots(s.code, x.id, d).tijden || []));
    return vrij && Object.assign({ soort, code: s.code, zaak: s.name, bron: 'aanbod:' + s.code, id: x.id, titel: x.name, prijs: cent(x.price), regel: w.vooraf(s) ? 'open' : 'vraag', link: '/apps/mall.html' }, vrij);
  }).filter(Boolean);

  const BRON = {
    verblijf: (s, w) => (w.tot > w.van && SLAAPHUIS.includes(s.type) ? s.rooms || [] : []).filter(r => r.available && kern.verblijfVrij(s.code, r.id, w.van, w.tot))
      .map(r => ({ soort: 'verblijf', code: s.code, zaak: s.name, bron: 'aanbod:' + s.code, id: r.id, titel: r.name, datum: w.van, tot: w.tot, tijden: [], prijs: cent(r.price * w.nachten), regel: 'vraag', link: '/apps/hotels.html' })),
    tafel(s, w) {
      if (!(s.tables || []).length || !kern.foodcourt.isEetgelegenheid(s)) return [];
      const vrij = eersteDag(w.dagen, d => (kern.foodcourt.tijden(s.code, d, w.personen).slots || []).filter(x => !x.vol).map(x => x.tijd));
      return vrij ? [Object.assign({ soort: 'tafel', code: s.code, zaak: s.name, bron: 'aanbod:' + s.code, id: s.code, titel: 'Tafel voor ' + w.personen, prijs: null, regel: 'vraag', link: '/apps/foodcourt.html' }, vrij)] : [];
    },
    club: (s, w) => (w.volwassen && VOLWASSEN.includes(s.type) && kern.optieAan(s, 'events') ? s.events || [] : [])
      .filter(e => e.published && !e.voorbeeld && e.date >= w.van && e.date <= w.tot && !(e.guests || []).some(g => g.key === w.key) &&
        (e.capacity || 0) - (e.guests || []).reduce((n, g) => n + (g.qty || 0), 0) >= w.personen)
      .map(e => ({ soort: 'club', code: s.code, zaak: s.name, bron: 'aanbod:' + s.code, id: e.id, titel: e.name, datum: e.date, tijden: e.time ? [e.time] : [], prijs: e.price ? cent(e.price * w.personen) : null, regel: w.personen <= 8 ? 'vraag' : 'open', link: '/apps/uitgaan.html' })),
    shopping: (s, w) => (w.caps(s).includes('retail') && w.caps(s).includes('services') ? diensten(s, w, 'shopping') : []),
    wellness: (s, w) => (s.type === 'wellness' ? diensten(s, w, 'wellness') : []),
    activiteit: (s, w) => (w.caps(s).includes('tickets') ? s.activiteiten || [] : []).map(a => {
      const vrij = eersteDag(w.dagen, d => (dichtOp(s, d, a.id) ? [] : (a.tijden || []).filter(t =>
        kern.ticketsVoorSlot(s.code, a.id, d, t).reduce((n, x) => n + (x.personen || 1), 0) + w.personen <= a.capaciteit)));
      return vrij && Object.assign({ soort: 'activiteit', code: s.code, zaak: s.name, bron: 'aanbod:' + s.code, id: a.id, titel: a.name, prijs: cent(a.prijs * w.personen), regel: 'open', link: '/apps/mall.html' }, vrij);
    }).filter(Boolean),
    auto(s, w) {
      if (!['verhuur', 'tweewielers'].includes(s.type) || w.tot <= w.van) return [];
      const bezet = new Set(kern.transactiesLid.boekingenVanZaak(s.code).filter(b => b.kind === 'huur' && b.van < w.tot && w.van < b.tot &&
        !['geannuleerd', 'geweigerd', 'afgerond'].includes(b.status)).map(b => b.autoId));
      return (s.autos || []).filter(a => a.actief !== false && !bezet.has(a.id) && (!a.minLeeftijd || w.leeftijd >= a.minLeeftijd))
        .map(a => ({ soort: 'auto', code: s.code, zaak: s.name, bron: 'aanbod:' + s.code, id: a.id, titel: a.name, datum: w.van, tot: w.tot, tijden: [], prijs: a.dagprijs != null ? cent(a.dagprijs * w.nachten) : null, regel: 'open', link: '/apps/mall.html' }));
    }
  };

  function bestemmingsaanbod(sess, body = {}) {
    const vandaag = require('./tijdzone').datumIn();
    const stad = plaats(body.stad), van = String(body.van || ''), personen = Number(body.personen) || 1;
    let tot = isDag(body.tot) ? String(body.tot) : van;
    if (!stad || !isDag(van) || van < vandaag || tot < van) return { status: 400, error: 'Geef een plaats en dagen vanaf vandaag.' };
    if (!Number.isInteger(personen) || personen < 1 || personen > 10) return { status: 400, error: 'Kies 1 tot 10 personen.' };
    if (Date.parse(tot) - Date.parse(van) > MAX_DAGEN * DAG) tot = new Date(Date.parse(van) + MAX_DAGEN * DAG).toISOString().slice(0, 10);
    const nachten = Math.round((Date.parse(tot) - Date.parse(van)) / DAG), leeftijd = kern.leeftijdVan(kern.geborenVan(sess));
    const w = { key: sess.key, van, tot, personen, nachten, leeftijd, volwassen: isVolwassen(sess), caps: s => kern.db.capsVan(s) || [],
      dagen: Array.from({ length: nachten + 1 }, (_, i) => new Date(Date.parse(van) + i * DAG).toISOString().slice(0, 10)),
      vooraf: s => kern.optieAan(s, 'betaalVooraf') || !(leeftijd >= 18) };
    const zaken = (kern.db.data.suppliers || []).filter(s => plaats(s.city) === stad && kern.salonZichtbaar(s) && !(s.mall && s.mall.verborgen) && !(s.settings && s.settings.ordersOpen === false));
    const soorten = [], stil = [];
    for (const [soort, lees] of Object.entries(BRON)) {
      /* Een bron die stukgaat is iets anders dan geen aanbod, en heet ook zo. */
      let rijen; try { rijen = zaken.flatMap(s => lees(s, w)); } catch (e) { stil.push(LABEL[soort]); continue; }
      if (rijen.length) soorten.push({ soort, label: LABEL[soort], aantal: rijen.length, items: rijen.sort((a, b) => (a.prijs || 0) - (b.prijs || 0)).slice(0, MAX_PER_SOORT) });
    }
    return { ok: true, stad: String(body.stad), van, tot, personen, soorten, stil };
  }
  return { bestemmingsaanbod };
}
module.exports = { maakBestemmingsaanbod };
