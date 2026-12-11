/* Pasprijzen lezen en instellen via dezelfde wettelijke productladder.
   Vaste en contractuele treden behouden hun bestaande prijsgrenzen. */
'use strict';
const ladder = require('../pasladder');
module.exports = ({ d, save, PAS_MAX_CENTEN }) => {
  /* ---- pasprijzen: de ladder, met per trede een bodem ----
     De lijst zelf staat in kern/pasladder.js; hier wordt hij alleen gevuld met
     wat de boardroom heeft gezet. Zo kan er geen tweede lijst treden ontstaan,
     en kan een bodem niet op de ene plek 150 en op de andere 15000 zijn.

     Een CONTRACTUELE trede (Business, Lifestyle) krijgt geen `maandCenten` maar
     een `vanafCenten`. Dat onderscheid is het hele punt: `maandCenten` is een
     bedrag dat afgerekend wordt, `vanafCenten` is een ondergrens die getoond
     wordt. Wie ze door elkaar haalt, zet een niet-afgesproken bedrag op een
     factuur -- zie de kop van kern/pasprijs.js. */
  function pasprijzen() {
    const g = d();
    const passen = {};
    for (const t of ladder.treden()) {
      const gezet = g.pasprijzen[t.id];
      const rij = { naam: t.naam, voor: t.voor, beschikbaar: t.beschikbaar, exBtw: true };
      if (t.vast) { rij.maandCenten = t.bodemCenten; rij.vast = true; }
      else if (t.contractueel) {
        rij.contractueel = true;
        rij.opMaat = true;                       // de oude naam; schermen kennen hem zo
        rij.vanafCenten = t.bodemCenten;
        rij.rtfDeel = 0.30;
        rij.rtfVanafCenten = Math.round(t.bodemCenten * 0.30);
      } else {
        const centen = Number.isFinite(gezet) ? gezet : t.standaardCenten;
        rij.maandCenten = centen;
        rij.bodemCenten = t.bodemCenten;
        rij.rtfCenten = Math.round(centen * 0.30);
      }
      passen[t.id] = rij;
    }
    return { status: 200, passen };
  }
  function pasprijsZet(data) {
    const pas = String(data.pas || '');
    const centen = Math.round(Number(data.euro) * 100);
    /* De keuring staat in de ladder, niet hier: de boardroom, de API en een
       latere zelfbedieningspagina horen dezelfde zin te geven. Alles wat een
       bedrag afwijst -- vast, contractueel, onbekend, onder de bodem -- komt
       daar vandaan. */
    const bezwaar = ladder.keurCenten(pas, centen);
    if (bezwaar) return { status: 400, error: bezwaar };
    if (centen > PAS_MAX_CENTEN)
      return { status: 400, error: 'Geef een bedrag van hoogstens 100.000 euro per maand.' };
    d().pasprijzen[pas] = centen;
    save();
    return { status: 200, ok: true, pas, maandCenten: centen };
  }

  return { pasprijzen, pasprijsZet };
};
