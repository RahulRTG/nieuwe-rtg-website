/* Begrensde vertaling van documentinhoud. Rechten worden door Office vóór
   deze pure omzetting gecontroleerd. Nooit opslag, model of deelvertaling. */
'use strict';
const { vasteVertaling } = require('../../translate/boodschap');

function vertaalDocument(d, opdracht) {
  if (d.soort !== 'tekst') return opdracht === 'vaste-vertaling'
    ? { status: 400, error: 'Vaste vertaling is voor tekstdocumenten.' } : null;
  // Tags begrenzen woorden; verwijderen mag geen nieuwe bekende zin vormen.
  // Elke alinea is een afzonderlijke woordenboekboodschap, zonder inspringing.
  const bron = String(d.inhoud.tekst || '').replace(/<br\s*\/?>|<\/(?:p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').split('\n').map(regel => regel.trim()).join('\n').trim();
  const vertaald = bron && vasteVertaling(bron, 'en');
  if (vertaald) return { status: 200, opdracht, stand: 'lokaal', ai: false,
    handmatig: false, bron: 'woordenboek', voorstel: vertaald };
  return opdracht === 'vaste-vertaling' ? { status: 422, ai: false,
    code: 'BUITEN_VAST_WOORDENBOEK', voorstel: null,
    error: 'Dit document valt buiten het vaste woordenboek. Gebruik volledig bekende boodschappen, bijvoorbeeld Hallo! en Bedankt!, elk op een eigen regel. Er is niets vertaald of gewijzigd.' } : null;
}
module.exports = { vertaalDocument };
