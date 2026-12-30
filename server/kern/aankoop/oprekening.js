/* MAG DIT BEDRIJF BIJ DEZE VERKOPER OP REKENING KOPEN? (eigenaarsbesluit 30 december 2026)

   De verkoper levert en wacht op zijn geld, dus hij kiest per bedrijf. Een medewerker
   vraagt het aan als zijn bedrijf voor het eerst iets koopt. De verkoper zegt ja of nee, en
   kan een ja later intrekken. Zonder ja koopt de medewerker gewoon prive.

   WIE AL KOCHT, HOUDT ZIJN JA. Een bedrijf met een zakelijke aankoop van voor dit besluit
   staat aan tot de verkoper anders kiest. Dat wordt afgelezen uit de aankopen zelf (het
   kenmerk, ./index.js); sinds dit besluit ontstaat er geen aankoop meer zonder ja.

   INTREKKEN WERKT VOORUIT. Wat al besteld is loopt door en wordt gefactureerd. Wat nog op
   akkoord van het bedrijf wacht, kan niet meer worden goedgekeurd: de verkoper wist er
   nog niet van.

   EEN VRAAG VERLOOPT NA VEERTIEN DAGEN, langs dezelfde ronde als een aankoop zonder akkoord.
   Op een vraag staat de personeelsplek van wie hem stelde, alleen zolang hij open is. */
'use strict';

const VRAAG_DAGEN = 14, NEE_DAGEN = 30, DAG = 86400000;

