/* Het oefenbedrijf: wat leraar en leerling zien, en het narekenen van een week.
   De regels van het spel staan in ./oefenbedrijf.js. */
'use strict';
const { SOORTEN, NIEUWS, RECLAME } = require('./oefenbedrijf-soorten');
const { stand, minimaal, inkoopPrijs } = require('./oefenbedrijf');

/* De som onder elke week, in de volgorde waarin een leerling hem maakt. */
const som = (u) => [['Omzet zonder btw', u.omzet], ['Inkoop van wat je verkocht', -u.gebruikt], ['Weggegooid', -u.weg], ['Loon', -u.loon],
  ['Vaste kosten', -u.vast], ['Reclame', -u.reclame], ['Extra kosten', -u.extra]].filter(([naam, c]) => c !== 0 || naam === 'Omzet zonder btw')
  .map(([naam, centen]) => ({ naam, centen }));

/* Rekent de leerling de winst goed uit? Een euro ernaast mag, voor wie afrondt.
   Bij een fout staat er waar je kunt kijken; het antwoord alleen als erom
   gevraagd wordt. Niemand loopt vast op een som. */
function reken(b, week, { winstCenten, toon }) {
  const w = b.weken[b.weken.length - 1];
  if (!w || w.week !== week) return { error: 'Deze week is niet aan de beurt.', status: 409 };
  if (w.nagerekend) return { goed: true, winst: w.uitslag.winst, al: true };
  if (toon === true) { w.nagerekend = true; return { goed: null, winst: w.uitslag.winst }; }
  if (!Number.isInteger(winstCenten)) return { error: 'Vul in hoeveel winst of verlies je maakte.', status: 400 };
  const u = w.uitslag, r = winstCenten;
  if (Math.abs(r - u.winst) <= 100) { w.nagerekend = true; return { goed: true, winst: u.winst }; }
  const dicht = (c) => Math.abs(r - c) <= 100;
  const tip = dicht(-u.winst) ? 'Het bedrag klopt, maar kijk of het winst of verlies is. Verlies schrijf je met een min ervoor.'
    : dicht(u.winst + u.btw) ? 'Je rekende met de btw erbij. Die is niet van jou: begin bij de omzet zonder btw.'
      : dicht(u.omzet) ? 'Dit is je omzet. Haal de kosten er nog af.'
        : dicht(u.omzet - u.vooraf) ? 'Dit is wat er in je kas veranderde. Voor de winst tel je alleen de inkoop mee van wat je verkocht of weggooide.'
          : 'Dat klopt nog niet. Begin bij de omzet zonder btw en haal er elke regel hieronder een voor een af.';
  return { goed: false, tip };
}

/* Wat er in het spel vaststaat, voor leraar en leerling gelijk. */
function regels(spel) {
  const g = spel.getallen, s = SOORTEN[spel.soort];
  return { soort: spel.soort, naam: s.naam, over: s.over, wat: g.wat, meer: g.meer, weken: spel.weken, open: spel.open, btw: g.btw, bederft: g.bederft,
    prijs: g.prijs, inkoop: g.inkoop, klanten: g.klanten, perUur: g.perUur, loon: g.loon, vast: g.vast, startCenten: g.startCenten,
    reclame: Object.keys(RECLAME).map(id => ({ id, naam: RECLAME[id].naam, centen: RECLAME[id].centen, meer: Math.round(RECLAME[id].klanten * 100 - 100) })) };
}
function weekVooruit(spel, week) {
  const n = NIEUWS[spel.nieuws[week]] || null;
  return { week, nieuws: n && { naam: n.naam, tekst: n.tekst }, inkoopPrijs: inkoopPrijs(spel, week), extra: (n && n.extra) || 0 };
}

/* Zolang de som openstaat, gaat de winst niet mee. De kas ook niet: het verschil
   met vorige week verklapt bij een lunchroom het antwoord. */
function weekBeeld(w) {
  const { winst, bekendVoor, bekendNa, ...u } = w.uitslag;
  return { week: w.week, keuze: w.keuze, waarom: w.waarom, uitslag: u, som: som(w.uitslag), nagerekend: w.nagerekend,
    winst: w.nagerekend ? winst : null, kasNa: w.nagerekend ? w.kasNa : null, bekend: { voor: bekendVoor, na: bekendNa } };
}
function bedrijfBeeld(spel, b) {
  const s = stand(spel, b), dicht = s.fase === 'rekenen';
  return { naam: b.naam, stand: s, kas: dicht ? null : b.kas, btwPot: b.btwPot, lening: b.lening, voorraad: b.voorraad, bekend: b.bekend,
    vooruit: s.fase === 'klaar' || dicht ? null : weekVooruit(spel, s.week), tekort: s.fase === 'geldop' ? minimaal(spel, s.week) - b.kas : null,
    totaal: s.fase === 'klaar' ? { winst: b.weken.reduce((n, w) => n + w.uitslag.winst, 0), start: spel.getallen.startCenten } : null,
    weken: b.weken.map(weekBeeld), terugblik: b.terugblik };
}

module.exports = { regels, bedrijfBeeld, reken };
