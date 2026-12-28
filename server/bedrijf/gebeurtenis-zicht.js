/* RTG Werk OS: WIE EEN GEBEURTENIS MAG LEZEN.

   De rij mogen zien is niet genoeg. Een gebeurtenis draagt soms wat de gewone weg
   naar die rij afschermt, en hier gelden dan dezelfde rechten:
     - hoe een budget zover kwam: `geld` (projectZicht in ./project.js);
     - wat er met een klant is afgesproken: `klant`, en geen externen (./praktijk.js);
     - waarom iemands werk is overgenomen: `mens`, en geen externen
       (./overdracht-beeld.js); en de werkinstructie die daarbij is gegeven alleen voor
       wie het kennisartikel erachter mag openen (./overdracht-bron.js);
     - waarom iemand een rol kreeg: `werkruimte`, het recht waarmee u rollen beheert;
     - welk besluit achter een nieuwe werkinstructie zit: `besluit` (./besluitlijst.js).

   DE REDEN IS EEN ZIN, EN DIE GAAT OVER DE HELE HANDELING. Wie budget en status in een
   keer wijzigt, geeft een reden, en die staat op allebei de regels. Zij is dus zo
   gesloten als de meest gesloten regel waar zij op staat: mag u die niet lezen, dan
   staat de zin bij de andere er ook niet. Dat er een reden is, blijft wel staan
   (`redenAfgeschermd`): leeg zou betekenen dat niemand er een gaf.

   WIE HET DEED STAAT ER MET ZIJN NAAM. Een deel van de schrijvers legt het nummer van een
   lid vast. Dat zegt een lezer niets, dus hier wordt het zijn naam; en van een nieuwe
   uitvoerder, die een regel met zijn naam en een met zijn nummer geeft, blijft de eerste.

   Afgesplitst van ./gebeurtenis-lezen.js: daar staat wat er gebeurde, hier wie dat ziet. */
'use strict';

const { eigenVeld } = require('../kern/util');
const { kennisMag } = require('./overdracht-bron');

const heeft = (g, recht) => (g.rechten || []).includes(recht);
const vast = (g, recht) => !(g.l && g.l.extern) && heeft(g, recht);

function regelMag(g, e) {
  if (/^werk\/praktijk/.test(e.bron || '') && !vast(g, 'klant')) return false;
  if (e.bron === 'werk/overdracht' && !vast(g, 'mens')) return false;
  return heeft(g, 'geld') || !/budget/i.test(e.eventType);
}

// Alleen de regel van de overdracht zelf noemt haar nummer; de zin sluit daarna ook de andere.
function instructieMag(g, e) {
  const nr = e.naar && e.naar.overdrachtId; if (!nr) return true;
  const t = eigenVeld(g.w.taken || {}, e.objectId) || {};
  const o = [t.overdracht, ...(t.overdrachtHistorie || [])].find(x => x && (x.overdrachtId || x.id) === nr);
  return !!o && kennisMag(g, eigenVeld(g.w.kennis || {}, o.artikelId));
}

function redenMag(g, e) {
  if (/eigenaar/i.test(e.eventType) && !vast(g, 'mens')) return false;
  if (e.eventType === 'lid.rollen' && !heeft(g, 'werkruimte')) return false;
  if (e.bron === 'werk/overdracht' && !instructieMag(g, e)) return false;
  return e.bron !== 'workos/loop' || heeft(g, 'besluit');
}

/* De regel over het nummer, vlak na die over de naam en van dezelfde handeling (`samen`,
   ./gebeurtenis-veld.js; oudere regels dragen dat niet, daar beslissen naam en reden). Wijzigde
   alleen het nummer (iemand met dezelfde naam), dan is er geen naamregel en blijft hij staan. */
function zonderNummers(regels) {
  const vorige = new Map();
  return regels.filter(e => {
    const v = vorige.get(e.objectId); vorige.set(e.objectId, e);
    return !(v && e.eventType === v.eventType + 'Id' && (e.samen || v.samen
      ? e.samen === v.samen : e.actor === v.actor && e.reden === v.reden));
  });
}

/* `regels` zijn alle gebeurtenissen van de objecten die deze lezer ziet, oud naar nieuw.
   Het log zelf blijft heel: wat hier verandert, is een afschrift. */
