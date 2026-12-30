/* De ontwerpreview gebruikt één lokaal reisconcept. Geen API-verkeer,
   opslag of verzending. Tekst van de gebruiker blijft altijd tekst. */
(() => {
  'use strict';
  const scherm = document.getElementById('voorbeeld');
  const status = document.getElementById('atelierStatus');
  const panelen = [...document.querySelectorAll('[data-paneel]')];
  const dialoog = document.getElementById('detailDialoog');
  const inhoud = document.getElementById('dialoogInhoud');
  const formulier = document.getElementById('reisformulier');
  const items = {
    cala: { naam: 'Casa de la Cala', type: 'Villa', ligging: 'Aan de kust', past: 'Privacy en buitenruimte', service: 'Nog af te stemmen', beeld: '/images/travelos/ibiza-villa.jpg' },
    patio: { naam: 'Maison Patio', type: 'Boutiqueverblijf', ligging: 'Dichtbij de stad', past: 'Service en centraal verblijven', service: 'Persoonlijke aandacht', beeld: '/images/travelos/residence-lobby.jpg' },
    atelier: { naam: 'Achter de atelierdeur', type: 'Privébezoek', ligging: 'Locatie nog te bepalen', past: 'Kunst en lokale ontmoetingen', service: 'In overleg', beeld: '/images/travelos/city-arrival.jpg' }
  };
  let gekozen = 'cala';
  const events = {
    transfer: { titel: 'Aankomst & persoonlijke transfer', moment: 'Zaterdag 17 april · Tijd nog afstemmen', tekst: 'De transfer kan worden afgestemd zodra uw aankomsttijd en het verblijf bekend zijn. Voertuig, prijs en beschikbaarheid zijn nog niet bevestigd.', wens: 'Persoonlijke transfer van de luchthaven naar ons verblijf.' },
    lunch: { titel: 'Lunch aan de kust', moment: 'Zaterdag 17 april · Voorkeur 12:30', tekst: 'Een rustige lunch als begin van uw verblijf. Geef uw voorkeuren of dieetwensen mee; er is nog geen restaurant of tafel gereserveerd.', wens: 'Een rustige lunch aan de kust op de aankomstdag.' },
    atelier: { titel: 'Privébezoek aan een atelier', moment: 'Zaterdag 17 april · Voorkeur 16:00', tekst: 'Uw interesse bepaalt welke maker bij de reis past. Maker, locatie, prijs en beschikbaarheid moeten nog worden afgestemd.', wens: 'Een privébezoek aan een atelier, afgestemd op onze interesses.' }
  };
  function toon(focus) {
    const naam = location.hash.slice(1) || 'werkruimte';
    const paneel = panelen.find(p => p.dataset.paneel === naam) || panelen.at(-1);
    panelen.forEach(p => { p.hidden = p !== paneel; });
    scherm.dataset.dsSchermtype = paneel.dataset.type;
    document.querySelectorAll('.ds-atelier__nav a').forEach(a => {
      if (a.hash.slice(1) === paneel.dataset.paneel) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (focus) paneel.querySelector('h1')?.focus({ preventScroll: true });
  }
  document.getElementById('atelierSpring').addEventListener('click', e => {
    e.preventDefault();
    const kop = panelen.find(p => !p.hidden)?.querySelector('h1');
    if (kop) { kop.tabIndex = -1; kop.focus(); }
  });
  window.addEventListener('hashchange', () => toon(true));
  toon(false);
  document.getElementById('weergave').addEventListener('change', e => { scherm.dataset.dsWeergave = e.target.value; });
  document.getElementById('formaat').addEventListener('change', e => { scherm.dataset.formaat = e.target.value; });
  document.querySelectorAll('[data-filter]').forEach(knop => knop.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === knop)));
    document.querySelectorAll('[data-categorie]').forEach(c => { c.hidden = knop.dataset.filter !== 'alles' && c.dataset.categorie !== knop.dataset.filter; });
  }));
  document.querySelectorAll('[data-open-verblijf]').forEach(link => link.addEventListener('click', () => {
    gekozen = link.dataset.openVerblijf;
    const item = items[gekozen];
    document.querySelector('[data-paneel="verblijf"] h1').textContent = item.naam;
    const beeld = document.createElement('img');
    beeld.src = item.beeld;
    beeld.alt = 'Sfeerbeeld van de geselecteerde verblijfsrichting';
    document.querySelector('.ds-reisregie__gallery > img').replaceWith(beeld);
  }));
  const samenvatting = (veld, tekst) => document.querySelectorAll(`[data-summary="${veld}"]`).forEach(el => { el.textContent = tekst; });
  document.getElementById('meenemen').addEventListener('click', () => {
    const wens = document.getElementById('kamerwens').value.trim();
    const veld = formulier.elements.wensen;
    if (wens && !veld.value.includes(wens)) veld.value = `${veld.value.trim()}\n${wens}`.trim();
    samenvatting('verblijf', items[gekozen].naam + ' · Voorkeur, niet geboekt');
    document.querySelectorAll('.ds-reisregie__stay').forEach(kaart => {
      kaart.querySelector('h3').textContent = items[gekozen].naam;
      const kaartbeeld = document.createElement('img');
      kaartbeeld.src = items[gekozen].beeld;
      kaartbeeld.alt = 'Sfeerbeeld van uw verblijfsvoorkeur';
      kaart.querySelector('img').replaceWith(kaartbeeld);
      kaart.querySelector('.ds-reisregie__muted').textContent = '3 nachten · ' + items[gekozen].type + ' · Voorkeur';
    });
    document.getElementById('verblijfMelding').textContent = 'Meegenomen in dit voorbeeld. Niet opgeslagen of geboekt.';
    status.textContent = items[gekozen].naam + ' is meegenomen in uw lokale conceptaanvraag.';
    location.hash = 'aanvraag';
  });
  formulier.addEventListener('input', () => {
    samenvatting('bestemming', formulier.elements.bestemming.value || 'Nog invullen');
    samenvatting('reizigers', (formulier.elements.reizigers.value || 'Nog onbekend') + ' reizigers');
  });
  formulier.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(formulier);
    const melding = document.getElementById('formulierMelding');
    if (String(f.get('vertrek')) <= String(f.get('aankomst'))) {
      melding.textContent = 'Kies een vertrekdatum na uw aankomstdatum.';
      return;
    }
    melding.textContent = `${f.get('bestemming')} · ${f.get('reizigers')} reizigers · ${f.get('aankomst')} tot ${f.get('vertrek')}. Uw wensen: ${f.get('wensen') || 'Nog niet ingevuld'}. Dit is alleen een voorbeeld; niets is verstuurd.`;
    document.getElementById('dossierStatus').textContent = 'Uw lokale concept is gecontroleerd. Er is niets verstuurd; prijs, beschikbaarheid en voorwaarden zijn nog niet ontvangen.';
    openDialoog('Controleer uw aanvraag');
    const p = document.createElement('p');
    p.className = 'ds-reisregie__notice';
    p.textContent = melding.textContent;
    inhoud.append(p);
  });
  function openDialoog(titel) {
    inhoud.replaceChildren();
    document.getElementById('dialoogTitel').textContent = titel;
    dialoog.showModal();
  }
  document.getElementById('sluitDialoog').addEventListener('click', () => dialoog.close());
  document.querySelectorAll('[data-event]').forEach(knop => knop.addEventListener('click', () => {
    const event = events[knop.dataset.event];
    openDialoog(event.titel);
    const blok = document.createElement('div');
    blok.className = 'ds-reisregie__text';
    const tijd = document.createElement('h3'); tijd.textContent = event.moment;
    const uitleg = document.createElement('p'); uitleg.textContent = event.tekst;
    const button = document.createElement('button');
    button.className = 'ds-reisregie__button ds-reisregie__button--primair';
    button.textContent = 'Neem deze wens mee';
    button.addEventListener('click', () => {
      const veld = formulier.elements.wensen;
      if (!veld.value.includes(event.wens)) veld.value = `${veld.value.trim()}\n${event.wens}`.trim();
      dialoog.close(); location.hash = 'aanvraag';
    });
    blok.append(tijd, uitleg, button); inhoud.append(blok);
  }));
  const vergelijken = () => [...document.querySelectorAll('[data-vergelijk]:checked')].map(e => items[e.dataset.vergelijk]);
  document.querySelectorAll('[data-vergelijk]').forEach(v => v.addEventListener('change', () => {
    const n = vergelijken().length;
    document.getElementById('vergelijkAantal').textContent = String(n);
    document.getElementById('vergelijk').disabled = n < 2;
  }));
  document.getElementById('vergelijk').addEventListener('click', () => {
    const selectie = vergelijken();
    if (selectie.length < 2) return;
    openDialoog('Uw selectie naast elkaar');
    const wrap = document.createElement('div'); wrap.className = 'ds-reisregie__tablewrap';
    const table = document.createElement('table'); table.className = 'ds-reisregie__table';
    const thead = document.createElement('thead'), tr = document.createElement('tr');
    ['Kenmerk', ...selectie.map(i => i.naam)].forEach(naam => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = naam; tr.append(th); });
    thead.append(tr); table.append(thead);
    const tbody = document.createElement('tbody');
    [['Type','type'],['Ligging','ligging'],['Past bij','past'],['Service','service'],['Prijs','prijs'],['Beschikbaarheid','beschikbaar']].forEach(([label,key]) => {
      const rij = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = label; rij.append(th);
      selectie.forEach(item => { const td = document.createElement('td'); td.textContent = item[key] || 'Nog niet bevestigd'; rij.append(td); });
      tbody.append(rij);
    });
    table.append(tbody); wrap.append(table); inhoud.append(wrap);
  });
  const tabs = [...document.querySelectorAll('[data-verblijf-tab]')];
  function kiesTab(tab) {
    tabs.forEach(b => { const aan = b === tab; b.setAttribute('aria-selected', String(aan)); b.tabIndex = aan ? 0 : -1; document.getElementById(b.getAttribute('aria-controls')).hidden = !aan; });
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => kiesTab(tab));
    tab.addEventListener('keydown', e => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault();
      const rtl = document.documentElement.dir === 'rtl';
      const delta = (e.key === 'ArrowRight' ? 1 : -1) * (rtl ? -1 : 1);
      const next = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs.at(-1) : tabs[(i + delta + tabs.length) % tabs.length];
      kiesTab(next); next.focus();
    });
  });
})();
