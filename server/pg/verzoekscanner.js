/* DE TELLERS VAN DE VIRUSSCANNER (`av`, ../kern/antivirus/melden.js).

   Elke foto die binnenkomt telt mee op het techniekscherm. Twee mensen die tegelijk iets met een foto bewaren,
   raken dus hetzelfde getal, en de gewone samenvoeging noemde dat een botsing: de tweede kreeg "laad opnieuw"
   voor een bordje dat hij nooit ziet. Hier telt van elk verzoek mee wat het erbij telde, ook als dat evenveel is.

   DE LAATSTE TREFFERS staan nieuwste-eerst en houden er een vast aantal. Wat dit verzoek erbij zette komt voor
   wat er nu staat; bestaande regels verandert niemand. DE REST (de versie van de definities) blijft streng. */
'use strict';

const { voegVeilig } = require('./verzoekmerge');
const { LAATSTE } = require('../kern/antivirus/melden');

const TELLERS = new Set(['totaal', 'schoon', 'verdacht', 'besmet']);
const getal = v => Number(v) || 0;
const rijen = v => (Array.isArray(v) ? v : []);

function treffers(basis, ons, hun) {
  const stond = rijen(basis).map(r => JSON.stringify(r));
  const erbij = rijen(ons).filter(r => { const i = stond.indexOf(JSON.stringify(r)); if (i >= 0) stond.splice(i, 1); return i < 0; });
  return [...erbij, ...rijen(hun)].slice(0, LAATSTE);
}

function voegScannerSamen(basis, ons, hun) {
  const b = basis || {}, o = ons || {}, h = hun || {}, uit = {};
  for (const k of new Set([...Object.keys(h), ...Object.keys(o)])) {
    const v = TELLERS.has(k) ? getal(h[k]) + getal(o[k]) - getal(b[k])
      : k === 'laatste' ? treffers(b[k], o[k], h[k]) : voegVeilig(b[k], o[k], h[k], 'av.' + k);
    if (v !== undefined) uit[k] = v;
  }
  return uit;
}

module.exports = { voegScannerSamen };
