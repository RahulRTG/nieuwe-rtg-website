/* MELDEN WAT EEN ANDER LID DEELDE, voor de domeinen die nog geen eigen meldlijst hadden: RTG
   Sound, de Zaal van Klankwerk en het prikbord van een genootschap. Een lijst en een manier
   van melden; wat er daarna gebeurt staat al in ./moderatie-media.js (de wachtrij van de
   Ledenbalie) en ./moderatie-bezwaar.js (een keer bezwaar, een andere medewerker).

   Het domein schrijft met `bron` in hoe een medewerker erbij komt, en beslist zelf of de melder
   het stuk mocht zien voordat het `meld` roept. Wat `haal` teruggeeft is { rij, ... }; hoort er
   een bestand bij, dan staat de verwijzing in rij.ref, want ook dat moet weg als de maker zijn
   gegevens laat wissen.

   De melder staat hier op zijn sleutel, omdat een codenaam kan veranderen. Die sleutel verlaat
   deze lijst alleen om hem de uitkomst te sturen. */
'use strict';
const maakBronnen = require('./moderatie-bronnen');
const { WEG } = require('../lib/heelnaam');
const MAX_OPEN = 50; // per lid; wat behandeld is, telt niet mee

module.exports = ({ db, save, crypto, schoon, codenaamVan, sseToOffice }) => {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/inhoudmelding', bezit: { inhoudMeldingen: 'lijst' } });
  const kijk = () => eigen.kijk('inhoudMeldingen').filter(Boolean);
  const namen = new Map();

  function bron(soort, b) {
    namen.set(soort, b);
    maakBronnen.inschrijven(db, codenaamVan).set(soort, { ...b, idVan: m => m.doel, melderKey: m => m.van,
      rijen: () => kijk().filter(m => m.soort === soort) });
  }

  function meld(key, soort, id, reden) {
    const it = key && namen.get(soort).item(String(id));
    if (!it) return { status: 404, error: 'Dit is er niet meer.' };
    if (it.key === key) return { status: 400, error: 'Dit is van uzelf. U kunt het zelf weghalen.' };
    const tekst = schoon(reden, 300);
    if (!tekst) return { status: 400, error: 'Schrijf kort op wat er mis is.' };
    const open = kijk().filter(m => m.van === key && !m.besluit);
    if (open.some(m => m.soort === soort && m.doel === String(id))) return { status: 200, ok: true }; // nog een keer tikken is geen tweede melding
    if (open.length >= MAX_OPEN) return { status: 409, error: 'Er staan nog ' + MAX_OPEN + ' meldingen van u open. Wacht op ons antwoord, of schrijf RTG Service.' };
    eigen.bak('inhoudMeldingen').push({ id: 'im' + crypto.randomBytes(8).toString('hex'), soort, doel: String(id), van: key, reden: tekst, at: new Date().toISOString() });
    save();
    if (sseToOffice) sseToOffice('sync', { scope: 'moderatie' });
    return { status: 200, ok: true };
  }

  /* De plek zelf verdwijnt, zoals een genootschap waar niemand meer in zit. Open meldingen vervallen:
     er valt niets meer weg te halen. Een besluit blijft staan, maar wat was weggehaald kan nergens
     meer terug en gaat echt weg. De aanroeper bewaart. */
  function plekWeg(soort, begin) {
    const hier = m => m.soort === soort && m.doel.startsWith(begin), b = namen.get(soort);
    for (const m of kijk()) if (hier(m) && m.dossier && m.dossier.weg) { if (b) b.wis(m.dossier.weg); delete m.dossier.weg; }
    eigen.ruim('inhoudMeldingen', m => !!m && hier(m) && !m.besluit);
  }

  return { bron, meld, plekWeg };
};

/* WAT ER GEBEURT ALS EEN LID ZIJN GEGEVENS LAAT WISSEN, gevraagd door ./vergeten/eigenladen.js.
   Wat een medewerker van hem weghaalde staat alleen nog hier en gaat mee, met het bestand. Zijn
   eigen meldingen blijven voor het kantoor staan, zonder wie ze deed. Ging iets van een ander
   weg met zijn reactie eronder, dan staat die er zonder zijn naam. */
module.exports.vergeet = ({ db }) => {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/inhoudmelding', bezit: { inhoudMeldingen: 'lijst' } });
  return (key, codenaam, teWissen) => {
    const vanHem = m => !!(m.dossier && m.dossier.key === key);
    for (const m of eigen.kijk('inhoudMeldingen').filter(Boolean)) {
      const weg = (m.dossier && m.dossier.weg) || {};
      if (vanHem(m) && weg.rij && weg.rij.ref && teWissen) teWissen.add(weg.rij.ref);
      for (const r of weg.reacties || []) if (r && (r.key === key || (codenaam && r.codenaam === codenaam))) { r.codenaam = WEG; delete r.key; }
      if (m.van === key) m.van = null;
    }
    eigen.ruim('inhoudMeldingen', vanHem);
  };
};
