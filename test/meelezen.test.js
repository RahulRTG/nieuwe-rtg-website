/* MEELEZEN: de tekstbaan in een live gesprek (TAKEN.md 4.31).

   TOEGANKELIJK.md zegt het zo hard als het is: acht live vormen hebben geen weg
   naar tekst, en zolang die er niet is kan een dove deelnemer NIET MEEDOEN aan
   een gesprek in dit huis. public/shared/meelezen.js is die weg -- geen
   ondertiteling, want er wordt niets van spraak naar tekst omgezet, maar een
   baan waarin deelnemers meeschrijven en die bij iedereen live meeloopt.

   WAT HIER HET ZWAARST WEEGT, en dat zijn twee dingen:

     1. WAT BINNENKOMT IS TEKST VAN EEN ANDER. Het gaat langs de seinweg van het
        gesprek, en die draagt ook SDP-blokken -- er wordt niets aan gesaneerd.
        Zou deze module het als HTML op het scherm zetten, dan is een
        gespreksuitnodiging een manier om script bij iemand anders te draaien.
     2. HET MAG ZICH NIET VOORDOEN ALS ONDERTITELING. Een regel die een machine
        heeft geraden is iets anders dan een regel die iemand heeft getypt, en
        dat verschil hoort op het scherm te staan.

   Zonder browser, met een DOM-stomp die precies genoeg kan. Dit huis heeft geen
   dependencies, dus geen jsdom; de stomp staat hieronder en doet niets slims.

   Draai los: node --test test/meelezen.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

/* ---------- de DOM-stomp ---------- */
function maakDom() {
  function El(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attrs = {};
    this.style = { cssText: '' };
    this.luisteraars = {};
    this._tekst = '';
    this.hidden = false;
  }
  El.prototype.appendChild = function (k) { this.children.push(k); k.ouder = this; return k; };
  El.prototype.removeChild = function (k) { this.children = this.children.filter(x => x !== k); return k; };
  El.prototype.setAttribute = function (n, v) { this.attrs[n] = String(v); };
  El.prototype.getAttribute = function (n) { return this.attrs[n] === undefined ? null : this.attrs[n]; };
  El.prototype.addEventListener = function (n, f) { (this.luisteraars[n] = this.luisteraars[n] || []).push(f); };
  El.prototype.vuur = function (n, ev) { for (const f of (this.luisteraars[n] || [])) f(ev || { preventDefault() {} }); };
  El.prototype.focus = function () { this.gefocust = true; };
  Object.defineProperty(El.prototype, 'firstChild', { get() { return this.children[0] || null; } });
  Object.defineProperty(El.prototype, 'textContent', {
    get() { return this.children.length ? this.children.map(k => k.textContent).join('') : this._tekst; },
    set(v) { this.children = []; this._tekst = String(v); }
  });
  /* innerHTML BESTAAT hier niet. Zou de module hem toch gebruiken, dan valt deze
     toets om met een duidelijke fout in plaats van stil te slagen -- dat is het
     hele punt van deze stomp. */
  Object.defineProperty(El.prototype, 'innerHTML', {
    get() { throw new Error('innerHTML gelezen'); },
    set() { throw new Error('meelezen.js zet innerHTML -- tekst van een ander hoort NOOIT als HTML op het scherm'); }
  });

  function Tekst(t) { this._tekst = String(t); }
  Object.defineProperty(Tekst.prototype, 'textContent', { get() { return this._tekst; } });

  const d = {
    createElement: (t) => new El(t),
    createTextNode: (t) => new Tekst(t)
  };
  return { d, El };
}

/* Zoeken op klasse in plaats van op positie: een toets die `children[3]` telt,
   zakt zodra iemand er een element boven zet -- en dan meet hij de volgorde en
   niet het gedrag. */
function vind(el, klasse) {
  if (el.className === klasse) return el;
  for (const k of (el.children || [])) { const t = vind(k, klasse); if (t) return t; }
  return null;
}

function laad() {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'public', 'shared', 'meelezen.js'), 'utf8');
  const { d } = maakDom();
  const w = {};
  new Function('window', 'document', bron)(w, d);
  return { w, d };
}

/* ---------- de toetsen ---------- */

test('DE VEILIGHEID: een regel van een ander gaat als TEKST het scherm op', () => {
  /* De seinweg draagt ook SDP en saneert niets. Zou dit als HTML landen, dan is
     een gespreksuitnodiging een manier om script bij iemand anders te draaien.
     De DOM-stomp gooit bij innerHTML, dus dit zakt hard in plaats van zacht. */
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  const boos = '<img src=x onerror="alert(1)">';
  m.voed(boos, { wie: 'De ander' });
  assert.deepEqual(m.regels(), ['De ander: ' + boos], 'de tekens staan er, als tekst');
});

test('DE VEILIGHEID: ook de NAAM van de ander is tekst', () => {
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  m.voed('hallo', { wie: '<script>x</script>' });
  assert.match(m.regels()[0], /^<script>x<\/script>: hallo$/);
});

