/* DE SMALLE REGELS-EERST-PROEF.

   Dit is geen tweede classifier naast router.js. De intelligentierouter blijft
   in de schaduw; deze module kent alleen een expliciet, aantoonbaar gesloten
   antwoordcontract. De proef is standaard uit en wordt alleen vanuit
   kern/ai.js met RTG_REGELS_EERST=1 aangeroepen.

   Een spoor of een sleutelwoord is nooit genoeg: vrije toevoegingen blijven
   bij Rahul. De regelmotor moet bovendien werkelijk iets anders geven dan zijn
   algemene handmatige uitwijk, zodat een toekomstig gewijzigd antwoord niet
   stil als gedekt geldt. */
'use strict';

const { cannedAnswer } = require('./demoantwoorden');
const { schrob } = require('../rahul/taal');

const GEEN_REGELVRAAG = 'zzq-geen-enkele-antwoordbak-zzq';
const CONTRACTEN = Object.freeze([
  { id: 'reis.paklijst', vragen: ['wat moet ik inpakken'],
    reden: 'exacte paklijstvraag; de bestaande regellaag antwoordt uit het eigen reisdossier zonder handeling.' }
]);

function normaliseer(vraag) {
  return String(vraag || '').toLowerCase().trim().replace(/[?!]+$/, '').trim();
}

/* Geeft alleen een antwoord terug als het contract EN de bestaande motor het
   daadwerkelijk dekken. `null` betekent: geen promotie, dus het modelpad. */
function voor(vraag, pas, reis) {
  const q = normaliseer(vraag);
  const contract = CONTRACTEN.find(c => c.vragen.includes(q));
  if (!contract) return null;
  const antwoord = cannedAnswer(vraag, pas, reis);
  if (antwoord === cannedAnswer(GEEN_REGELVRAAG, pas, reis)) return null;
  return { antwoord, techniek: 'regels', herkomst: 'lokale-regels',
    motor: 'kern/ai/demoantwoorden.js', contract: contract.id, reden: contract.reden };
}

function antwoord(regel, keuze) {
  return { text: schrob(regel.antwoord), lang: 'nl', techniek: regel.techniek,
    herkomst: regel.herkomst, motor: regel.motor, contract: regel.contract,
    waarom: regel.reden, schaduw: keuze.techniek };
}

module.exports = { voor, antwoord, normaliseer, CONTRACTEN, GEEN_REGELVRAAG };
