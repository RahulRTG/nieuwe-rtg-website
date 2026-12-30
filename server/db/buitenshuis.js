/* GING DIT VERZOEK HET HUIS UIT?

   Een bank, een modelserver, een mailserver, een ander programma op deze machine: wat daar
   gebeurde, rolt niet mee terug als het verzoek botst. Zo'n verzoek krijgt daarom geen tweede
   kans (./herkans.js). Node zegt het zelf, op de kanalen hieronder; er hoeft dus geen lijst van
   aanroepen bijgehouden te worden die ooit een nieuwe mist.

   Onze eigen database en Redis staan er niet tussen: die openen hun lijn buiten het verzoek om
   (../pgwire/client.js, ../redis.js). Wie met opzet los van het verzoek naar buiten belt, zegt
   het zelf (../kern/stuur.js). Een aanroep naar de bank hoort bij haar betaling: ./vroegestap.js. */
'use strict';

const kanaal = require('node:diagnostics_channel');
const { naarBuiten } = require('./vroegestap');

const NAAR_BUITEN = ['http.client.request.start', 'undici:request:create', 'net.client.socket', 'udp.socket', 'child_process'];
let luistert = false;

module.exports = function luister() {
  if (luistert) return;
  luistert = true;
  for (const k of NAAR_BUITEN) kanaal.subscribe(k, naarBuiten);
};
