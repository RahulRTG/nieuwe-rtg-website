/* Classificatie en presentatie van gemeten capabilities. Deze laag scant
   niets en verleent geen rol; zij benoemt de waargenomen route met haar bron. */
'use strict';
const crypto = require('crypto');
function menselijk(s) {
  return String(s || '').replace(/^\/+|\/+$/g, '').replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function risicoVan(route) {
  if (/bank|pay|betaal|krediet|rekening|paspoort|rtgid|auth|webauthn|verify|kluis|boardroom|techniek/i.test(route)) return 'rood';
  if (/member|staff|office|bericht|dm|chat|care|zorg|sollicit|personeel/i.test(route)) return 'geel';
  return 'groen';
}

function capabilityRolVan(bron, methode, kantoor, risico) {
  const zwaar = methode !== 'GET' || /maak|zet|wijzig|verwijder|beslis|bevestig|annuleer|nood|herstel|modus|instelling|publiceer|blokkeer|bevries|autoriseer/i.test(bron);
  if (kantoor.id === 'boardroom') return 'Boardroom-regisseur';
  if (risico === 'rood' || zwaar) return kantoor.naam + '-coördinator';
  return kantoor.naam + '-medewerker';
}

function controleId(soort, sleutel) {
  return soort + ':' + crypto.createHash('sha256').update(soort + '|' + sleutel).digest('hex').slice(0, 18);
}

function workflowFamilie(route) {
  const delen = String(route).split('/').filter(Boolean);
  return '/' + delen.slice(0, Math.min(3, delen.length)).join('/');
}

function besteApp(familie, apps) {
  const woorden = familie.split('/').filter(x => x && x !== 'api' && !['member', 'office', 'supplier', 'staff'].includes(x));
  let beste = null, score = 0;
  for (const app of apps) {
    const bron = (app.pad + ' ' + app.naam).toLowerCase();
    const s = woorden.reduce((n, w) => n + (bron.includes(w) ? 1 : 0), 0);
    if (s > score) { score = s; beste = app; }
  }
  return score ? { pad: beste.pad, naam: beste.naam } : { pad: '/apps/app.html', naam: 'RTG OS' };
}
module.exports = { menselijk, risicoVan, capabilityRolVan, controleId, workflowFamilie, besteApp };
