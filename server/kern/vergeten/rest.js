/* Vergeten, deelbestand "rest": WAT PAS NA HET VASTLEGGEN WEG KAN, EN DAT HET DAN OOK WEGGAAT.

   De paspoortscans, de kluisbestanden, de foto's, de films en de regel in de ledengids staan
   buiten de opslag die een wissing vastlegt. Zij draaien niet mee terug als de wissing botst, dus
   ze gaan pas weg als hij vaststaat. Viel de server precies daartussen uit, of was de
   objectopslag even onbereikbaar, dan bleef een paspoortscan voorgoed staan: het account waar hij
   bij hoorde was weg, en niets keek er nog naar om.

   DAAROM GAAT ER IN DEZELFDE COMMIT EEN OPDRACHT MEE met wat er nog weg moet. Is alles weg, dan
   verdwijnt de opdracht. Lukt er iets niet, dan blijft hij staan en gaat hij opnieuw: bij de
   start van de server en elk uur (de bewaarveger). Twee keer is geen fout, want wat weg is blijft
   weg. Zo werkt het ook na een afgekeurd identiteitsbewijs (../../verificatie-wiswerk.js).

   IN DE OPDRACHT STAAT GEEN NAAM: een accountnummer, bestandsnamen die toeval zijn, en de sleutel
   van zijn regel in de gids. Een uitzondering: post die onder een juridische bewaring ligt draagt
   zijn codenaam, en de opdracht dan ook (../rtmail-vergeten.js). `weg` zegt per soort hoe iets
   verdwijnt (../../opzet/vergeetrest.js), en gooit als het niet lukte.

   WAT NOG NIET WEG MAG, WACHT. Een bestelling houdt haar klant een vaste termijn, bewaarde post tot
   de bewaring eraf is. Zo'n weg geeft WACHT terug. Dat is geen storing: er komt geen melding, de
   rest van de opdracht is klaar en alleen wat wacht blijft staan. */
'use strict';
const crypto = require('crypto');
const context = require('../../db/verzoekcontext');
const maakEigen = require('../eigencollectie');

const WACHT = 'wacht';
/* Wie hij is gaat eerst: buiten productie leeft zijn sessie zolang het account er nog staat. Het grootboek en het
   archief vragen elk een rit naar de database, en die mogen daar niet voor zitten. */
const EERST = ['scans', 'account', 'gids'], rang = ({ soort }) => { const i = EERST.indexOf(soort); return i < 0 ? EERST.length : i; };

module.exports = ({ db, inSlot, weg }) => {
  const eigen = maakEigen({ db, domein: 'kern/vergeten/rest', bezit: { vergeetRest: 'lijst' } });

  /* Zegt tegen de opslag dat dit verzoek een wissing is, en van wie: die mag landen naast wat een
     ander intussen in dezelfde lijst schreef (../../pg/verzoekmerge-wissing.js). */
  function begin(key, codenaam) {
    const ctx = context.huidige();
    if (ctx) ctx.wissing = { key, codenaam };
  }

  /* Aanroepen VOOR het vastleggen. Een verwijzing naar een foto mag kaal in de verzameling staan. */
  function leg(teWissen) {
    const stukken = [...teWissen].map((s) => (typeof s === 'string' ? { soort: 'media', wat: s } : s)).sort((a, b) => rang(a) - rang(b));
    if (!stukken.length) return null;
    const opdracht = { id: crypto.randomUUID(), at: new Date().toISOString(), stukken };
    eigen.bak('vergeetRest').push(opdracht);
    return opdracht;
  }

  async function voer({ id, at, stukken }) {
    let mis = null;
    const wacht = [];
    for (const stuk of stukken) {
      const { soort, wat } = stuk;
      try {
        if (!Object.hasOwn(weg, soort)) throw new Error('onbekende soort "' + soort + '"');
        if (await weg[soort](wat, at) === WACHT) wacht.push(stuk);
      } catch (e) { mis = e; } // de rest gaat door; de opdracht blijft staan
    }
    try {
      if (mis) throw mis;
      if (wacht.length < stukken.length) await inSlot(({ vergeetRest }) => {
        const i = vergeetRest.findIndex((r) => r && r.id === id);
        if (i >= 0 && wacht.length) vergeetRest[i].stukken = wacht;
        else if (i >= 0) vergeetRest.splice(i, 1);
      });
      return !wacht.length;
    } catch (e) {
      console.error('[vergeten] een wissing is nog niet helemaal af en wordt opnieuw geprobeerd:', String(e.code || e.message));
      return false;
    }
  }

  /* Direct na de commit; is er geen verzoek met een commit, dan nu, en wacht de aanroeper erop. */
  async function maakAf(opdracht) {
    if (!opdracht) return;
    const kopie = JSON.parse(JSON.stringify(opdracht));
    const ronde = () => context.zonder(() => voer(kopie));
    if (!context.haakNaCommit(ronde)) await ronde();
  }

  // voor de bewaarveger: wat eerder niet lukte
  async function hervat() {
    let af = 0;
    for (const opdracht of [...eigen.kijk('vergeetRest')]) if (opdracht && await voer(opdracht)) af++;
    return af;
  }

  return { begin, leg, maakAf, hervat };
};
module.exports.WACHT = WACHT;
