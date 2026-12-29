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

   DE TELLER ZELF MAG HET OOK NIET ZEGGEN, net als bij de Call Tracker (./campagnes.js).
   Een lid klikt op de campagnelink en reserveert een minuut later; die reservering ziet de
   zaak meteen, met codenaam. Springt er op dat moment een klik bij, dan weet zij dat dit
   lid haar mail kreeg en zich dus aanmeldde. Daarom:
   - de zaak ziet de stand van GISTERAVOND, ook in de volgorde van de links. Een mail
     bewaart de dag van de laatste telling en wat er aan het begin van die dag stond
     (`dag`, `voor`). De eerste telling van een dag legt dat vast; de lezing kiest alleen
     welke van de twee zij toont en schrijft niets;
   - onder de vijf geen getal, ook geen nul, en altijd dezelfde woorden (../kleinaantal.js
     `nogGeen`). Een link die de vijf niet haalde, staat er niet bij;
   - van een link nooit het aantal, alleen welke de vijf haalden. Naast het totaal zegt het
     anders dat van de andere: 7 kliks en 5 op de kaart is 2 op de campagnelink.
   Een mail van voor deze regel (27 december 2026) heeft geen dag. Of haar getal van gisteren
   is of van net weet niemand, dus staat er hooguit "5 of meer". Bij de eerstvolgende klik of
   mailing van de zaak krijgen al haar mails een dag, en de dag erna staat het getal er weer.

   Wat dit NIET meet, staat erbij: wie klikte, hoe vaak dezelfde persoon klikte,
   en of iemand de mail las zonder te klikken. Een lid dat vaak klikt, telt vaak. Wat dit NIET
   dekt: een dag met maar een klik en een reservering, net als bij de campagnes. */
'use strict';

const { eigenVeld } = require('../util');
const klein = require('../kleinaantal');
const klok = require('../../lib/klok');
const tijdzone = require('../tijdzone');
const MAX_MAILS = 200, MAX_LINKS = 40;

module.exports = ({ db, save, vandaag }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/kliks',
    bezit: { marketingkliks: 'kaart', marketingklikindex: 'kaart' } });
  const dag = vandaag || (() => tijdzone.datumIn(klok.datum()));

  /* Voor de eerste telling van een dag: wat er nu staat is de stand van gisteravond. */
  const nieuweDag = (m, d) => {
    if (m.dag && m.dag >= d) return;
    m.voor = { kliks: m.kliks || 0, perLink: { ...m.perLink }, ...(m.dag ? {} : { zonderDag: true }) };
    m.dag = d;
  };
  const oudeMails = (per, d) => { for (const m of Object.values(per)) if (!m.dag) nieuweDag(m, d); };
  /* De stand die de zaak mag zien. Is er vandaag nog niet geteld, dan is het echte getal
     ook dat van gisteravond. */
  const stand = (m) => (m.dag && m.dag < dag() ? m : m.voor || { kliks: m.kliks, perLink: m.perLink, zonderDag: true });

  /* `mailing` is de uitslag van rtmail.mailing: { zending, bezorgd }.
     `aantalDicht`: van deze mailing mag de zaak het aantal niet weten (./draaiboeken.js). */
  function telMail(code, ref, mailing, titel, aantalDicht) {
    const z = String(code || ''), r = String(ref || ''), { zending, bezorgd } = mailing || {};
    if (!z || !r || !zending || !(bezorgd > 0)) return { ok: true, geregistreerd: 0 };
    const alles = eigen.bak('marketingkliks');
    const per = (alles[z] = alles[z] || {}), d = dag();
    oudeMails(per, d);
    per[r] = { titel: String(titel || '').slice(0, 160), op: klok.datum().toISOString(), ontvangers: bezorgd, kliks: 0, perLink: {},
      dag: d, voor: { kliks: 0, perLink: {} }, ...(aantalDicht ? { aantalDicht: true } : {}) };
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
    const w = eigenVeld(eigen.kijk('marketingklikindex'), zending || berichtId);
    if (!w) return { ok: true, geteld: false };
    const per = eigen.bak('marketingkliks')[w.zaak] || {};
    const m = per[w.ref];
    if (!m) return { ok: true, geteld: false };
    const u = String(url || '').slice(0, 300), d = dag();
    oudeMails(per, d);
    nieuweDag(m, d);
    m.kliks++;
    if (m.perLink[u] != null || Object.keys(m.perLink).length < MAX_LINKS) m.perLink[u] = (m.perLink[u] || 0) + 1;
    save();
    return { ok: true, geteld: true };
  }
  /* De links die de vijf haalden, de meest geopende voorop. */
  const vaakst = (perLink) => Object.entries(perLink || {}).filter(([, n]) => klein.vanaf(n) !== null)
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([url]) => ({ url }));
  function perMail(code) {
    const per = eigenVeld(eigen.kijk('marketingkliks'), code) || {};
    /* Onder de vijf ontvangers ook geen kliks: een klik bij een mail aan een
       iemand zegt wie er klikte (../kleinaantal.js). Is het aantal zelf dicht, dan
       altijd: kliks die er soms wel en soms niet staan, zeggen anders of het er vijf waren. */
    const mails = Object.entries(per).map(([ref, m]) => {
      const dicht = m.aantalDicht || klein.klein(m.ontvangers), s = stand(m), n = klein.vanaf(s.kliks);
      const kliks = n !== null && s.zonderDag ? klein.MIN + ' of meer kliks' : klein.nogGeen(n, 'kliks');
      return { ref, titel: m.titel, op: m.op, ontvangers: m.aantalDicht ? null : klein.getal(m.ontvangers), kliks: dicht || s.zonderDag ? null : n,
        tekst: m.aantalDicht ? 'kliks blijven dicht: ' + klein.TE_WEINIG
          : (dicht ? 'kliks blijven dicht' : kliks) + ' bij ' + klein.woorden(m.ontvangers, 'ontvangers'),
        perLink: dicht ? [] : vaakst(s.perLink) };
    })
      .sort((a, b) => String(b.op).localeCompare(String(a.op)));
    return { ok: true, mails,
      nietGemeten: 'Dit is de stand van gisteravond; kliks van vandaag ziet u morgen. Onder de ' + klein.MIN + ' kliks noemen wij geen aantal, en een link met minder dan ' +
        klein.MIN + ' kliks staat er niet bij: dan zou te zien zijn om welke klant het gaat. ' +
        'Wie klikte, hoe vaak dezelfde persoon klikte, en of een mail gelezen werd zonder klik: dat meten we niet. ' +
        'Bij minder dan ' + klein.MIN + ' ontvangers, of een draaiboek met maar een paar klanten binnen of juist buiten de regel, tonen we ook geen kliks.' };
  }
  return { telMail, klik, perMail };
};
