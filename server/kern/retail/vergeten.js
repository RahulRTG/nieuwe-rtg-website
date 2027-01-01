/* VERGETEN BIJ EEN MODEZAAK (AVG art. 17): HET DOSSIER VAN EEN KLANT.

   De winkel houdt per klant bij wat zijn maten en voorkeuren zijn, wat hij mooi vindt, wat
   hij kocht en wat het personeel over hem opschreef (./klant.js). Dat dossier gaat in zijn
   geheel weg. De verkopen zelf staan op de kassabonnen en blijven.

   WAT DE WINKEL NOG VOOR HEM DEED, VERVALT. Een stuk dat apart ligt is bij het wegleggen
   van de voorraad afgeboekt; nu niemand het nog komt halen, gaat het terug de vrije verkoop
   in. Een paskamerverzoek verdwijnt van de vloer. Wat al was opgehaald of gebracht blijft
   als regel staan, zonder de persoon. Een stylingvoorstel is een bericht aan hem en gaat weg.

   Op sleutel, en op codenaam alleen waar een regel geen sleutel draagt. Geen save():
   kern/vergeten.js legt een wissing in een keer vast. */
'use strict';
const doorgang = require('../vergeten/doorgang');

function terugInDeVerkoop(winkels, r) {
  const s = winkels.find((x) => x.code === r.supplierCode);
  const v = ((s && s.artikelen) || []).flatMap((a) => (a && a.varianten) || []).find((x) => x && x.vsku === r.vsku);
  if (v) v.voorraad = (v.voorraad || 0) + 1;
}

function vergeet(db, key, codenaam) {
  const tak = doorgang(db);
  const van = (r) => !!r && (r.key ? !!key && r.key === key : !!codenaam && r.codenaam === codenaam);
  const winkels = (tak('suppliers') || []).filter(Boolean);
  // betaald en nog niet geleverd: dat pakket gaat gewoon door
  const onderweg = r => !!r.bezorgRef && (tak('modeBezorg') || []).some(b => b && b.ref === r.bezorgRef && ['aangevraagd', 'klaargezet', 'onderweg'].includes(b.status));
  const uit = { dossiers: 0, apart: 0, paskamer: 0, styling: 0 };
  for (const s of key ? winkels : []) {
    if (!s.klanten || !Object.hasOwn(s.klanten, key)) continue;
    delete s.klanten[key];
    uit.dossiers++;
  }
  for (const r of (tak('retailApart') || []).filter(van)) {
    if (r.status === 'apart' && !onderweg(r)) { r.status = 'vervallen'; terugInDeVerkoop(winkels, r); }
    Object.assign(r, { key: null, codenaam: null });
    uit.apart++;
  }
  for (const r of (tak('paskamerVerzoeken') || []).filter(van)) {
    Object.assign(r, { key: null, codenaam: null, status: r.status === 'gevraagd' ? 'vervallen' : r.status });
    uit.paskamer++;
  }
  const voorstellen = tak('stylingVoorstellen') || [];
  for (let i = voorstellen.length - 1; i >= 0; i--) if (van(voorstellen[i])) { voorstellen.splice(i, 1); uit.styling++; }
  return uit;
}

module.exports = { vergeet };
