/* DE EMAIL ANALYST: KLIKS PER MAIL (MARKETING.md par. 3.3 en 6.6a).

   Besluit van de eigenaar: kliks tellen per MAIL, nooit wie klikte; opens
   worden niet gemeten (een opens-pixel is volgen). Een mail die de zaak via de
   balie of de PR Plus-nieuwsbrief verstuurde, wordt hier bij verzending
   geregistreerd met het nummer van haar mailing en het aantal brieven
   (../rtmail-bezorg.js), niet met een lijst van brieven: hoeveel ontvangers er
   ook waren, elke klik telt. Klikt een lid in de RTMAIL-lezer op een link in
   zo'n bericht, dan meldt de lezer dat met een POST (een GET die schrijft is in
   dit huis een fout); hier gaat de teller van die mail en die link een omhoog.
   Het nummer wijst naar de mail, niet naar een persoon, en er wordt niets over
   de klikker bewaard. Mail van voor 22 december 2026 staat er nog per bericht in.

   Wat dit NIET meet, staat erbij: wie klikte, hoe vaak dezelfde persoon klikte,
   en of iemand de mail las zonder te klikken. Een lid dat vaak klikt, telt vaak. */
'use strict';

const klein = require('../kleinaantal');
const MAX_MAILS = 200, MAX_LINKS = 40;

module.exports = ({ db, save }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/kliks',
    bezit: { marketingkliks: 'kaart', marketingklikindex: 'kaart' } });
  /* `mailing` is de uitslag van rtmail.mailing: { zending, bezorgd }.
     `aantalDicht`: van deze mailing mag de zaak het aantal niet weten (./draaiboeken.js). */
  function telMail(code, ref, mailing, titel, aantalDicht) {
    const z = String(code || ''), r = String(ref || ''), { zending, bezorgd } = mailing || {};
    if (!z || !r || !zending || !(bezorgd > 0)) return { ok: true, geregistreerd: 0 };
    const alles = eigen.bak('marketingkliks');
    const per = (alles[z] = alles[z] || {});
    per[r] = { titel: String(titel || '').slice(0, 160), op: new Date().toISOString(), ontvangers: bezorgd, kliks: 0, perLink: {},
      ...(aantalDicht ? { aantalDicht: true } : {}) };
    const keys = Object.keys(per);
    const index = eigen.bak('marketingklikindex');
    if (keys.length > MAX_MAILS) {
      const weg = new Set(keys.sort((a, b) => String(per[a].op).localeCompare(String(per[b].op))).slice(0, keys.length - MAX_MAILS));
      for (const k of weg) delete per[k];
      for (const [id, w] of Object.entries(index)) if (w.zaak === z && weg.has(w.ref)) delete index[id];
    }
    index[zending] = { zaak: z, ref: r };
    save();
    return { ok: true, geregistreerd: bezorgd };
  }
  function klik(berichtId, url, zending) {
    const w = eigen.kijk('marketingklikindex')[String(zending || berichtId || '')];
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
    /* Onder de vijf ontvangers ook geen kliks: een klik bij een mail aan een
       iemand zegt wie er klikte (../kleinaantal.js). Is het aantal zelf dicht, dan
       altijd: kliks die er soms wel en soms niet staan, zeggen anders of het er vijf waren. */
    const mails = Object.entries(per).map(([ref, m]) => {
      const dicht = m.aantalDicht || klein.klein(m.ontvangers), kliks = m.kliks + (m.kliks === 1 ? ' klik' : ' kliks');
      return { ref, titel: m.titel, op: m.op, ontvangers: m.aantalDicht ? null : klein.getal(m.ontvangers), kliks: dicht ? null : m.kliks,
        tekst: m.aantalDicht ? 'kliks blijven dicht: ' + klein.TE_WEINIG
          : (dicht ? 'kliks blijven dicht' : kliks) + ' bij ' + klein.woorden(m.ontvangers, 'ontvangers'),
        perLink: dicht ? [] : Object.entries(m.perLink).map(([url, n]) => ({ url, kliks: n })).sort((a, b) => b.kliks - a.kliks) };
    })
      .sort((a, b) => String(b.op).localeCompare(String(a.op)));
    return { ok: true, mails,
      nietGemeten: 'Wie klikte, hoe vaak dezelfde persoon klikte, en of een mail gelezen werd zonder klik: dat meten we niet. ' +
        'Bij minder dan ' + klein.MIN + ' ontvangers, of een draaiboek met maar een paar klanten binnen of juist buiten de regel, tonen we ook geen kliks.' };
  }
  return { telMail, klik, perMail };
};
