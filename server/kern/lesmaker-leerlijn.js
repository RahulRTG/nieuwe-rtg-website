/* Een klassikale les zonder AI, uit de eigen leerlijn van RTG (./leerstof.js).

   Hier stond een vaste les die bij elk onderwerp dezelfde zes vragen gaf ("Wat
   is een goede eerste stap als je iets over tafels wilt leren?"). Dat was geen
   les over het onderwerp. Nu zoeken we een echt leerdoel dat erbij past, met
   zijn eigen uitleg en opgaven. Is dat er niet, dan zeggen we dat. */
'use strict';
const { DOELEN } = require('./leerstof');
const { opgave } = require('./leerstof-gen');
const { GROEPEN } = require('./schoolbieb');

const AANTAL = 6;
const niveauVan = (d) => (GROEPEN.find(g => g.past(d)) || {}).id;
const kaal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const woordenVan = (t) => kaal(t).split(/[^a-z0-9]+/).filter(Boolean);
const LEEG = new Set(['de', 'het', 'een', 'van', 'en', 'in', 'op', 'met', 'voor', 'over', 'tot', 'te', 'les', 'leren']);

/* Heeft een opgave zelf geen keuzes, dan maken we ze: bij een heel getal de
   getallen er vlak omheen, en anders de goede antwoorden van andere opgaven uit
   hetzelfde leerdoel. Die zijn echt, en bij deze vraag fout. */
const waarde = (a) => { const m = /^(-?\d+)\/(\d+)$/.exec(a); return m ? m[1] / m[2] : /^-?[\d.,]+%?$/.test(a) ? parseFloat(a.replace(',', '.')) / (a.endsWith('%') ? 100 : 1) : kaal(a); };
function keuzesBij(o, poel, hussel) {
  const a = String(o.a);
  if (Array.isArray(o.opties) && o.opties.length > 1 && o.opties.length <= 4) return [...new Set(o.opties.map(String))];
  if (/^\d{1,6}$/.test(a)) {
    const n = Number(a), stap = n >= 100 ? 10 : 1;
    return hussel([n, ...[n + stap, n - stap, n + 2 * stap, n + 3 * stap].filter(x => x >= 0).slice(0, 3)]).map(String);
  }
  const om = [], gezien = new Set([waarde(a)]);
  for (const x of hussel(poel)) if (om.length < 3 && !gezien.has(waarde(x))) { gezien.add(waarde(x)); om.push(x); }
  return om.length ? hussel([a, ...om]) : null;
}

function vragenBij(d, hussel) {
  const rij = Array.from({ length: AANTAL * 6 }, (_, i) => opgave(d.gen, i));
  const poel = [...new Set(rij.map(o => String(o.a)))], uit = [], gezien = new Set();
  for (const o of rij) {
    if (uit.length === AANTAL) break;
    const opties = gezien.has(o.v + '|' + o.a) ? null : keuzesBij(o, poel, hussel);
    if (!opties) continue;
    gezien.add(o.v + '|' + o.a);
    uit.push({ v: String(o.v), opties, juist: opties.indexOf(String(o.a)) });
  }
  return uit.filter(v => v.juist >= 0);
}

module.exports = function lesUitLeerlijn(onderwerp, niveau, crypto) {
  const hussel = (rij) => {
    const r = rij.slice();
    for (let i = r.length - 1; i > 0; i--) { const j = crypto.randomInt(0, i + 1); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  };
  const zoek = woordenVan(onderwerp).filter(w => !LEEG.has(w));
  const score = (d) => {
    const naam = woordenVan(d.naam), vak = kaal(d.vak);
    // "de tafels van 7" hoort bij "de tafels van 6 tot en met 9"
    const reeks = kaal(d.naam).match(/(\d+) tot en met (\d+)/);
    const raak = (w) => reeks && /^\d+$/.test(w) && +w >= +reeks[1] && +w <= +reeks[2] ? 4 : naam.includes(w) ? 4 : w.length > 3 && naam.some(x => x.length > 3 && (x.startsWith(w) || w.startsWith(x) || x.endsWith(w))) ? 3 : w.length > 3 && vak.includes(w) ? 1 : 0;
    // de meeste woorden moeten raak zijn: "veilig internet" is geen les over veilig oversteken
    const punten = zoek.map(raak), echt = zoek.filter(w => !/^\d+$/.test(w)).length;
    return punten.filter(Boolean).length * 2 > echt ? punten.reduce((n, x) => n + x, 0) : 0;
  };
  const kandidaten = Object.values(DOELEN).filter(d => d.gen && (niveau === 'volw' || niveauVan(d) === niveau));
  const rij = kandidaten.map(d => ({ d, s: score(d) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  for (const { d } of rij) {
    const vragen = vragenBij(d, hussel);
    if (vragen.length < 3) continue;
    return { titel: d.naam, uitleg: [d.les, ...(d.uitleg || []).map(u => u.tekst)].filter(Boolean).join('\n\n').slice(0, 1500), vragen, doel: d.id };
  }
  const tips = [...new Set(kandidaten.map(d => d.vak))].slice(0, 6);
  return { geen: 'Over dit onderwerp heeft RTG nog geen eigen les.' + (tips.length ? ' Zoek op een onderwerp uit ' + tips.join(', ') + '.' : '') };
};
