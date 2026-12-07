/*
  DE STRIKTE AI-VRIJE STAND.

  `RTG_AI_UIT=1` is geen voorkeur voor een andere provider. Het betekent dat
  deze installatie geen modelinference mag uitvoeren: niet extern, niet op de
  eigen server en niet als ondertekend toestelmodel. Deze kleine module is de
  ene betekenis van die stand voor ingangen die niet door server/ai.js lopen.

  De tweede taak is een eerlijke antwoordvorm voor hulp die normaal generatief
  is. Een werkkaart is geen nagebootst modelantwoord: zij zegt expliciet wat
  de mens nog moet invullen en welke bestaande handmatige weg beschikbaar is.
*/
'use strict';

function omgeving(env) { return env || process.env; }

function isAiVrij(env) {
  return String(omgeving(env).RTG_AI_UIT || '') === '1';
}

function reden(onderdeel) {
  const naam = String(onderdeel || 'Deze hulp');
  return naam + ' gebruikt in de AI-vrije werkmodus geen model. ' +
    'De handmatige route blijft beschikbaar; RTG doet niet alsof er automatisch inhoud is gemaakt.';
}

/* Een uniforme, transporteerbare vorm. Domeinen blijven eigenaar van velden,
   bewaren en eventuele menselijke escalatie; deze module verzint daar niets
   over. `volgende` is voor een scherm een concrete vervolgstap en nooit een
   verborgen side-effect. */
function werkkaart({ capability, titel, beperking, velden, volgende, tekst } = {}) {
  return {
    uitvoering: 'handmatig',
    uitkomst: 'handmatig_nodig',
    aiVrij: true,
    handmatig: true,
    capability: String(capability || 'onbekend'),
    titel: String(titel || 'Handmatig verder'),
    beperking: String(beperking || reden(titel)),
    velden: Array.isArray(velden) ? velden.map(v => ({
      id: String(v && v.id || ''),
      label: String(v && v.label || ''),
      verplicht: !!(v && v.verplicht),
      uitleg: String(v && v.uitleg || '')
    })).filter(v => v.id && v.label) : [],
    volgende: Array.isArray(volgende) ? volgende.map(v => ({
      type: String(v && v.type || 'editor'),
      label: String(v && v.label || ''),
      route: v && v.route ? String(v.route) : null
    })).filter(v => v.label) : [],
    tekst: tekst == null ? null : String(tekst)
  };
}

module.exports = { isAiVrij, reden, werkkaart };