test('een machineregel zegt dat hij van een machine komt', () => {
  /* Er zit vandaag geen spraakherkenning in dit huis, en de naad die er wel is
     mag zich niet voordoen als een mens. Wie meeleest hoort te weten of een
     regel is geschreven of geraden. */
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  m.voed('dit is geraden', { bron: 'machine' });
  assert.match(m.regels()[0], /\(automatisch\)$/);
  m.voed('dit is getypt', { bron: 'mens' });
  assert.doesNotMatch(m.regels()[1], /automatisch/);
});

test('typen stuurt de regel EN zet hem meteen zelf neer', () => {
  /* Wie meeleest moet zien dat zijn regel is verzonden, ook als de ander
     wegvalt. Wachten op een echo van de andere kant zou betekenen dat je bij
     een haperende verbinding je eigen woorden niet ziet. */
  const { w } = laad();
  const verzonden = [];
  const m = w.RTGMeelezen.maak({ ik: 'Jij', stuur: (r) => verzonden.push(r) });
  const rij = vind(m.el, 'meelees-rij');
  const veld = vind(m.el, 'meelees-veld');
  veld.value = '  ik  hoor   je  niet  ';
  rij.vuur('submit');
  assert.deepEqual(verzonden, ['ik hoor je niet'], 'witruimte samengetrokken, verstuurd');
  assert.deepEqual(m.regels(), ['Jij: ik hoor je niet']);
  assert.equal(veld.value, '', 'en het veld is leeg voor de volgende regel');
});

test('een lege regel gaat nergens heen', () => {
  const { w } = laad();
  const verzonden = [];
  const m = w.RTGMeelezen.maak({ stuur: (r) => verzonden.push(r) });
  const rij = vind(m.el, 'meelees-rij');
  vind(m.el, 'meelees-veld').value = '   ';
  rij.vuur('submit');
  assert.deepEqual(verzonden, []);
  assert.deepEqual(m.regels(), []);
});

test('een binnenkomende regel VOUWT DE BAAN OPEN', () => {
  /* Een regel die niemand ziet omdat het paneel dicht staat, is geen weg naar
     tekst. Dit is de regel waar de hele voorziening op staat of valt. */
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  assert.equal(m.isOpen, false, 'dicht bij het begin: het gesprek zelf staat voorop');
  m.voed('ben je er nog?', { wie: 'De ander' });
  assert.equal(m.isOpen, true);
});

test('een baan die VANZELF openvouwt, pakt de cursor niet af', () => {
  /* Een medewerker schrijft een antwoord in de zaak en het lid typt een regel.
     Verhuist de cursor dan mee, dan gaan zijn volgende woorden naar het lid. */
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  const veld = vind(m.el, 'meelees-veld');
  m.voed('ben je er nog?', { wie: 'De ander' });
  assert.equal(m.isOpen, true);
  assert.ok(!veld.gefocust, 'een regel van de ander trok de cursor naar de baan');
  m.sluit();
  vind(m.el, 'meelees-knop').vuur('click');
  assert.ok(veld.gefocust, 'wie de baan zelf opent, kan niet meteen typen');
});

test('de baan is een LOG met aria-live, zodat een schermlezer meekomt', () => {
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  const baan = vind(m.el, 'meelees-baan');
  assert.equal(baan.getAttribute('role'), 'log');
  assert.equal(baan.getAttribute('aria-live'), 'polite', 'meelezen is geen alarm');
  assert.ok(baan.getAttribute('aria-label'), 'en hij zegt wat hij is');
  const knop = vind(m.el, 'meelees-knop');
  assert.equal(knop.getAttribute('aria-expanded'), 'false');
  m.open();
  assert.equal(knop.getAttribute('aria-expanded'), 'true', 'de knop zegt of hij openstaat');
});

test('de baan loopt niet vol: oude regels schuiven eruit', () => {
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  for (let i = 0; i < w.RTGMeelezen.BEWAAR + 20; i++) m.voed('regel ' + i, {});
  assert.equal(m.regels().length, w.RTGMeelezen.BEWAAR);
  assert.equal(m.regels()[m.regels().length - 1], 'regel ' + (w.RTGMeelezen.BEWAAR + 19), 'de nieuwste staat onderaan');
});

test('een regel wordt afgekapt, en dat gebeurt HIER en niet op de server', () => {
  /* De server mag deze payload niet begrenzen: dezelfde weg draagt SDP-blokken
     en die zijn groot. Dus kapt de baan af wat hij toont. */
  const { w } = laad();
  const m = w.RTGMeelezen.maak({});
  m.voed('x'.repeat(5000), {});
  assert.equal(m.regels()[0].length, w.RTGMeelezen.MAX);
});