module.exports = ({ deps, beleid, fout, nu, alles, lidVan }) => {
  const { db, save, findSupplier, notify, notifySupplier } = deps;
  const klok = require('../../lib/klok');
  const eigen = require('../eigencollectie')({ db, domein: 'kern/aankoop/oprekening', bezit: { opRekening: 'kaart' } });
  const code = c => String(c || '').toUpperCase().slice(0, 20);
  const rijVan = (verkoper, org) => { const k = eigen.kijk('opRekening')[verkoper]; return (k && Object.hasOwn(k, org) && k[org]) || null; };
  const naam = c => { const s = findSupplier(c); return s ? s.name : c; };
  const ouder = (at, dagen) => klok.nu() - Date.parse(at) > dagen * DAG;
  const managers = body => ({ icon: 'rekening', title: 'Kopen op rekening', alleenVoor: { staffId: null }, body });
  function zet(verkoper, org, rij) {
    const alle = eigen.bak('opRekening');
    alle[verkoper] = { ...(Object.hasOwn(alle, verkoper) ? alle[verkoper] : null), [org]: rij };
    save();
  }
  function kochtAl(verkoper, org) {
    for (const [b, r] of alles()) if (r.zakelijk.org === org && b.verkoper(r) === verkoper) return r.zakelijk.sinds;
    return null;
  }

  /* 'ja' | 'gevraagd' | 'nee' | 'ingetrokken' | 'verlopen' | 'geen' */
  function rekeningstand(verkoper, org) {
    const r = rijVan(verkoper, org);
    if (r) return r.status === 'gevraagd' && ouder(r.at, VRAAG_DAGEN) ? 'verlopen' : r.status;
    return kochtAl(verkoper, org) ? 'ja' : 'geen';
  }
  /* Kan er nu gevraagd worden? Na een nee of intrekking pas na dertig dagen weer. */
  function kanVragen(verkoper, org) {
    const s = rekeningstand(verkoper, org), r = rijVan(verkoper, org);
    return s === 'geen' || s === 'verlopen' || (['nee', 'ingetrokken'].includes(s) && ouder(r.at, NEE_DAGEN));
  }
  /* De weigering bij het kopen zelf, of null. De tekst zegt wat de medewerker wel kan. */
  function rekeningWeigering(verkoper, org) {
    const s = rekeningstand(verkoper, org), v = naam(verkoper), o = naam(org);
    if (s === 'ja') return null;
    return { ...fout(409, s === 'gevraagd' ? v + ' besliste nog niet of ' + o + ' op rekening mag kopen. U kunt nu wel prive kopen.'
      : ['nee', 'ingetrokken'].includes(s) ? v + ' verkoopt niet op rekening aan ' + o + '. U kunt wel prive kopen.'
        : 'Vraag ' + v + ' eerst of ' + o + ' op rekening mag kopen. U kunt nu wel prive kopen.'), code: 'NIET_OP_REKENING' };
  }

  function vraagAan(key, body) {
    const org = code(body.org), verkoper = code(body.zaak), plek = beleid.werktBij(key, org);
    if (!plek || !findSupplier(org)) return fout(403, 'U werkt niet bij dit bedrijf.');
    if (!findSupplier(verkoper) || verkoper === org) return fout(404, 'Deze verkoper kennen we niet.');
    const s = rekeningstand(verkoper, org);
    if (s === 'ja' || s === 'gevraagd') return { ok: true, herhaald: true, stand: s };
    if (!kanVragen(verkoper, org)) return fout(409, naam(verkoper) + ' heeft dit kort geleden geweigerd. Na dertig dagen kunt u het opnieuw vragen.');
    zet(verkoper, org, { status: 'gevraagd', at: nu(), staffId: plek.id });
    notifySupplier(verkoper, managers(naam(org) + ' wil bij u op rekening kopen. U beslist bij Facturen.'));
    return { ok: true, stand: 'gevraagd' };
  }

  function hoorAanvrager(r, body) {
    const key = r && r.staffId != null && lidVan({ org: r.org, staffId: r.staffId });
    if (key) notify(key, { icon: 'rekening', title: 'Kopen op rekening', body, scope: 'orders' });
  }
  /* De verkoper beslist: ja, nee, of hij trekt een ja in. Hetzelfde nog eens verandert niets. */
  function beslisRekening(verkoper, actor, body) {
    const org = code(body.org), s = rekeningstand(verkoper, org), oud = rijVan(verkoper, org);
    if (s === 'geen') return fout(404, 'Dit bedrijf vroeg niet om op rekening te kopen.');
    const naar = body.ja === true ? 'ja' : s === 'ja' ? 'ingetrokken' : 'nee';
    if (s === naar || (naar === 'nee' && s === 'ingetrokken')) return { ok: true, herhaald: true, stand: s };
    zet(verkoper, org, { status: naar, at: nu(), door: deps.schoon(actor.name, 60) || 'manager' });
    const zin = naar === 'ja' ? ' mag nu op rekening kopen bij ' + naam(verkoper) + '.'
      : naar === 'nee' ? ' mag niet op rekening kopen bij ' + naam(verkoper) + '. Prive kopen kan wel.'
        : ' mag niet meer op rekening kopen bij ' + naam(verkoper) + '. Wat al besteld is, gaat door.';
    notifySupplier(org, managers(naam(org) + zin));
    if (s === 'gevraagd') hoorAanvrager({ ...oud, org }, naam(org) + zin);
    return { ok: true, stand: naar };
  }

  /* Wat de verkoper ziet: wie het vraagt, wie het mag en wie niet meer. */
  function rekeningBedrijven(verkoper) {
    const uit = new Map(), k = eigen.kijk('opRekening')[verkoper] || {};
    for (const org of Object.keys(k)) uit.set(org, k[org].at);
    for (const [b, r] of alles()) if (b.verkoper(r) === verkoper && !uit.has(r.zakelijk.org)) uit.set(r.zakelijk.org, r.zakelijk.sinds);
    const volgorde = { gevraagd: 0, ja: 1 };
    return [...uit].map(([org, sinds]) => ({ org, naam: naam(org), stand: rekeningstand(verkoper, org), sinds, door: (rijVan(verkoper, org) || {}).door || null }))
      .sort((a, b) => (volgorde[a.stand] ?? 2) - (volgorde[b.stand] ?? 2) || a.naam.localeCompare(b.naam)).slice(0, 200);
  }

  /* De ronde: een vraag waar niemand op antwoordde, sluit met bericht aan beide kanten. */
  function sluitVragen() {
    let n = 0;
    for (const [verkoper, k] of Object.entries(eigen.kijk('opRekening'))) for (const [org, r] of Object.entries(k || {})) {
      if (!r || r.status !== 'gevraagd' || !ouder(r.at, VRAAG_DAGEN)) continue;
      zet(verkoper, org, { status: 'verlopen', at: nu() }); n++;
      const zin = naam(verkoper) + ' antwoordde niet op de vraag of ' + naam(org) + ' op rekening mag kopen. U kunt het opnieuw vragen.';
      hoorAanvrager({ ...r, org }, zin);
      notifySupplier(org, managers(zin));
    }
    return n;
  }

  return { rekeningstand, kanVragen, rekeningWeigering, vraagAan, beslisRekening, rekeningBedrijven, sluitVragen };
};
