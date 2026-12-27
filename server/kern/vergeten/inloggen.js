/* Vergeten, deelbestand "inloggen": WAARMEE DIT LID BINNENKWAM EN BEREIKBAAR WAS, gevraagd
   door ./eigen.js.

   DEZE LADEN LIGGEN NIET OP ZIJN SLEUTEL (user-37) MAAR OP HET NUMMER VAN ZIJN ACCOUNT (37).
   De lijst in ./eigen.js raakte ze dus niet, en de bezem van test/vergeten.test.js ziet ze ook
   niet: een kaal getal zegt hem niets.

   DE MELDING OP ZIJN TELEFOON WEEGT HET ZWAARST. Een bestelling bij een zaak houdt zijn
   sleutel; verandert daar de stand, dan ging er nog bericht naar de telefoon van iemand die weg
   is. Hetzelfde abonnement staat ook bij zijn pas, tussen die van anderen. Daar gaat alleen het
   zijne uit, en niet als een ander account op dezelfde telefoon het ook gebruikt.

   Zijn passkeys, zijn sleutelwoorden en een herstelcode openen niets meer zodra het account weg
   is. Wat bleef was de naam die hij zijn toestel gaf en wanneer hij het gebruikte. */
'use strict';
const doorgang = require('./doorgang');

const OP_ACCOUNT = ['webauthn', 'webauthnSpoor', 'sleutelwoorden', 'herstel2fa'];

const kaart = (x) => (x && typeof x === 'object' ? x : {});
const adressen = (x) => (Array.isArray(x) ? x : []).map((s) => s && s.endpoint).filter(Boolean);

module.exports = ({ db }) => function wisInloggen(key) {
  const tak = doorgang(db);
  // de link waarmee hij zijn pincode opnieuw kon zetten
  const herstel = kaart(tak('algPinHerstel'));
  for (const [h, r] of Object.entries(herstel)) if (r && r.key === key) delete herstel[h];

  const m = /^user-(\d+)$/.exec(String(key || ''));
  if (!m) return;
  for (const naam of OP_ACCOUNT) delete kaart(tak(naam))[m[1]];

  const opAccount = kaart(tak('pushSubsUser')), opPas = kaart(tak('pushSubs'));
  const zijn = new Set(adressen(opAccount[m[1]]));
  delete opAccount[m[1]];
  for (const lijst of Object.values(opAccount)) for (const adres of adressen(lijst)) zijn.delete(adres);
  if (!zijn.size) return;
  for (const [pas, lijst] of Object.entries(opPas)) {
    if (Array.isArray(lijst)) opPas[pas] = lijst.filter((s) => !s || !zijn.has(s.endpoint));
  }
};