test('DE BEDRADING: elke gespreksvorm die de baan draagt, stuurt en ontvangt hem', () => {
  /* Een module die nergens hangt is geen voorziening. Deze toets kijkt in de
     echte bestanden of de twee kanten er allebei zijn: een `tekst`-sein eruit,
     en een tak die hem binnenlaat. Zonder deze toets kan iemand de ontvangkant
     weghalen en blijft het scherm er compleet uitzien. */
  const WORTEL = path.join(__dirname, '..');
  const DRAGERS = [
    ['public/shared/schoolbel.js', /kind === 'tekst'/, /mee\.voed\(/],
    ['public/apps/foundation/gezin-rt.js', /kind === 'tekst'/, /mee\.voed\(/],
    ['public/apps/meet/kamer.js', /kind === 'tekst'/, /mee\.voed\(/],
    ['public/shared/teamcall.js', /kind === 'tekst'/, /mee\.voed\(/],
    ['public/apps/app-main.js', /kind === 'tekst'/, /\.voed\(/],
    ['public/apps/foundation/vrienden.html', /kind==='tekst'/, /\.voed\(/]
  ];
  for (const [rel, ontvang, zet] of DRAGERS) {
    const s = fs.readFileSync(path.join(WORTEL, rel), 'utf8');
    assert.match(s, /RTGMeelezen/, rel + ' laadt de baan');
    assert.match(s, /'tekst'/, rel + ' kent een tekstsein');
    assert.match(s, ontvang, rel + ' laat een binnenkomende regel binnen');
    assert.match(s, zet, rel + ' zet hem in de baan');
  }
});

test('ELKE PAGINA DIE DE BAAN GEBRUIKT, LAADT DE MODULE OOK ECHT', () => {
  /* Een module die in de code wordt aangeroepen maar nergens wordt ingeladen,
     is een stille `if (window.RTGMeelezen)` die altijd false is -- en dan ziet
     het scherm er compleet uit terwijl er niets is. Dit is precies de vorm die
     LAT.md regel 9 bedoelt.

     DEZE TOETS STOND HIER AL, MET EEN LIJST VAN ZES SCHERMEN DIE MET DE HAND WAS
     GETYPT -- en hij miste er twee. `personeel.html` en `leverancier.html` laden
     `shared/teamcall.js`, dat netjes `w.RTGMeelezen` aanroept, maar zij laadden
     `shared/meelezen.js` nergens. De tekstbaan van de teamcall verscheen daar dus
     stil niet, terwijl het toegankelijkheidsregister hem claimde en deze toets
     groen stond. Een handgetypte lijst mist precies wat er nieuw bij komt.

     Daarom wordt de lijst nu AFGELEID: elk bestand in public/ dat de baan
     aanroept, wordt teruggezocht naar de pagina's die het laden -- rechtstreeks
     of via zijn bundel -- en die moeten allebei de modules dragen. */
  const WORTEL = path.join(__dirname, '..');

  const alles = (map, uit = []) => {
    for (const n of fs.readdirSync(map, { withFileTypes: true })) {
      const q = path.join(map, n.name);
      if (n.isDirectory()) { if (n.name !== 'dist') alles(q, uit); }
      else if (/\.(js|html)$/.test(n.name)) uit.push(q);
    }
    return uit;
  };
  const bestanden = alles(path.join(WORTEL, 'public'));
  const lees = (f) => fs.readFileSync(f, 'utf8');
  const rel = (f) => path.relative(WORTEL, f).replace(/\\/g, '/');

  /* Wie roept de baan aan? Alleen een echte aanroep telt; een module die het
     woord in een commentaar noemt, gebruikt hem niet. */
  const aanroepers = bestanden.filter(f => f.endsWith('.js') && /RTGMeelezen\.maak/.test(lees(f)))
    .map(rel).filter(r => r !== 'public/shared/meelezen.js');
  assert.ok(aanroepers.length >= 6, 'de baan wordt bijna nergens aangeroepen: ' + aanroepers.join(', '));

  /* Een bundeldeel wordt niet los geladen; zijn BUNDEL wel. public/x/y-01.js
     hoort bij public/x.js -- zo knipt scripts/bundel.js. */
  const zoekNamen = (r) => {
    const m = /^(.*)\/([^/]+)-\d+[a-z]?\.js$/.exec(r);
    return m ? [r, m[1] + '.js', m[1].replace(/\/[^/]+$/, '') + '/' + path.basename(m[1]) + '.js'] : [r];
  };

  const paginas = bestanden.filter(f => f.endsWith('.html'));
  const zonder = [];
  for (const r of aanroepers) {
    const namen = zoekNamen(r).map(x => x.replace(/^public/, ''));
    for (const pg of paginas) {
      const t = lees(pg);
      if (!namen.some(n => t.includes('src="' + n + '"'))) continue;
      if (!/shared\/meelezen\.js/.test(t)) zonder.push(rel(pg) + ' laadt ' + r + ' maar niet meelezen.js');
      /* En de ondertiteling erbij: zonder shared/meeluister.js verschijnt de knop
         nergens, en dan draagt dit gesprek alleen meetypen -- terwijl de keuring
         hem als ondertiteld telt. */
      if (!/shared\/meeluister\.js/.test(t)) zonder.push(rel(pg) + ' laadt ' + r + ' maar niet meeluister.js');
    }
  }
  assert.deepEqual(zonder, [], zonder.join('\n  '));
});
