/* ============================================================================
   DE SEARCH-AFDELING VAN HET MARKETINGTEAM (MARKETING.md par. 3.5, stap 7).

   Besluit van de eigenaar: alles intern. Er is geen SEO voor het open web; deze
   afdeling werkt aan de vindbaarheid in de RTG-browser.

     SEO Writer       stelt een korte beschrijving en trefwoorden voor, uit de
                      tekst van de site en het merkdossier. Het voorstel gaat
                      op de balie; pas na goedkeuring staan ze op de site
                      (de website-uitgang, routes/supplier/marketing-uitgangen.js).
     Keyword Finder   stelt woorden voor uit de expliciete eigen site-inhoud
                      en het merkdossier, met die bronnen erbij. Dit is geen
                      meting van zoekvraag; vrije zoektekst wordt niet gelezen.
     Rank Tracker     zegt per dag hoe vaak de site in de zoekresultaten stond,
                      en hoe vaak ze werd geopend. Dat laatste is elke opening,
                      niet alleen die vanuit zoeken, en dat staat erbij.

   ZONDER MODEL, zoals ./agents.js. De SEO Writer neemt de eerste zinnen van de
   site als beschrijving en de woorden die er het vaakst in staan als
   trefwoorden. Hij verzint niets; de manager vult aan op de balie.

   De site en de tellingen komen van buiten, aangereikt als `web` (door
   ./index.js uit de smalle ingang opzet/kanalentoegang.js). */
'use strict';

const STOP = new Set(('de het een en van in op te voor met aan bij uit door over als dan dat die dit deze zijn is was wordt worden ' +
  'heeft hebben ook nog maar niet geen wij u je jij ons onze uw jouw hun er hier waar wat wie hoe om tot naar zo al meer ' +
  'veel vanaf alle elke ieder iets kan kunnen zal zullen wel zeer echt graag even tijdens zonder tussen onder boven').split(' '));
const MAX_TREFWOORDEN = 8;

const woorden = (t) => String(t || '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/* De eerste zinnen van een tekst, tot ongeveer 160 tekens, afgebroken op een zin. */
function beginTekst(tekst, max = 160) {
  const t = String(tekst || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const zinnen = t.match(/[^.!?]+[.!?]+/g) || [];
  let uit = '';
  for (const z of zinnen) {
    if ((uit + z).trim().length > max) break;
    uit += z;
  }
  return (uit.trim() || t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…');
}

/* De woorden die het vaakst voorkomen, zonder stopwoorden, minstens vier letters. */
function vaakste(tekst, n) {
  const tel = new Map();
  for (const w of woorden(tekst)) {
    if (w.length < 4 || w.length > 40 || STOP.has(w) || /^\d+$/.test(w)) continue;
    tel.set(w, (tel.get(w) || 0) + 1);
  }
  return [...tel.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([w]) => w);
}

module.exports = ({ dossier, balie, web }) => {
  const bron = (code) => {
    const s = web ? web.stand(code) : null;
    const d = dossier.huidig(code);
    const bronnen = [{ id: 'site', tekst: [s && s.site ? s.site.titel : '', s ? s.tekst : ''].join(' ') },
      { id: 'merkdossier', tekst: d ? d.publiek : '' }];
    return { s, d, bronnen };
  };

  function keywordFinder(bronnen, al) {
    const bestaand = new Set(al || []);
    const termen = vaakste(bronnen.map(b => b.tekst).join(' '), 20);
    return termen.filter(term => !bestaand.has(term)).slice(0, MAX_TREFWOORDEN).map(term => ({
      term, bronnen: bronnen.filter(b => woorden(b.tekst).includes(term)).map(b => b.id)
    }));
  }

  function lees(code) {
    const { s, bronnen } = bron(code);
    if (!s || !s.site) return { ok: true, site: null, uitleg: 'Deze zaak heeft nog geen website op het RTG-web. Maak die eerst in de website-maker.' };
    const som = (rij) => (rij || []).reduce((n, r) => n + (r.aantal || 0), 0);
    return {
      ok: true, site: s.site, vindbaar: s.vindbaar || null,
      rank: { verschenen: som(s.verschenen), geopend: som(s.geopend), dagen: s.verschenen || [] },
      suggesties: keywordFinder(bronnen, s.vindbaar ? s.vindbaar.trefwoorden : []),
      nietGemeten: ['wie er zocht', 'wanneer op de dag', 'of een opening uit de zoekresultaten kwam', 'marktbrede zoekvraag']
    };
  }

  function seoVoorstel(code, door) {
    const { s, d, bronnen } = bron(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    if (!s || !s.site) return { error: 'Deze zaak heeft nog geen website op het RTG-web.', status: 409 };
    const beschrijving = beginTekst(s.tekst || d.publiek || s.site.titel);
    if (!beschrijving) return { error: 'De site heeft nog geen tekst om een beschrijving uit te maken.', status: 409 };
    const suggesties = keywordFinder(bronnen, []);
    const trefwoorden = suggesties.map(s => s.term);
    const concept = 'Beschrijving: ' + beschrijving + '\nTrefwoorden: ' + trefwoorden.join(', ');
    const r = balie.voorstel(code, { soort: 'vindbaar', uitgang: 'website', concept, agent: 'SEO Writer' }, door, { werkwijze: 'opzet' });
    if (r.error) return r;
    return { ...r, werkwijze: 'opzet', suggesties,
      uitleg: 'Opgebouwd uit de tekst van uw site en uw merkdossier, zonder model. De trefwoorden komen uitsluitend uit die eigen inhoud; zoekvraag is niet gemeten. Vul aan op de balie voordat u goedkeurt.' };
  }

  return { lees, seoVoorstel };
};

/* Leest "Beschrijving: ..." en "Trefwoorden: a, b" uit een goedgekeurd concept.
   Andere regels komen niet op de site; `anders` noemt ze, zodat de balie dat zegt
   voordat er wordt goedgekeurd (./uitgangregels.js). */
module.exports.ontleedVindbaar = (concept) => {
  const uit = { beschrijving: '', trefwoorden: [], anders: [] };
  for (const r of String(concept || '').split('\n').map((x) => x.trim()).filter(Boolean)) {
    const b = /^beschrijving:\s*(.*)$/i.exec(r);
    const t = /^trefwoorden:\s*(.*)$/i.exec(r);
    if (b) uit.beschrijving = b[1].trim();
    else if (t) uit.trefwoorden = t[1].split(',').map((x) => x.trim()).filter(Boolean);
    else uit.anders.push(r);
  }
  return uit;
};
module.exports.beginTekst = beginTekst;
module.exports.vaakste = vaakste;
