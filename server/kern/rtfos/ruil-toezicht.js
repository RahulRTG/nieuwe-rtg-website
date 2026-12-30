/* Foundation OS, deel "ruil", het toezicht en het einde (zie ./ruil.js voor de vijf grendels).

   Twee meldingen halen een aanbod uit de lijst, en het scherm zei dan "iemand van de
   stichting kijkt ernaar". Niemand keek: er was geen plek waar het stond. Nu komt een melding
   in de wachtrij die het kantoor al heeft (../moderatie-media.js), met een besluit op naam,
   bericht aan de eigenaar en de melders, en een keer bezwaar.

   WAT HIER GEEN BERICHT GEEFT: belangstelling. Dat blijft een signaal dat de eigenaar zelf
   ophaalt (grendel 2). Wie belangstelling toonde, ziet in zijn eigen lijst hoe het afliep.

   Na ZESTIG dagen vraagt de ronde of het er nog is; na NEGENTIG gaat het aanbod uit de lijst. */
'use strict';
const klok = require('../../lib/klok');
const DAG = 86400000, VRAAG = 60, WEG = 90, MELDGRENS = 2;

module.exports = (ctx) => {
  const { nu, schoon, S, audit, stadVan, save = () => {}, meld: stuur = () => {} } = ctx;
  const LINK = '/apps/foundation/buurtruil.html';
  const zeg = (r, title, body) => stuur(r.key, { icon: 'foundation', title, body, link: LINK });
  const vind = id => S().ruil.find(r => r.id === String(id || '')) || null;
  const melder = m => m.van || m.door; // oude rijen heten nog `door`

  /* Melden verbergt en oordeelt niet. Zie grendel 3. */
  function meld(codenaam, b) {
    b = b || {};
    const ik = schoon(codenaam, 60);
    if (!ik) return { status: 401, error: 'Hiervoor is een eigen RTG-account nodig.' };
    const rij = vind(b.id);
    if (!rij || rij.status === 'weggehaald') return { status: 404, error: 'Dit aanbod bestaat niet (meer).' };
    if (rij.codenaam === ik) return { status: 400, error: 'Dit is je eigen aanbod; je kunt het intrekken.' };
    if (rij.meldingen.some(m => melder(m) === ik)) return { status: 409, error: 'Je hebt dit al gemeld.' };
    rij.meldingen.push({ van: ik, reden: schoon(b.reden, 200), at: nu() });
    let verborgen = false;
    // wat een mens heeft teruggezet, verdwijnt niet nog eens vanzelf (../moderatie.js)
    if (rij.meldingen.filter(m => !m.besluit).length >= MELDGRENS && rij.status === 'open' && !rij.beoordeeld) {
      rij.status = 'verborgen'; verborgen = true;
      zeg(rij, 'Je aanbod staat even niet in de lijst', 'Er zijn meldingen over "' + rij.titel + '". Een medewerker kijkt ernaar en je hoort de uitkomst.');
    }
    audit(ik, 'ruil.meld', rij.id, verborgen ? 'verborgen na ' + rij.meldingen.length : String(rij.meldingen.length));
    return { ok: true, verborgen,
      /* Wat ER GEBEURDE en geen dankwoord: onder de grens gebeurt er nog niets,
         en dat hoort de melder te weten. */
      bericht: verborgen
        ? 'Dit aanbod staat niet meer in de lijst. Iemand van de stichting kijkt ernaar en je hoort de uitkomst.'
        : 'Genoteerd. Er is nog niets verborgen: een medewerker bekijkt je melding en je hoort de uitkomst.' };
  }

  /* De werkvoorraad van een stad; het besluit valt in de wachtrij hieronder. */
  function gemeld(stadId) {
    const stad = stadVan(stadId);
    if (!stad) return { status: 404, error: 'Deze stadsafdeling kennen we niet.' };
    const rijen = S().ruil.filter(r => r.stad === stad.id && r.meldingen.length)
      .sort((x, y) => y.meldingen.length - x.meldingen.length)
      .slice(0, 200)
      .map(r => ({ id: r.id, titel: r.titel, wat: r.wat, van: r.codenaam, status: r.status,
        meldingen: r.meldingen.map(m => ({ reden: m.reden, at: m.at })) }));
    return { ok: true, stad: { id: stad.id, naam: stad.naam }, gemeld: rijen };
  }

  /* De bron voor de wachtrij. Een melding weet niet bij welk aanbod hij hoort; dat onthoudt
     deze kaart, want de wachtrij schrijft het besluit op de melding zelf. */
  const bij = new WeakMap();
  const bron = { naam: 'de Buurtruil', scherm: LINK,
    rijen: () => S().ruil.flatMap(r => r.meldingen.map(m => { if (!m.van) m.van = m.door; bij.set(m, r.id); return m; })),
    idVan: m => bij.get(m) || '',
    item: id => { const r = vind(id); return r && r.status !== 'weggehaald' ? { key: r.key || null, codenaam: r.codenaam,
      tekst: r.titel + (r.wat ? ': ' + r.wat : ''), verborgen: r.status === 'verborgen' } : null; },
    haal: id => { const r = vind(id), was = r.status === 'verborgen' ? 'open' : r.status; r.status = 'weggehaald'; return { id: r.id, was }; },
    zet: weg => { const r = vind(weg.id); if (!r) return false; r.status = weg.was; r.beoordeeld = true; return true; },
    wis: weg => { const r = vind(weg.id); if (r) Object.assign(r, { titel: 'Weggehaald', wat: '', interesse: [] }); },
    klaar: m => { const r = vind(bij.get(m));
      if (!r || m.besluit !== 'terugzetten') return;
      r.beoordeeld = true;
      if (r.status === 'verborgen') { r.status = 'open'; zeg(r, 'Je aanbod staat er weer', 'Een medewerker heeft "' + r.titel + '" bekeken en het teruggezet.'); } } };

  /* De ronde (server/opzet/verloopronde.js). */
  function ronde() {
    let gedaan = 0;
    for (const r of S().ruil) {
      if (r.status !== 'open') continue;
      const oud = klok.nu() - Date.parse(r.at);
      if (oud >= WEG * DAG) {
        r.status = 'ingetrokken'; r.dichtAt = nu(); gedaan++;
        zeg(r, 'Je aanbod is uit de lijst', '"' + r.titel + '" stond er drie maanden. Je kunt het opnieuw plaatsen.');
      } else if (oud >= VRAAG * DAG && !r.gevraagdAt) {
        r.gevraagdAt = nu(); gedaan++;
        zeg(r, 'Is dit er nog?', '"' + r.titel + '" staat er twee maanden. Is het weg, zet het dan op "Het is weg". Na drie maanden gaat het vanzelf uit de lijst.');
      }
    }
    if (gedaan) save();
    return { gedaan };
  }

  /* Het account wordt gewist: het eigen aanbod weg, en de codenaam uit dat van anderen. */
  function vergeet(codenaam) {
    const s = S(), voor = s.ruil.length;
    s.ruil = s.ruil.filter(r => r.codenaam !== codenaam);
    for (const r of s.ruil) {
      r.interesse = r.interesse.filter(c => c !== codenaam);
      for (const m of r.meldingen) if (melder(m) === codenaam) { m.van = null; delete m.door; }
    }
    save();
    return voor - s.ruil.length;
  }
  const uitvoer = codenaam => ({
    aanbod: S().ruil.filter(r => r.codenaam === codenaam).map(r => ({ titel: r.titel, wat: r.wat, staat: r.staat, soort: r.soort, stand: r.status, at: r.at })),
    belangstelling: S().ruil.filter(r => r.interesse.includes(codenaam)).map(r => r.titel),
    gemeld: S().ruil.flatMap(r => r.meldingen.filter(m => melder(m) === codenaam).map(m => ({ titel: r.titel, reden: m.reden, at: m.at }))) });

  return { meld, gemeld, bron, ronde, vergeet, uitvoer, MELDGRENS };
};
module.exports.MELDGRENS = MELDGRENS;
