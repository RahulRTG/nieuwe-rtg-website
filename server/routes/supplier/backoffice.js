/* Supplier (deelmodule): de backoffice: het slimme overzicht van de zaak
   (dagcijfers, weektrend, toppers, actiecentrum en briefing). Krijgt de
   gedeelde kern een keer bij het opstarten vanuit routes/supplier.js. */
module.exports = (kern) => {
  const { app, db, supplierAuth } = kern;
  const { ordersVanZaak, boekingenVanZaak } = kern.transactiesZaak;
  // Eén afgeleide dag per levende rij; verwijderde rijen blijven niet vastgehouden.
  // Bedragen, status, selectie en het weekvenster worden steeds opnieuw gelezen.
  const rijDagen = new WeakMap();
  /* zaakcommand OP AANROEPMOMENT uit de kern, en niet hierboven uit de
     destructurering. Deze router wordt opgehangen vóórdat opzet/aanbouw.js de
     zaak-commandolaag aan de kern hangt; wie hem hier vastpakt, pakt undefined
     en krijgt een 500 op het moment dat een echte zaak zijn backoffice opent.
     Dezelfde late binding die routes/supplier/genrepuls.js met zijn motoren
     doet, en om precies dezelfde reden. */


app.post('/api/supplier/backoffice', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const s = req.supplier;
  const en = req.body.lang === 'en';
  const nu = Date.now();
  const tz = require('../../kern/tijdzone'), dagen = new Map();
  // Alle tijden in dit synchrone verzoek horen bij dezelfde actuele zaakzone.
  // De volgende aanvraag bepaalt die opnieuw, ook na een gewijzigde plaats.
  const dagZaak = { tijdzone: tz.zaakZoneOfHuis(s) };
  // Alleen expliciete UTC-momenten mogen over verzoeken heen worden hergebruikt:
  // lokale datumtekst kan afhangen van de proceszone. De volledige tijd én de
  // opnieuw bepaalde zaakzone moeten gelijk zijn; geen afronding of tijdvenster.
  const dag = (iso, rij) => {
    if (typeof iso !== 'string') return tz.omzetdagVan(dagZaak, iso) || '';
    const eerder = rijDagen.get(rij);
    if (eerder && eerder.iso === iso && eerder.zone === dagZaak.tijdzone) return eerder.dag;
    if (!dagen.has(iso)) dagen.set(iso, tz.omzetdagVan(dagZaak, iso) || '');
    const uit = dagen.get(iso);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(iso))
      rijDagen.set(rij, { iso, zone: dagZaak.tijdzone, dag: uit });
    return uit;
  }; // omzetdag tot 05:00 (HORECA.md)
  const vandaag = tz.omzetdag(dagZaak);
  // Niet elke betaalde boeking heeft een genest service-object: ticket-/verblijf-
  // boekingen (en direct gezaaide rijen) dragen alleen een `kind`. Nooit blind
  // b.service.name lezen -- dat liet de hele backoffice crashen (500) op zulke rijen.
  const boekNaam = b => (b && b.service && b.service.name) || (b && b.kind) || 'Boeking';
  const orders = ordersVanZaak(s.code).filter(o => o.paid && o.status !== 'geweigerd' && o.status !== 'terugbetaald');
  const ritten = db.data.rides.filter(r => r.supplierCode === s.code && r.paid && r.status !== 'geweigerd');
  const boekingen = boekingenVanZaak(s.code).filter(b => b.paid && b.status !== 'geweigerd');
  // kassaverkopen zonder dubbeltellingen: RTG-codes zijn al app-omzet,
  // kamerlasten tellen pas bij het uitchecken
  const kassa = (db.data.posSales[s.code] || []).filter(v => v.method !== 'rtg' && v.method !== 'kamer');
  // Eén formatter voor deze zeven labels; de volgende aanvraag leest de proceszone opnieuw.
  const week = [], weekdag = new Intl.DateTimeFormat('nl-NL', { weekday: 'short' });
  for (let i = 6; i >= 0; i--) {
    const d = tz.plusDagen(vandaag, -i);
    week.push({ date: d,
      label: weekdag.format(new Date(d + 'T12:00:00')),
      omzet: 0, aantal: 0 });
  }
  // Eén doorloop per bron, in dezelfde optelvolgorde binnen iedere bron.
  // De vier subtotalen blijven gescheiden tot de bestaande dagoptelling;
  // dit bewaart ook de afronding van decimale bedragen. Alleen verzoeklokaal.
  const dagbakken = [[orders, 'total'], [ritten, 'quote'], [boekingen, 'price'], [kassa, 'total']]
    .map(([lijst, bedrag], bron) => {
      const bakken = new Map(week.map(d => [d.date, { omzet: 0, aantal: 0 }]));
      for (const rij of lijst) {
        const bak = bakken.get(dag(bron === 3 ? rij.at : (rij.paidAt || rij.at), rij));
        if (bak) { bak.omzet += rij[bedrag] || 0; bak.aantal++; }
      }
      return bakken;
    });
  for (const d of week) {
    const bakken = dagbakken.map(b => b.get(d.date));
    d.omzet = bakken.map(b => b.omzet).reduce((som, bedrag) => som + bedrag);
    d.aantal = bakken.reduce((som, b) => som + b.aantal, 0);
  }
  // toppers: wat verkoopt het best, app, kassa en boekingen samen
  const teller = { __proto__: null };   // een artikel heet zoals de zaak het noemt
  const telItems = lijst => { for (const it of (lijst || [])) { if (!it.name) continue; const t = teller[it.name] = teller[it.name] || { naam: it.name, aantal: 0, omzet: 0 }; t.aantal += it.qty || 1; t.omzet += (it.price || 0) * (it.qty || 1); } };
  for (const o of orders) telItems(o.items);
  for (const v of kassa) telItems(v.items);
  for (const b of boekingen) { const bn = boekNaam(b); const t2 = teller[bn] = teller[bn] || { naam: bn, aantal: 0, omzet: 0 }; t2.aantal += 1; t2.omzet += b.price || 0; }
  const toppers = Object.values(teller).sort((a, b) => b.omzet - a.omzet).slice(0, 8);
  /* HET ACTIECENTRUM KOMT UIT EEN GEDEELDE BRON, en stond hier tot vandaag met
     de hand geschreven. Dat werkte prima zolang dit het enige scherm was dat
     het toonde. Zodra de commandolaag van de zaak erbij kwam, zouden er twee
     bijna-gelijke lijsten zijn -- en die lopen uiteen, niet misschien maar
     zeker (LAT.md regel 4). Nu staat hij één keer, in kern/zaakcommand/signalen.js,
     en leest dit scherm hem net zo goed als de assistent.

     De vorm van het antwoord verandert niet: nog steeds { level, text } in de
     taal van het scherm. */
  const signalen = kern.zaakcommand.voor(s, { leiding: true }).signalen;
  const alerts = signalen.alerts(s, en, { leiding: true });
  // Alleen expliciet opvragen, achter dezelfde managerpoort. Gewone scherm-
  // en sessiecontroles betalen geen serialisatie/hash van de signalenbron.
  const bron = req.body.bronstempel === true
    ? { alertBron: signalen.bronstempel(s, { leiding: true }) } : {};
  const kassaVandaag = dagbakken[3].get(vandaag).omzet;
  const stats = {
    omzetVandaag: week[6].omzet,
    transactiesVandaag: week[6].aantal,
    kassaVandaag,
    omzetWeek: week.reduce((x, d2) => x + d2.omzet, 0),
    binnenNu: [...new Set((db.data.klok[s.code] || []).filter(e => dag(e.in, e) === vandaag && !e.out).map(e => e.name))].length,
    openActies: alerts.length
  };
  // dagbriefing in gewone taal, altijd uit de echte cijfers
  const eurF = n => '€ ' + Number(n).toLocaleString(en ? 'en-US' : 'nl-NL');
  const zin = [];
  zin.push(en
    ? 'Today ' + s.name + ' processed ' + stats.transactiesVandaag + ' transaction(s) for ' + eurF(stats.omzetVandaag) + ' (of which ' + eurF(kassaVandaag) + ' at the register); this week stands at ' + eurF(stats.omzetWeek) + '.'
    : 'Vandaag verwerkte ' + s.name + ' ' + stats.transactiesVandaag + ' transactie(s), goed voor ' + eurF(stats.omzetVandaag) + ' (waarvan ' + eurF(kassaVandaag) + ' via de kassa); de week staat op ' + eurF(stats.omzetWeek) + '.');
  if (toppers[0]) zin.push(en
    ? 'Best seller: ' + toppers[0].naam + ' (' + toppers[0].aantal + 'x, ' + eurF(toppers[0].omzet) + ').'
    : 'Topper: ' + toppers[0].naam + ' (' + toppers[0].aantal + 'x, ' + eurF(toppers[0].omzet) + ').');
  zin.push(stats.binnenNu
    ? (en ? stats.binnenNu + ' colleague(s) are clocked in right now.' : stats.binnenNu + ' collega(s) zijn nu ingeklokt.')
    : (en ? 'Nobody is clocked in right now.' : 'Er is nu niemand ingeklokt.'));
  const rood = alerts.filter(a => a.level === 'rood').length;
  zin.push(rood
    ? (en ? rood + ' item(s) are stuck; see the action list.' : rood + ' zaak/zaken lopen vast; zie de actielijst.')
    : alerts.length
      ? (en ? 'Nothing is stuck; ' + alerts.length + ' routine item(s) remain.' : 'Niets loopt vast; nog ' + alerts.length + ' routinepunt(en).')
      : (en ? 'Everything is running smoothly.' : 'Alles loopt.'));
  zin.push(en ? 'What RTG deducts is in your sales agreement under Accounting. With RTG Pay the payment service fee is deducted too.' : 'Wat RTG inhoudt, staat bij Boekhouding in uw verkoopafspraak. Bij RTG Pay gaat ook het tarief van de betaaldienst eraf.');
  res.json({ stats, week, toppers, alerts: alerts.slice(0, 12), briefing: zin.join(' '), ...bron });
});


};
