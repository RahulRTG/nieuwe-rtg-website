/* WIE OP EEN LOPENDE HERHAALSLEUTEL MEELIFT, KRIJGT PAS ANTWOORD ALS HET EERSTE VERZOEK VASTLIGT.

   Een tweede verzoek met dezelfde sleutel wacht op het eerste en geeft diens antwoord (./idem.js). Die wachtrij
   sloot toen het WERK van het eerste klaar was. Op PostgreSQL ligt dat werk dan nog niet vast: het eerste verzoek
   kan daarna botsen en vervallen, en dan had het tweede al "gelukt" gezegd over een boeking die niet bestaat.
   Gemeten op een echte server: 14 van 40 keer bij een weggevallen verbinding.

   Een vlucht blijft daarom open tot de UITKOMST van het verzoek er is (../db/verzoekuitkomst.js):
   - ligt het vast, dan krijgt de meelifter het antwoord van de ronde die vastlegde;
   - is het vervallen, dan krijgt hij VERVALLEN en doet hij het werk zelf, als een nieuwe poging;
   - duurt het te lang, dan ook: de opslag beslist dan wie van de twee blijft staan.
   Een nieuwe ronde van hetzelfde verzoek (../db/herkans.js) wacht niet op zichzelf: zij neemt haar eigen vlucht
   over. Buiten zo'n verzoek sluit de vlucht meteen, zoals altijd. */
'use strict';

const uitkomst = require('../db/verzoekuitkomst');
const { binnen } = require('./verzoekwerk');

const VERVALLEN = Symbol('vervallen');
const WACHT_MS = 8000;

function maak() {
  const inVlucht = new Map();

  /* Waar een verzoek met deze sleutel op wacht: `{ afdruk, belofte }`, of niets.
     - De vlucht van een ANDER verzoek: op zijn uitkomst.
     - De eigen vlucht, in dezelfde ronde, terwijl het werk nog loopt: op dat werk.
     - De eigen vlucht waarvan het werk klaar is, of uit een eerdere ronde: nergens op. In dezelfde ronde staat het
       antwoord al in de eigen werkkopie; in een nieuwe ronde doet het verzoek zijn werk opnieuw. Op de eigen
       uitkomst wachten zou wachten op zichzelf zijn. */
  function loopt(sleutel) {
    const v = inVlucht.get(sleutel);
    if (!v) return undefined;
    if (!v.req || v.req !== uitkomst.nu()) return v;
    return v.werk && v.ronde === uitkomst.ronde() ? { afdruk: v.afdruk, belofte: v.werk } : undefined;
  }
  function open(sleutel, afdruk) {
    let v = inVlucht.get(sleutel);
    const req = uitkomst.nu();
    if (!v || !v.req || v.req !== req) {   // een nieuwe vlucht; die van een ander houdt haar eigen wachters
      let klaar;
      v = { afdruk: afdruk || '', req, eind: undefined, hangt: false, belofte: new Promise(k => { klaar = k; }) };
      v.klaar = klaar;
      inVlucht.set(sleutel, v);
    }
    v.ronde = uitkomst.ronde();
    v.werk = new Promise(k => { v.werkKlaar = k; });
    return v;
  }
  function weg(sleutel, v) { if (inVlucht.get(sleutel) === v) inVlucht.delete(sleutel); }
  /* Het werk is klaar met `eind`. `staat` zegt of er iets is om vast te leggen; zo niet, dan is dit het antwoord. */
  function sluit(sleutel, v, eind, staat) {
    v.eind = eind;
    const werkKlaar = v.werkKlaar;
    v.werk = v.werkKlaar = null;
    werkKlaar(eind);
    const u = staat ? uitkomst.wacht(v.req) : null;
    if (!u) {
      if (v.hangt) return void (v.zonder = true);   // een eerdere ronde wacht al op de uitkomst: die geeft dit antwoord door
      weg(sleutel, v); v.klaar(eind); return;
    }
    v.zonder = false;
    if (v.hangt) return;
    v.hangt = true;
    let vast;
    binnen(u.then(x => { vast = x; }), WACHT_MS).then(() => { weg(sleutel, v); v.klaar(vast === true || v.zonder ? v.eind : VERVALLEN); });
  }
  return { loopt, open, sluit, kaart: inVlucht };
}

module.exports = { maak, VERVALLEN, WACHT_MS };
