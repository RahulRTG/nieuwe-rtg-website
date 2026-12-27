/* DE BEL VAN EEN ZAAK, ALS EEN LID WEGGAAT (AVG art. 17).

   Een melding is een zin over iemand: "<codenaam>: 2027-03-05 19:15, 2p · graag bij het
   raam". Ging alleen de naam eruit, dan bleven zijn woorden staan ("mijn zoon kreeg noten")
   en ook de dag en tijd van zijn reservering. Die reservering ligt met zijn codenaam in het
   boek ernaast, dus wie de twee naast elkaar legde las alsnog wie het was. Daarom blijft van
   zo'n melding alleen DAT zij er was: een vaste regel, op haar eigen plek, met de dag en
   zonder het uur.

   DE REGEL ZEGT NIET DAT ER IEMAND WEGGING. Dezelfde keuze als op de marketingbalie
   (kern/marketing/balie-vergeten.js).

   WELKE MELDINGEN. Een melding draagt geen sleutel en geen verwijzing naar een gesprek,
   alleen tekst; dus op de codenaam, als hele naam (lib/heelnaam.js). Twee soorten noemen ook
   die niet; die staan in ./werklijst-vergeten.js. Bij de werving staat er
   een ECHTE naam, want wie solliciteert doet dat onder zijn eigen naam. Die namen geeft
   kern/vergeten/anoniem.js mee. Zij tellen alleen op de twee zinnen waarin de werving een
   sollicitant noemt: een medewerker die zo heet houdt de zijne, en wie Jan heet neemt de
   melding over Jan de Boer niet mee.

   WIE HAAR MAG LEZEN BLIJFT GELIJK. Een oudere melding over een sollicitatie of een ziekte
   is alleen aan haar titel te herkennen (./beschermdesoorten.js), en juist de titel verdwijnt
   hier. De beperking wordt dus eerst opgeschreven. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const heelnaam = require('../../lib/heelnaam');
const { meldingBeperking } = require('./beschermdesoorten');

const NEUTRAAL = Object.freeze({ icon: 'meldingen', title: 'Melding vervallen', body: 'De inhoud is niet meer beschikbaar.' });
const VELDEN = ['title', 'body', 'text'];

// de zinnen van routes/member/werk.js (en werk/rtf.js) en van kern/werk.js
const werftHem = (n, naam) => !!naam && (n.title === 'Bericht van ' + naam ||
  String(n.body || '').startsWith(naam + ' (RTG-lid) solliciteert'));
const dagVan = (at) => (/^\d{4}-\d\d-\d\dT/.test(String(at)) ? String(at).slice(0, 10) + 'T00:00:00.000Z' : at);

/* Een melding zonder inhoud. Ook ./werklijst-vergeten.js gebruikt haar, voor de meldingen die
   geen naam noemen maar wel over hem gaan; `over` wijst naar zijn klus of reservering. */
function neutraliseer(n) {
  const beperkt = meldingBeperking(n);
  // de korte vorm ({ kind, text }) heeft geen titel en houdt haar eigen veld
  if (n.text != null) n.text = NEUTRAAL.title + '. ' + NEUTRAAL.body;
  if (n.title != null || n.body != null) Object.assign(n, NEUTRAAL);
  n.at = dagVan(n.at);
  if (beperkt) n.beperkt = beperkt;
  delete n.over;
}

/* Hoeveel meldingen er neutraal zijn gemaakt, over alle zaken. Geen save(), zoals overal
   onder kern/vergeten.js. */
function vergeet(db, { codenaam, namen = [] }) {
  const tak = doorgang(db);
  const opCodenaam = heelnaam(codenaam);
  let geraakt = 0;
  for (const lijst of Object.values(tak('supplierNotifications') || {})) {
    for (const n of lijst || []) {
      if (!n) continue;
      if (!VELDEN.some((v) => opCodenaam.noemt(n[v])) && !(meldingBeperking(n) === 'werving' && namen.some((naam) => werftHem(n, naam)))) continue;
      neutraliseer(n);
      geraakt++;
    }
  }
  return geraakt;
}

module.exports = { vergeet, neutraliseer, NEUTRAAL };