function eventsVoor(g, regels) {
  const zin = e => e.objectId + ' ' + e.reden;
  const dicht = new Set(regels.filter(e => e.reden && !(regelMag(g, e) && redenMag(g, e))).map(zin));
  return zonderNummers(regels).filter(e => regelMag(g, e)).map(e => {
    const uit = Object.assign({}, e), lid = eigenVeld(g.w.leden || {}, String(e.actor || '').replace(/^lid:/, ''));
    if (lid) uit.actor = lid.naam;
    delete uit.samen;
    if (e.reden && dicht.has(zin(e))) Object.assign(uit, { reden: null, redenAfgeschermd: true });
    if (!heeft(g, 'geld') && e.naar && e.naar.budgetCenten !== undefined) {
      uit.naar = Object.assign({}, e.naar);             // het budget waarmee een project begon
      delete uit.naar.budgetCenten;
    }
    return uit;
  });
}

/* WAT ER NIET STAAT, WORDT GEZEGD. Zonder deze zin leest een lege lijst als "er is niets
   gebeurd". Een aantal noemen we niet: dat zou zelf al vertellen dat er iets was. `verborgen`:
   de gevraagde soort staat niet in het register van deze lezer. Of zij bestaat, zeggen we niet. */
const ACHTER = { geld: 'budgetten', klant: 'afspraken met klanten', mens: 'waarom werk van iemand anders werd', besluit: 'het besluit achter een werkinstructie' };
function nietGetoond(g, verborgen) {
  const mist = Object.keys(ACHTER).filter(r => !(r === 'klant' || r === 'mens' ? vast(g, r) : heeft(g, r))).map(r => ACHTER[r]);
  if (verborgen) mist.push('onderwerpen die u elders ook niet ziet');
  return mist.length ? ' Wat uw rechten niet tonen, staat er niet bij (' + mist.join('; ')
    + '). Een lege lijst betekent voor u dus niet dat er niets gebeurde.' : '';
}

/* ---------- het dossier (./inzicht.js) ----------
   Een regel uit het WERKJOURNAAL draagt ook een `reden`, en die is per handeling iets anders:
   een versienummer, een titel, een bedrag, of wat er met een klant is besproken. Zij staat in
   het dossier alleen als de handeling hier genoemd is, met het recht waarmee dezelfde lezer haar
   ook op het gewone scherm ziet. WAT HIER NIET STAAT IS DICHT, ook een handeling die er later
   bij komt: dan blijft over dat het gebeurde, wanneer en door wie. */
const REDEN_OPEN = new RegExp('^(' + ['release', 'release-teruggedraaid', 'vlag-gezet', 'apparaat-uitgegeven',
  'project-(gemaakt|gewijzigd)', 'ticket-gesloten', 'storing-(gemeld|geevalueerd)', 'kans-.+',
  'kennis-(geschreven|nagekeken)', 'contract-(getekend|goedgekeurd|opgezegd|beheer)',
  'besluit-(voorgesteld|aangenomen|verworpen|goedgekeurd|geevalueerd)',
  'indienst-stap', 'rollen-gezet', 'rol-beeindigd', 'idp-(rollen-gezet|lid-aangemaakt|lid-hersteld)'].join('|') + ')$');
function journaalRedenMag(g, wat) {
  if (/^praktijk-/.test(wat)) return vast(g, 'klant') && (wat !== 'praktijk-budget' || heeft(g, 'geld'));
  if (wat === 'uitdienst-stap') return heeft(g, 'it');
  if (wat === 'tekengrens') return heeft(g, 'werkruimte');
  return REDEN_OPEN.test(wat);
}

/* Van de feiten van een medewerker vragen er twee meer dan `mens`: hoeveel hij mag tekenen ziet
   wie dat ook instelt, en waarom hij vertrok zien HR van de organisatie zelf en wie het vertrek
   afhandelt (./uitdienst.js). */
const FEIT = { __proto__: null, tekengrensCenten: g => heeft(g, 'werkruimte'),
  uitReden: g => vast(g, 'mens.gevoelig') || heeft(g, 'it') };
function feitenVoor(g, type, feiten) {
  return type !== 'lid' ? feiten : feiten.map(f => (!FEIT[f.veld] || FEIT[f.veld](g) ? f
    : { veld: f.veld, waarde: '- hoort bij een recht dat u niet heeft -', afgeschermd: true }));
}

module.exports = { eventsVoor, nietGetoond, journaalRedenMag, feitenVoor };
