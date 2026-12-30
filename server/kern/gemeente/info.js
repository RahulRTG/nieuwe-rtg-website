/* Gemeente-domein "info": pijler 4, afval/belasting/bestuur. De afvalkalender per
   postcode, grofvuil op afspraak, de gemeentelijke aanslagen (OZB, afvalstoffen-
   en rioolheffing; deterministisch per inwoner, betalen via de geld-drempel) en de
   bekendmakingen. Plus het regie-dashboard van de medewerker. Krijgt de gedeelde
   ctx van kern/gemeente/index.js. */
const { demoAan } = require('../demostand');
const tijdzone = require('../tijdzone');
module.exports = (ctx) => {
  const { save, nu, vandaag, id, ref, schoon, seed, deGemeente, sseToSupplier, publiekeMelding, FRACTIES } = ctx;
  const G = ctx.opslag; // ./opslag.js

  function afvalVoor(postcode) {
    seed();
    const g = deGemeente();
    /* GEEN GEMEENTE, GEEN KALENDER. De terugval hieronder ({rest:2, gft:5, ...})
       rekende een volledige ophaalkalender uit zonder dat er een gemeente was
       aangesloten: drie data per fractie, netjes op de dag, en volledig
       verzonnen. Iemand die zijn container buiten zet op een datum die wij
       hebben bedacht, staat er 's ochtends alleen. Zonder gemeente zegt dit
       antwoord dat er nog geen kalender is. */
    if (!g || !g.gemeente || !g.gemeente.afval || !g.gemeente.afval.patroon) {
      return { ok: true, postcode: postcode || null, fracties: {}, gemeente: null, aangesloten: !!g,
        reden: g ? 'Jouw gemeente heeft hier nog geen ophaalkalender gezet.' : 'Er is nog geen gemeente aangesloten, dus er is geen ophaalkalender. Zodra jouw gemeente meedoet, staat hij hier.' };
    }
    const pat = g.gemeente.afval.patroon;
    // de postcode schuift het patroon een paar dagen op, zodat wijken verschillen
    const off = [...String(postcode || '00000')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 7;
    const start = tijdzone.datumIn(); // de ophaaldag is een dag in de gemeente, niet in de container
    const uit = {};
    for (const [fr, wd] of Object.entries(pat)) {
      const doel = (wd + off) % 7;
      const data = [];
      for (let i = 0; i < 28 && data.length < 3; i++) {
        const d = tijdzone.plusDagen(start, i);
        if (tijdzone.weekdagVan(d) !== doel) continue;
        // papier tweewekelijks
        if (fr === 'papier' && g && g.gemeente.afval.biweekPapier && Math.floor(i / 7) % 2 === 1) continue;
        data.push(d);
      }
      uit[fr] = { label: FRACTIES[fr], data };
    }
    return { ok: true, postcode: String(postcode || '').toUpperCase().slice(0, 8) || null, fracties: uit };
  }
  function grofvuilAanvraag(sess, codenaam, data) {
    seed();
    data = data || {};
    const wat = schoon(data.wat, 300);
    if (wat.length < 3) return { status: 400, error: 'Omschrijf wat er opgehaald moet worden.' };
    const g = deGemeente();
    const m = {
      id: id(), ref: ref('M'), gemeente: g ? g.code : 'GEMEENTE', categorie: 'afval', categorieLabel: 'Grofvuil op afspraak',
      tekst: 'Grofvuil: ' + wat, locatie: schoon(data.adres, 160) || null, lat: null, lng: null,
      melderKey: sess.key, melder: codenaam, status: 'gepland', ploeg: 'reiniging',
      updates: [{ tekst: 'Aangevraagd; de reiniging plant een ophaalmoment in.', at: nu(), door: 'systeem' }], at: nu()
    };
    G.pak('gemeenteMeldingen').unshift(m);
    save();
    if (g && sseToSupplier) sseToSupplier(g.code, 'sync', { scope: 'gemeente' });
    return { ok: true, aanvraag: publiekeMelding(m) };
  }

  /* De gemeentelijke aanslagen. IN DE DEMO staan er voorbeeldaanslagen klaar per
     inwoner (OZB, afvalstoffenheffing, rioolheffing), deterministisch afgeleid
     van de sleutel zodat de bedragen stabiel blijven. Betalen loopt via de
     geld-drempel (de AI vraagt eerst bevestiging); nooit de belofte dat een
     betaling al bij de belastingdienst verwerkt is voordat een mens dat ziet.

     DIT STOND ER, MAAR HET GEBEURDE ALTIJD. De regel hierboven zei "in de demo"
     en ensureAanslagen keek daar niet naar: elk lid dat zijn belastingen opende
     kreeg drie aanslagen op zijn naam, met bedragen en een openstaand saldo, van
     een gemeente die niet bestaat. Een verzonnen rekening van de overheid is het
     scherpste voorbeeld van wat een demo nooit mag doen. Nu volgt hij zijn eigen
     zin (kern/demostand.js): zonder demo is de lijst leeg. */
  const BELASTINGEN = [
    { soort: 'OZB', basis: 180, spreiding: 520 },
    { soort: 'Afvalstoffenheffing', basis: 240, spreiding: 120 },
    { soort: 'Rioolheffing', basis: 150, spreiding: 90 }
  ];
  function hash(s) { let h = 0x811c9dc5 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function ensureAanslagen(key) {
    if (!key || !demoAan()) return;
    const jaar = tijdzone.jaarIn();
    if (G.lijst('gemeenteAanslagen').some(a => a.key === key && a.jaar === jaar)) return;
    const h = hash(String(key) + jaar);
    BELASTINGEN.forEach((b, i) => {
      const bedrag = b.basis + ((h >>> (i * 5)) % (b.spreiding + 1));
      G.pak('gemeenteAanslagen').unshift({ id: id(), key, soort: b.soort, jaar, bedrag, betaald: false, at: nu() });
    });
    G.zet('gemeenteAanslagen', G.pak('gemeenteAanslagen').slice(0, 20000));
    save();
  }
  function belastingMijn(key) {
    seed(); ensureAanslagen(key);
    return G.lijst('gemeenteAanslagen').filter(a => a.key === key)
      .map(a => ({ id: a.id, soort: a.soort, jaar: a.jaar, bedrag: a.bedrag, betaald: !!a.betaald }));
  }
  function belastingBetaal(key, aid) {
    const a = G.lijst('gemeenteAanslagen').find(x => x.id === String(aid || '') && x.key === key);
    if (!a) return { status: 404, error: 'Aanslag niet gevonden.' };
    if (a.betaald) return { status: 409, error: 'Deze aanslag is al betaald.' };
    // er beweegt hier geen geld; alleen in Magnaat Test mag dit dus "betaald" heten
    if (!demoAan()) return { status: 409, error: 'Betalen kan niet via RTG. Gebruik de gegevens op de aanslag van je gemeente.' };
    a.betaald = true; a.betaaldAt = nu();
    save();
    return { ok: true, aanslag: { id: a.id, soort: a.soort, jaar: a.jaar, bedrag: a.bedrag, betaald: true } };
  }
  function bekendmakingen() {
    seed();
    return { ok: true, bekendmakingen: G.lijst('gemeenteBekend').slice(0, 40).map(b => ({ id: b.id, titel: b.titel, tekst: b.tekst, soort: b.soort, at: b.at })) };
  }

  /* ---- gemeente-medewerkers ---- */
  function bekendmakingMaak(actor, data) {
    seed();
    data = data || {};
    const titel = schoon(data.titel, 120), tekst = schoon(data.tekst, 800);
    if (titel.length < 3 || tekst.length < 3) return { status: 400, error: 'Vul een titel en tekst in.' };
    const soort = ['algemeen', 'raad', 'verkeer', 'vergunning'].includes(data.soort) ? data.soort : 'algemeen';
    const b = { id: id(), gemeente: (deGemeente() || {}).code || 'GEMEENTE', titel, tekst, soort, door: actor || 'gemeente', at: nu() };
    G.pak('gemeenteBekend').unshift(b);
    G.zet('gemeenteBekend', G.pak('gemeenteBekend').slice(0, 500));
    save();
    return { ok: true, bekendmaking: { id: b.id, titel, tekst, soort, at: b.at } };
  }
  function regie() {
    seed();
    /* De vergunningen heten hier V en niet G: G is de opslag van deze module, en
       een lokale `const G` op deze regel maakt de opslag binnen de hele functie
       onbereikbaar tot hij is gevuld -- de eerste `G.lijst` gooide daarop, en de
       regiekamer gaf elke keer een 500 (gevonden door de herhaalproef). */
    const M = G.lijst('gemeenteMeldingen'), A = G.lijst('gemeenteAfspraken'), V = G.lijst('gemeenteVergunningen');
    const open = M.filter(m => !['opgelost', 'afgewezen'].includes(m.status));
    const perPloeg = {};
    for (const m of open) perPloeg[m.ploeg] = (perPloeg[m.ploeg] || 0) + 1;
    return {
      ok: true,
      meldingenOpen: open.length,
      meldingenPerPloeg: perPloeg,
      afsprakenVandaag: A.filter(a => a.datum === vandaag() && a.status === 'gepland').length,
      vergunningenOpen: V.filter(v => ['ingediend', 'in behandeling'].includes(v.status)).length,
      bekendmakingen: G.lijst('gemeenteBekend').length
    };
  }

  return { afvalVoor, grofvuilAanvraag, belastingMijn, belastingBetaal, bekendmakingen, bekendmakingMaak, regie };
};
