/* WebAuthn, deel "beheer": welke sleutels heeft dit account, en wat is er
   weggehaald.

   Afgesplitst uit ./webauthn.js toen dat over de 10 kB van keuringsregel 13
   ging. De naad ligt waar hij al lag: dat bestand gaat over WIE iemand is
   (registreren, inloggen), dit over WAT hij heeft. Het stond als schuld in
   NORM.json met precies deze knip erbij; hier is hij.

   HET SPOOR, en waarom het er nu pas is. Een passkey weghalen liet niets
   achter: de rij verdween uit de kaart en daarmee was elk antwoord op "welke
   sleutel is er weggegaan, en wanneer" weg. Dat is precies de vraag die je
   stelt nadat er iets is gebeurd, en dan is het te laat om hem alsnog te gaan
   bijhouden. Het spoor groeit AAN en wordt nooit herschreven; alleen de oudste
   regels vallen eraf, want een lijst zonder bodem is een lek.

   WAT ER IN HET SPOOR STAAT EN WAT NIET. Het label dat de mens zelf aan de
   sleutel gaf, de soort, wanneer hij kwam en wanneer hij ging. Geen
   credential-id: dat id is over accounts heen te herkennen, en een verwijderde
   sleutel hoort geen nieuw herkenningspunt achter te laten
   (./isolatie/apparaatsleutel.js legt uit waarom dat id nergens rondslingert).
   Geen IP en geen toestelgegevens: het spoor beantwoordt "welke sleutel", niet
   "waar was je". */
'use strict';

const SPOOR_MAX = 20;                   // per account; oudste valt eraf

module.exports = ({ bewerk, credsVan, spoorKijk }) => {

  /* De publieke vorm van een sleutel. `apparaat` is het enige eerlijke
     onderscheid dat WebAuthn geeft: `singleDevice` zit vast in dit toestel,
     `multiDevice` reist mee met een sleutelhanger (iCloud, Google) en dekt dus
     meer dan een apparaat. Dat is geen vertrouwensCIJFER en er komt er ook geen
     -- een getal op een toestel zou een oordeel suggereren dat nergens gemeten
     is. De GROND staat er, en de lezer trekt de conclusie. */
  function publiekeLijst(user, rij = credsVan(user.id)) {
    return rij.map(c => ({ id: c.id, naam: c.naam, apparaat: c.apparaat || null,
      at: c.at, laatstGebruikt: c.laatstGebruikt || null }));
  }

  function spoorLees(user) {
    const rij = user ? spoorKijk()[user.id] : null;
    return Array.isArray(rij) ? rij.slice(0, SPOOR_MAX) : [];
  }

  function weg(user, id) {
    return bewerk(s => {
      const rij = s.webauthn[user.id] || [], cred = rij.find(c => c.id === id);
      if (!cred) return { status: 404, error: 'Passkey niet gevonden.' };
      s.webauthn[user.id] = rij.filter(c => c.id !== id);
      const spoor = s.webauthnSpoor[user.id] || [];
      spoor.unshift({ naam: cred.naam || 'Passkey', apparaat: cred.apparaat || null,
        at: cred.at || null, weg: new Date().toISOString() });
      if (spoor.length > SPOOR_MAX) spoor.length = SPOOR_MAX;
      s.webauthnSpoor[user.id] = spoor;
      const over = publiekeLijst(user, s.webauthn[user.id]);
      return { status: 200, ok: true, sleutels: over, spoor: spoor.slice(), laatste: over.length === 0 };
    }, true);
  }

  return { publiekeLijst, weg, spoorLees };
};
