/* DE EMAIL ANALYST: KLIKS PER MAIL (MARKETING.md par. 3.3 en 6.6a).

   Besluit van de eigenaar: kliks tellen per MAIL, nooit wie klikte; opens
   worden niet gemeten (een opens-pixel is volgen). Een mail die de zaak via de
   balie of de PR Plus-nieuwsbrief verstuurde, wordt hier bij verzending
   geregistreerd met de ids van de afgeleverde berichten. Klikt een lid in de
   RTMAIL-lezer op een link in zo'n bericht, dan meldt de lezer dat met een POST
   (een GET die schrijft is in dit huis een fout); hier gaat de teller van die
   mail en die link een omhoog. Het bericht-id wijst naar de mail, niet naar een
   persoon, en er wordt niets over de klikker bewaard.

   Wat dit NIET meet, staat erbij: wie klikte, hoe vaak dezelfde persoon klikte,
   en of iemand de mail las zonder te klikken. Een lid dat vaak klikt, telt vaak. */
'use strict';

const MAX_MAILS = 200, MAX_BERICHTEN = 1000, MAX_LINKS = 40;

module.exports = ({ db, save }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/kliks',
    bezit: { marketingkliks: 'kaart', marketingklikindex: 'kaart' } });
  function registreer(code, ref, berichtIds, titel) {
    const z = String(code || ''), r = String(ref || '');
    const ids = (Array.isArray(berichtIds) ? berichtIds : []).map(String).filter(Boolean).slice(0, MAX_BERICHTEN);
    if (!z || !r || !ids.length) return { ok: true, geregistreerd: 0 };
    const alles = eigen.bak('marketingkliks');
    const per = (alles[z] = alles[z] || {});
    per[r] = { titel: String(titel || '').slice(0, 160), op: new Date().toISOString(), ontvangers: ids.length, kliks: 0, perLink: {} };
    const keys = Object.keys(per);
    const index = eigen.bak('marketingklikindex');
    if (keys.length > MAX_MAILS) {
      const weg = new Set(keys.sort((a, b) => String(per[a].op).localeCompare(String(per[b].op))).slice(0, keys.length - MAX_MAILS));
      for (const k of weg) delete per[k];
      for (const [id, w] of Object.entries(index)) if (w.zaak === z && weg.has(w.ref)) delete index[id];
    }
    for (const id of ids) index[id] = { zaak: z, ref: r };
    save();
    return { ok: true, geregistreerd: ids.length };
  }
  function klik(berichtId, url) {
    const w = eigen.kijk('marketingklikindex')[String(berichtId || '')];
    if (!w) return { ok: true, geteld: false };
    const per = eigen.bak('marketingkliks')[w.zaak] || {};
    const m = per[w.ref];
    if (!m) return { ok: true, geteld: false };
    const u = String(url || '').slice(0, 300);
    m.kliks++;
    if (m.perLink[u] != null || Object.keys(m.perLink).length < MAX_LINKS) m.perLink[u] = (m.perLink[u] || 0) + 1;
    save();
    return { ok: true, geteld: true };
  }
  function perMail(code) {
    const per = eigen.kijk('marketingkliks')[String(code || '')] || {};
    const mails = Object.entries(per).map(([ref, m]) => ({ ref, titel: m.titel, op: m.op, ontvangers: m.ontvangers, kliks: m.kliks,
      perLink: Object.entries(m.perLink).map(([url, n]) => ({ url, kliks: n })).sort((a, b) => b.kliks - a.kliks) }))
      .sort((a, b) => String(b.op).localeCompare(String(a.op)));
    return { ok: true, mails,
      nietGemeten: 'Wie klikte, hoe vaak dezelfde persoon klikte, en of een mail gelezen werd zonder klik: dat meten we niet.' };
  }
  return { registreer, klik, perMail };
};
