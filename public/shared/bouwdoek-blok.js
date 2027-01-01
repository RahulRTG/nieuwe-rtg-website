/* DE BLOKKEN VAN HET BOUWDOEK -- wat een blok is, hoe het begint en hoe het eruitziet.

   De website-maker (sitemaker), de website-studio van het kantoor en de homepage van de
   redactie bouwen met dezelfde blokken. Dit stond in elk scherm apart, en de kopieën
   liepen uiteen: alleen de website-maker gaf zijn blokknoppen een naam voor een
   schermlezer. Een nieuw bloktype komt hier, tenzij het bij een scherm hoort; dat
   scherm geeft het dan mee aan RTGBouwdoek.maak({ types, woorden, blok }). */
(function () {
  'use strict';
  const BEELDEN = ['bamboe', 'hero', 'huis-omslag', 'jet', 'kaiseki', 'kyoto-suite', 'onsen', 'palacio', 'riad'].map(n => '/campagne/' + n + '.jpg');
  const ACCENTEN = ['#7F1634', '#9E1C40', '#C23A5E', '#857007', '#A98F1C', '#0C0C0B', '#2E5D48'];
  const APPARATEN = [{ k: 'telefoon', n: 'telefoon', w: 390 }, { k: 'tablet', n: 'tablet', w: 768 }, { k: 'desktop', n: 'desktop', w: 1080 }];
  const THEMA_KLEUR = { donker: { bg: '#0C0C0B', txt: '#F4F1EC', card: '#151312' }, licht: { bg: '#F5F1EA', txt: '#20160F', card: '#FBF8F2' } };
  const TYPES = [
    { t: 'hero', n: 'Hero', k: 'grote kop + knop' }, { t: 'kop', n: 'Kop', k: 'sectiekop' }, { t: 'tekst', n: 'Tekst', k: 'alinea' },
    { t: 'knop', n: 'Knop', k: 'oproep' }, { t: 'beeld', n: 'Beeld', k: 'één afbeelding' }, { t: 'kolommen', n: 'Twee kolommen', k: 'naast elkaar' },
    { t: 'galerij', n: 'Galerij', k: 'meerdere beelden' }, { t: 'citaat', n: 'Citaat', k: 'uitspraak' }, { t: 'ruimte', n: 'Ruimte', k: 'witruimte' },
    { t: 'voettekst', n: 'Voettekst', k: 'onderaan' }
  ];
  const BEGIN = {
    hero: { kop: '', sub: '', knop: '' }, kop: { tekst: 'Een sectiekop' }, tekst: { tekst: '' }, knop: { tekst: 'Klik hier', href: '' },
    beeld: { src: BEELDEN[1], bijschrift: '' }, kolommen: { lk: '', lt: '', rk: '', rt: '' }, galerij: { beelden: [BEELDEN[0], BEELDEN[3], BEELDEN[6]] },
    citaat: { tekst: '', bron: 'Naam' }, ruimte: { hoogte: 48 }, voettekst: { tekst: '' }
  };
  /* `woorden` zijn de beginteksten van het scherm zelf; elk blok krijgt een eigen kopie. */
  function nieuw(t, woorden) {
    const begin = BEGIN[t] || (woorden && woorden[t]);
    if (!begin) return { id: RTGId('b'), type: 'tekst', tekst: '' };
    return Object.assign({ id: RTGId('b'), type: t }, JSON.parse(JSON.stringify(Object.assign({}, BEGIN[t], woorden && woorden[t]))));
  }

  const el = (naam, klasse, ...kinderen) => { const e = document.createElement(naam); if (klasse) e.className = klasse; kinderen.forEach(k => e.appendChild(k)); return e; };
  /* `T` is het blok zoals dit toestel het toont; `h` geeft de bewerkbare velden en de beeldkiezer. */
  const VORM = {
    hero: (s, b, T, h) => { s.classList.add('b-hero'); s.append(el('h1', '', h.veld(T.kop, 'kop')), el('div', 'sub', h.veld(T.sub, 'sub', true)), el('span', 'b-knop', h.veld(T.knop, 'knop'))); },
    kop: (s, b, T, h) => { s.classList.add('b-kop'); s.append(el('h2', '', h.veld(T.tekst, 'tekst'))); },
    tekst: (s, b, T, h) => { s.classList.add('b-tekst'); s.append(h.veld(T.tekst, 'tekst', true)); },
    knop: (s, b, T, h) => { s.classList.add('b-knoprij'); s.append(el('span', 'b-knop', h.veld(T.tekst, 'tekst'))); },
    beeld: (s, b, T, h) => { s.classList.add('b-beeld'); s.append(h.beeld(b.src, T.bijschrift || 'Beeld', src => Object.assign(b, { src })), el('div', 'bij', h.veld(T.bijschrift, 'bijschrift'))); },
    kolommen: (s, b, T, h) => { s.classList.add('b-kol'); [['lk', 'lt'], ['rk', 'rt']].forEach(([kop, tekst]) => s.append(el('div', '', el('h3', '', h.veld(T[kop], kop)), el('div', 'kt', h.veld(T[tekst], tekst, true))))); },
    galerij: (s, b, T, h) => { s.classList.add('b-gal'); (b.beelden || []).forEach((src, i) => s.append(h.beeld(src, '', nu => { b.beelden[i] = nu; }))); },
    citaat: (s, b, T, h) => { s.classList.add('b-citaat'); s.append(el('div', 'q', h.veld(T.tekst, 'tekst', true)), el('div', 'bron', h.veld(T.bron, 'bron'))); },
    ruimte: (s, b) => { s.style.height = (b.hoogte || 40) + 'px'; },
    voettekst: (s, b, T, h) => { s.classList.add('b-voet'); s.append(h.veld(T.tekst, 'tekst')); }
  };
  /* De CSS-variabelen van het doek. Ook de export van de studio en de RTG-browser lezen ze. */
  function kleuren(d) {
    const k = d.kleuren || {}, uit = { '--ds-webblok-accent': d.accent || '#7F1634', '--ds-webblok-grond': k.bg, '--ds-webblok-kaart': k.card, '--ds-webblok-inkt': k.txt };
    for (const [naam, deel] of [['--ds-webblok-inkt-zacht', 66], ['--ds-webblok-lijn', 16]]) uit[naam] = k.txt && 'color-mix(in srgb,' + k.txt + ' ' + deel + '%,transparent)';
    return uit;
  }
  function kleur(doek, d) {
    doek.dataset.thema = d.thema || 'donker';
    for (const [naam, waarde] of Object.entries(kleuren(d))) if (waarde) doek.style.setProperty(naam, waarde); else doek.style.removeProperty(naam);
  }
  window.RTGBouwblok = { BEELDEN, ACCENTEN, APPARATEN, THEMA_KLEUR, TYPES, VORM, nieuw, el, kleur, kleuren };
})();
