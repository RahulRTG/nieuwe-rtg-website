/* Boardingpass-extractie op vaste barcodeposities. Het ontbrekende jaartal
   blijft een gemarkeerde afleiding; deze lezer bevestigt geen reis. */
'use strict';
const klok = require('../lib/klok');
const { veld } = require('./invoer-veld');
/* ---------- 1. de boardingpass (BCBP, M1) ---------- */

const stuk = (s, van, tot) => s.slice(van, tot).trim();

/* Dagnummer naar datum. Het jaar staat NIET in de barcode; we kiezen de
   eerstvolgende keer dat die dag voorkomt, gerekend vanaf vandaag met een marge
   van een week terug (wie gisteren vloog, importeert vandaag zijn pas). */
function uitDagnummer(dagnr, vandaag) {
  const nu = vandaag ? new Date(vandaag + 'T00:00:00Z') : klok.datum();
  const grens = new Date(nu.getTime() - 7 * 86400000);
  for (const jaar of [nu.getUTCFullYear(), nu.getUTCFullYear() + 1]) {
    const d = new Date(Date.UTC(jaar, 0, 1) + (dagnr - 1) * 86400000);
    if (d.getUTCFullYear() === jaar && d >= grens) return d.toISOString().slice(0, 10);
  }
  return null;
}

function leesBoardingpass(tekst, vandaag) {
  const s = String(tekst || '').replace(/\r?\n/g, ' ');
  const start = s.indexOf('M1');
  if (start < 0) return null;
  const b = s.slice(start);
  if (b.length < 58 || b[0] !== 'M' || !/[1-9]/.test(b[1])) return null;

  const naam = stuk(b, 2, 22), pnr = stuk(b, 23, 30);
  const van = stuk(b, 30, 33), naar = stuk(b, 33, 36);
  const maat = stuk(b, 36, 39), vlnr = stuk(b, 39, 44);
  const dagnr = stuk(b, 44, 47), stoel = stuk(b, 48, 52);

  // elk veld op zijn eigen vorm; wat niet klopt komt niet mee
  if (!/^[A-Z]{3}$/.test(van) || !/^[A-Z]{3}$/.test(naar)) return null;
  if (!/^\d{3}$/.test(dagnr)) return null;

  const velden = {};
  const uit = 'de boardingpass-strook (IATA BCBP), vaste positie';
  /* Dat dit een VLUCHT is, staat niet in een veld maar in het formaat zelf: een
     M1-strook is een instapkaart. Dat hoort dus ook als veld terug te komen en
     niet alleen als losse eigenschap van de lezer -- anders weet de balie het
     wel en het onderdeel niet, en moet een mens invullen wat de strook al zei. */
  velden.soort = veld('vlucht', 0.99, 'bcbp', 'een M1-strook is per definitie een instapkaart voor een vlucht');
  velden.van = veld(van, 0.99, 'bcbp', uit + ' 31-33');
  velden.naar = veld(naar, 0.99, 'bcbp', uit + ' 34-36');
  if (/^[A-Z0-9]{2,3}$/.test(maat) && /^\d{1,4}[A-Z]?$/.test(vlnr))
    velden.vlucht = veld(maat + vlnr.replace(/^0+/, ''), 0.97, 'bcbp', uit + ' 37-44');
  if (/^[A-Z0-9]{5,7}$/.test(pnr)) velden.kenmerk = veld(pnr, 0.95, 'bcbp', uit + ' 24-30');
  if (/^[A-Z\/ .-]{3,}$/.test(naam) && naam.includes('/'))
    velden.reiziger = veld(naam, 0.95, 'bcbp', uit + ' 3-22');
  if (/^\d{1,3}[A-Z]$/.test(stoel)) velden.stoel = veld(stoel, 0.9, 'bcbp', uit + ' 49-52');

  const dag = uitDagnummer(Number(dagnr), vandaag);
  if (dag) velden.van_datum = veld(dag, 0.8, 'bcbp',
    'dagnummer ' + dagnr + ' uit de strook; het JAAR staat niet in een boardingpass en is afgeleid naar de eerstvolgende keer dat deze dag voorkomt',
    { afgeleid: true });

  return { soort: 'vlucht', hoe: 'bcbp', velden, code: b.slice(0, 60).trim() };
}
module.exports = { leesBoardingpass, uitDagnummer };
