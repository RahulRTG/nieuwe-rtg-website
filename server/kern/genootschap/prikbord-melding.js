/* Genootschap (deelmodule): een bericht of reactie op het prikbord melden bij RTG.

   Een beheerder kon al weghalen, maar die is een lid van dezelfde groep en soms zelf de
   schrijver. Wie gemeld wordt, staat in de wachtrij van de Ledenbalie (../inhoudmelding.js).
   Een genootschap is besloten: de medewerker ziet het gemelde bericht en niet de groep. */
'use strict';
module.exports = ({ melding, kijk, bord, groepMet, codenaamVan }) => {
  // <groep>-<bericht> of <groep>-<bericht>-<reactie>
  const idVan = (groep, bericht, reactie) => [groep, bericht].concat(reactie == null || reactie === '' ? [] : reactie).map(String).join('-');
  const vind = (lijst, id) => (lijst || []).find(x => String(x.id) === String(id)) || null;
  function plek(id) {
    const [groep, b, r] = String(id).split('-');
    const bericht = vind(kijk(groep), b), reactie = r ? vind(bericht && bericht.reacties, r) : null;
    return { groep, bericht, rij: r ? reactie : bericht, lijst: r ? (bericht && bericht.reacties) : kijk(groep), onder: r ? b : null };
  }
  const tekstVan = x => x.tekst + (x.peiling ? ' [' + x.peiling.keuzes.join(' / ') + ']' : '');

  melding.bron('prikbord', { naam: 'Genootschap', scherm: '/apps/genootschap.html',
    item: id => { const { rij } = plek(id); return rij ? { key: rij.vanKey, codenaam: codenaamVan(rij.vanKey), tekst: tekstVan(rij) } : null; },
    haal(id) {
      const { groep, rij, lijst, onder } = plek(id);
      lijst.splice(lijst.indexOf(rij), 1);
      return { groep, onder, rij };
    },
    zet({ groep, onder, rij }) {
      if (!groepMet(groep)) return false; // het genootschap bestaat niet meer
      const bericht = onder ? vind(kijk(groep), onder) : null;
      if (onder && !bericht) return false; // het bericht erboven is weg
      const lijst = onder ? (bericht.reacties = bericht.reacties || []) : bord(groep);
      if (!vind(lijst, rij.id)) { lijst.push(rij); lijst.sort((a, b) => (onder ? 1 : -1) * String(a.at).localeCompare(String(b.at))); }
      return true;
    },
    wis() { /* er hoort geen bestand bij */ } });

  return (key, groep, bericht, reactie, reden) => melding.meld(key, 'prikbord', idVan(groep, bericht, reactie), reden);
};
