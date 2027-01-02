/* Klankwerk en Sound, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ./vergeten/eigenladen.js.

   ZIJN MUZIEK GAAT WEG: de nummers die hij opstuurde met het bestand erbij, zijn stukken in de
   studio en zijn uitgaven met de reacties eronder. Zij bleven voor iedereen te beluisteren.
   Zelfde keuze als bij zijn clips en zijn films. Onder de clip van een ander ligt zijn muziek
   nooit: daar mag alleen eigen werk onder (muziekEigenTrack in ./muziek.js).

   EEN STUK DAT HIJ MET ANDEREN MAAKTE IS OOK VAN HEN. Het gaat over naar de volgende maker, die
   het opnieuw kan uitgeven. In de uitgave van een ander blijft zijn rol in de aftiteling staan
   zonder zijn naam, en onder een reactie ook. */
'use strict';
const doorgang = require('./vergeten/doorgang');
const { WEG } = require('../lib/heelnaam');

const kaart = (x) => (x && typeof x === 'object' ? x : {});
const rijen = (x) => (Array.isArray(x) ? x : []).filter((r) => r && typeof r === 'object');

module.exports = ({ db }) => function muziekVergeet(key, codenaam, teWissen) {
  const tak = doorgang(db);
  // haal uit een lijst wat van hem is, op zijn plaats; een bestand erbij gaat straks mee weg
  function eruit(lijst, vanHem) {
    if (!Array.isArray(lijst)) return;
    for (let i = lijst.length - 1; i >= 0; i--) {
      if (!lijst[i] || !vanHem(lijst[i])) continue;
      if (lijst[i].ref && teWissen) teWissen.add(lijst[i].ref);
      lijst.splice(i, 1);
    }
  }
  const naamloos = (lijst) => { for (const r of rijen(lijst)) if (codenaam && r.codenaam === codenaam) { r.codenaam = WEG; delete r.key; } };

  eruit(tak('muziekBestanden'), (b) => b.key === key);
  for (const b of rijen(tak('muziekBestanden'))) {
    if (Array.isArray(b.mooiDoor) && b.mooiDoor.includes(key)) b.mooiDoor = b.mooiDoor.filter((k) => k !== key);
  }

  for (const t of rijen(tak('muziek'))) {
    if (!Array.isArray(t.makers)) continue;
    eruit(t.makers, (m) => m.key === key);
    if (codenaam && t.laatsteMaker === codenaam) t.laatsteMaker = null;
    const volgende = rijen(t.makers)[0];
    if (t.key === key && volgende) { t.key = volgende.key; volgende.eigenaar = true; }
  }
  eruit(tak('muziek'), (t) => t.key === key);

  const uitgaven = kaart(tak('muziekUitgaven')), reacties = kaart(uitgaven.reacties);
  for (const u of rijen(uitgaven.lijst)) {
    if (u.key === key) { delete reacties[u.id]; continue; }
    delete kaart(u.mooi)[key];
    naamloos(u.makers);
  }
  eruit(uitgaven.lijst, (u) => u.key === key);
  for (const onder of Object.values(reacties)) naamloos(onder);
};
