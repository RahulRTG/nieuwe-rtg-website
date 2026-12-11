/* DE REKENREGELS VAN DE GROEPSBEREKENING -- zuiver, zonder opslag of sessie.

   Afgesplitst uit ./reisgezelschap-opties.js toen dat bestand over de grens
   van keuringsregel 13 ging. Waarom de regels zo zijn (grove stappen, de
   drempel, het toetsbudget) staat in de kop daar; hier staat alleen HOE er
   gerekend wordt, zodat een toets ze los kan nalopen. */
'use strict';

const BAND = 5000;                 // EUR 50 in centen
const MAX_OPTIES = 5;
const MAX_TOETSEN = 6;             // nieuwe of gewijzigde opties per 24 uur, per reis
const DAG_MS = 24 * 60 * 60 * 1000;
const MIN_DEELNEMERS = 3;
const { geldigeDatum } = require('./reisgezelschap-opgave-invoer');

const GRENS = 'Wie over meerdere dagen opties blijft toetsen, kan het laagste plafond van de groep ' +
  'tot op EUR 50 benaderen, maar niet zien van wie het is. Er is geen ruis en geen versleutelde ' +
  'berekening; de server van RTG rekent met de opgaven.';
const NIET_GEZEGD = ['wie een optie niet past', 'hoeveel deelnemers een optie niet past',
  'de plafonds, data of voorkeuren van anderen', 'de reden waarom een optie een ander niet past'];

const bandOmlaag = c => Math.floor(c / BAND) * BAND;
const bandOmhoog = c => Math.ceil(c / BAND) * BAND;

function vensters(data) {
  const uit = [];
  const rijen = data.map(d => ({ van: Date.parse(d.van), tot: Date.parse(d.tot) }))
    .filter(d => Number.isFinite(d.van) && Number.isFinite(d.tot) && d.van <= d.tot)
    .sort((a, b) => a.van - b.van || a.tot - b.tot);
  for (const d of rijen) {
    const laatste = uit[uit.length - 1];
    if (laatste && d.van <= laatste.tot + DAG_MS) laatste.tot = Math.max(laatste.tot, d.tot);
    else uit.push({ ...d });
  }
  return uit;
}

/* Past deze optie bij deze ene opgave? Geeft de redenen in de taal van DEZE
   deelnemer -- ze gaan alleen naar hem. Een opgave zonder plafond of zonder
   data legt op dat punt geen grens op: wie niets opgaf, heeft niets uitgesloten. */
function pastBij(optie, opgave) {
  const redenen = [];
  if (opgave.plafond != null && bandOmhoog(optie.prijsPP) > bandOmlaag(opgave.plafond)) {
    redenen.push('De prijs per persoon ligt boven uw plafond.');
  }
  if (opgave.data && opgave.data.length && !vensters(opgave.data).some(d => d.van <= Date.parse(optie.van) && Date.parse(optie.tot) <= d.tot)) {
    redenen.push('De data vallen buiten de periodes die u opgaf.');
  }
  const botst = (optie.kenmerken || []).filter(k => (opgave.nietGraag || []).includes(k));
  if (botst.length) redenen.push('Deze optie heeft iets wat u liever niet heeft: ' + botst.join(', ') + '.');
  return { past: redenen.length === 0, redenen };
}

/* Doorsnede van de opgegeven periodes. Werk per interval, nooit per dag:
   zes lange periodes mogen geen miljoenen tijdelijke datumstrings maken.
   Overlap en aangrenzende periodes vormen eerst per persoon één venster.
   Lege opgaven blijven, zoals voorheen, zonder datumbeperking. */
function gedeeldVenster(opgaven) {
  const met = opgaven.filter(o => o.data && o.data.length);
  if (!met.length) return null;
  let samen = vensters(met[0].data);
  for (const o of met.slice(1)) {
    const ander = vensters(o.data), doorsnede = [];
    let i = 0, j = 0;
    while (i < samen.length && j < ander.length) {
      const van = Math.max(samen[i].van, ander[j].van);
      const tot = Math.min(samen[i].tot, ander[j].tot);
      if (van <= tot) doorsnede.push({ van, tot });
      if (samen[i].tot < ander[j].tot) i++; else j++;
    }
    samen = doorsnede;
    if (!samen.length) break;
  }
  return samen.map(d => ({ van: new Date(d.van).toISOString().slice(0, 10),
    tot: new Date(d.tot).toISOString().slice(0, 10) }));
}

function keurOptie(o, VOORKEUREN) {
  const i = o || {};
  const titel = String(i.titel || '').replace(/[<>]/g, '').trim().slice(0, 80);
  if (!titel) return { fout: 'Geef de optie een titel.' };
  const prijsPP = Number(i.prijsPP);
  if (!Number.isInteger(prijsPP) || prijsPP <= 0 || prijsPP > 10000000) {
    return { fout: 'Geef de prijs per persoon op als een heel aantal centen, groter dan nul.' };
  }
  const van = String(i.van || ''), tot = String(i.tot || '');
  if (!geldigeDatum(van) || !geldigeDatum(tot) || tot < van) {
    return { fout: 'Geef de optie een begin- en einddatum als JJJJ-MM-DD, met het einde niet voor het begin.' };
  }
  const kenmerken = [];
  for (const k of Array.isArray(i.kenmerken) ? i.kenmerken : []) {
    if (!VOORKEUREN.includes(k)) return { fout: '"' + String(k).slice(0, 40) + '" staat niet in de lijst kenmerken.' };
    if (!kenmerken.includes(k)) kenmerken.push(k);
  }
  return { optie: { titel, prijsPP, van, tot, kenmerken } };
}

module.exports = { BAND, MAX_OPTIES, MAX_TOETSEN, DAG_MS, MIN_DEELNEMERS, GRENS, NIET_GEZEGD, pastBij, gedeeldVenster, keurOptie };
