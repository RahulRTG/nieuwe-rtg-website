/* Eén fysieke HTML-broninventaris. Dit is nog geen goedgekeurd schermcontract:
   gegenereerde views/modals en producteigenaars moeten afzonderlijk worden
   aangesloten. Een deelbereik noemt ieder niet-geselecteerd document met reden. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const identity = require('../../public/shared/rtg-world-identity');
const ROOT = path.join(__dirname, '../..');
const BEREIKEN = ['html-bronnen', 'app-documenten', 'app-interfaces'];

function inventaris(root = ROOT) {
  const documenten = [], bronuitsluitingen = [];
  function voeg(bron, gebied) {
    const route = bron === 'index.html' ? '/' : bron === 'explore/index.html' ? '/explore/' : '/' + bron.slice('public/'.length);
    documenten.push({ id: 'screen:' + route, route, bron, gebied,
      redirect: gebied === 'apps' && identity.classify(route) === 'redirect' });
  }
  function loop(rel) {
    const vol = path.join(root, rel);
    if (!fs.existsSync(vol)) return;
    for (const item of fs.readdirSync(vol, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name, 'en'))) {
      const bron = rel + '/' + item.name;
      if (bron === 'public/dist' || item.name === 'node_modules') {
        bronuitsluitingen.push({ bron, reden: bron === 'public/dist' ? 'gegenereerde buildkopie, geen bron' : 'externe dependencies, geen productbron' });
        continue;
      }
      if (item.isSymbolicLink()) throw new Error('Onverklaarde schermbron-symlink: ' + bron);
      if (item.isDirectory()) loop(bron);
      else if (item.isFile() && item.name.endsWith('.html')) {
        voeg(bron, bron.startsWith('public/apps/') ? 'apps' : bron.startsWith('public/ds/') ? 'ontwerpsysteem' : 'publiek');
      }
    }
  }
  loop('public');
  for (const bron of ['index.html', 'explore/index.html']) {
    const vol = path.join(root, bron);
    if (!fs.existsSync(vol)) continue;
    if (!fs.lstatSync(vol).isFile()) throw new Error('Onverklaarde schermbron: ' + bron);
    voeg(bron, 'root');
  }
  documenten.sort((a,b) => a.route.localeCompare(b.route, 'en'));
  if (new Set(documenten.map(x => x.id)).size !== documenten.length) throw new Error('Dubbele canonieke schermbron-ID');
  return { versie: 1, soort: 'fysieke-html-bronnen', documenten, bronuitsluitingen };
}

function selectie(bereik, root = ROOT) {
  if (!BEREIKEN.includes(bereik)) throw new Error('Onbekend schermbereik: ' + bereik);
  const geheel = inventaris(root), documenten = [], nietGeselecteerd = [];
  for (const d of geheel.documenten) {
    const reden = bereik !== 'html-bronnen' && d.gebied !== 'apps' ? 'buiten app-documentbereik'
      : bereik === 'app-interfaces' && d.redirect ? 'alias/redirect: geen zelfstandige journey-interface' : null;
    if (reden) nietGeselecteerd.push({ id: d.id, bron: d.bron, reden });
    else documenten.push(d);
  }
  return { documenten, verantwoording: { bron: 'scripts/lib/schermbronnen.js', soort: geheel.soort,
    bereik, totaal: geheel.documenten.length, geselecteerd: documenten.length,
    nietGeselecteerd, bronuitsluitingen: geheel.bronuitsluitingen } };
}
module.exports = { inventaris, selectie, BEREIKEN };
