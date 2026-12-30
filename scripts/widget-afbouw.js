#!/usr/bin/env node
/* Afgeleide onderzoeksdoorsnede; catalogus, broneigenaars en bewijs blijven
   bij hun bestaande registers. De historische nulmeting blijft intact. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..'), TARGET = 'docs/widget-inventaris.json';
const INPUTS = ['public/shared/interface/world-widget-catalog.json', 'SCHERMEIGENAAR.json',
  'EXPERIENCEWERKT.json', 'public/shared/interface/world-widget-data.js'];
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
function unique(rows, key, label) {
  if (!Array.isArray(rows)) throw new Error('Ontbrekende lijst: ' + label);
  const map = new Map();
  for (const row of rows) {
    if (!row || typeof row[key] !== 'string' || !row[key] || map.has(row[key])) throw new Error('Ongeldige of dubbele identiteit: ' + label);
    map.set(row[key], row);
  }
  return map;
}
function sourceMap(text) {
  const result = {};
  // Alleen de twee letterlijke routekaarten. Een gewijzigd broncontract moet
  // opnieuw worden onderzocht, niet stil tot nul aansluitingen worden herleid.
  for (const name of ['sources', 'family']) {
    const body = text.match(new RegExp('var ' + name + ' = \\{([^}]+)\\};'));
    if (!body) throw new Error('Widgetbronkaart niet herkenbaar: ' + name);
    const rest = body[1].replace(/(?:'([a-z0-9-]+)'|([a-z][a-z0-9]*))\s*:\s*'(\/api\/[a-zA-Z0-9/_-]+)'/g, (_, quoted, bare, url) => {
      const id = quoted || bare;
      if (Object.hasOwn(result, id)) throw new Error('Dubbele widgetbron: ' + id);
      result[id] = url; return '';
    });
    if (rest.replace(/[\s,]/g, '')) throw new Error('Widgetbronkaart bevat een onbekende vorm: ' + name);
  }
  return result;
}
function reconcile(baseline, catalog, owners, experience, sources, exists) {
  if (!owners || !owners.schermen || !owners.capabilities) throw new Error('Schermeigenaar ontbreekt');
  const old = unique(baseline.apps, 'id', 'nulmeting'), now = unique(catalog.apps, 'id', 'catalogus');
  unique(baseline.apps, 'url', 'nulmeting-URL'); unique(catalog.apps, 'url', 'catalogus-URL');
  const screens = unique(experience.screens, 'route', 'Experience-schermen');
  unique(experience.logicalApps, 'id', 'Experience-apps');
  const ids = [...new Set([...old.keys(), ...now.keys()])].sort(), rows = [];
  for (const id of ids) {
    const previous = old.get(id), current = now.get(id), app = current || previous;
    if (!/^\/apps\/[^\s]+\.html(?:[?#][^\s]*)?$/.test(app.url)) throw new Error('Ongeldige app-URL: ' + id);
    const route = app.url.split(/[?#]/)[0], subapp = route !== app.url;
    const owner = owners.schermen[route.slice(1)] || null, screen = screens.get(route);
    const logical = experience.logicalApps.filter(x => x.entry === app.url || x.destination === app.url);
    const changed = current && previous ? ['url', 'name', 'world', 'worlds', 'type'].filter(k => JSON.stringify(current[k]) !== JSON.stringify(previous[k])) : [];
    const canonical = owner && (owners.capabilities[owner.capability] || (owner.rol === 'eigenaar' ? route.slice(1) : null));
    const blockers = [];
    if (!current) blockers.push('CATALOG_ENTRY_REMOVED');
    if (previous && current && previous.url !== current.url) blockers.push('ENTRY_MOVED_REVIEW');
    if (!exists('public' + route)) blockers.push('SCREEN_MISSING');
    if (!owner || !canonical || !exists('public/' + canonical)) blockers.push('OWNER_REVIEW');
    if (!screen) blockers.push('SCREEN_EVIDENCE_MISSING');
    // Een hoofdscherm bewijst niet de hoofdtaak van een anker of query-ingang.
    if (subapp) blockers.push('SUBAPP_TASK_REVIEW');
    if (!subapp && !owner?.doel) blockers.push('TASK_OWNER_REVIEW');
    const mainTask = !subapp && owner?.doel || null;
    const tests = !subapp && screen?.signature?.value?.humanTasks || [];
    rows.push({ id, name: app.name, url: app.url, world: app.world,
      membership: !current ? 'REMOVED' : !previous ? 'ADDED' : 'RETAINED', previousUrl: previous?.url || null, changed,
      screenOwner: owner ? { route, canonical: canonical ? '/' + canonical : null,
        capability: owner.capability || null, role: owner.rol, audience: owner.doelgroep || null } : null,
      mainTask, parentTask: subapp ? owner?.doel || null : null,
      compactSource: current && Object.hasOwn(sources, id) ? sources[id] : null,
      sourceOwnershipAudit: 'NOT_AUDITED', persistenceAudit: 'NOT_AUDITED', instanceAudit: 'NOT_AUDITED',
      widgetQualification: 'NOT_AUDITED', blockers,
      nextAudit: mainTask ? 'Toets de volledige widgettaak: ' + mainTask : 'Leg de eigen hoofdtaak, bronhouder en rol vast voor ' + app.name + ' (' + app.url + ').',
      declaredBrowserTasks: tests,
      evidenceReferences: { screen: screen?.id || null, screenQualification: screen?.qualificationPlan?.qualification || null,
        screenEvidenceCommit: experience.candidateCommit || null, logicalApps: logical.map(x => x.id),
        inheritsScreenQualification: false, proofRoute: screen?.qualificationPlan?.proofRoute || null },
      dependencies: { experienceWorkPackages: owner?.afbouw?.workPackages || [],
        scenarioFamilies: owner?.afbouw?.scenarioFamilies || [], riskClass: owner?.afbouw?.riskClass || null,
        domainDependenciesAudit: 'NOT_AUDITED' }
    });
  }
  return { version: 1,
    meaning: 'Afgeleide onderzoeksdekking; bronkoppeling of schermbewijs is geen volledige widgetkwalificatie. NOT_AUDITED betekent niet dat de app niet werkt. Experience-werkpakketten zijn niet de P0-P5-fasen uit het widgetplan.',
    summary: { original: old.size, current: now.size, union: rows.length,
      added: rows.filter(r => r.membership === 'ADDED').length, removed: rows.filter(r => r.membership === 'REMOVED').length,
      changed: rows.filter(r => r.changed.length).length, compactSources: rows.filter(r => r.compactSource).length,
      taskReviewRequired: rows.filter(r => !r.mainTask).length, structuralBlockers: rows.filter(r => r.blockers.length).length,
      widgetQualification: 'NOT_AUDITED' },
    unmappedCompactSources: Object.keys(sources).filter(id => !now.has(id)).sort(), apps: rows };
}
/* De historische deelapp-ingangen blijven open onderzoek. Andere structurele
   schade mag niet achter een verse afdruk verdwijnen: geen verdwenen bron,
   eigenaar of hoofdtaak en geen stil verwijderde oorspronkelijke ingang. */
function controleerStructuur(report, baseline) {
  const original = unique(baseline.apps, 'id', 'nulmeting');
  const current = unique(report.apps, 'id', 'afbouw');
  for (const id of original.keys()) if (!current.has(id)) throw new Error('Oorspronkelijke widget ontbreekt: ' + id);
  for (const row of current.values()) {
    const old = original.get(row.id);
    for (const blocker of row.blockers) {
      if (blocker === 'SUBAPP_TASK_REVIEW' && old?.url === row.url && /[?#]/.test(old.url)) continue;
      throw new Error('Structurele widgetregressie: ' + row.id + ' / ' + blocker);
    }
  }
  if (report.unmappedCompactSources.length) throw new Error('Widgetbron zonder catalogusingang.');
}
function build(root = ROOT) {
  const baseline = JSON.parse(fs.readFileSync(path.join(root, TARGET), 'utf8'));
  const { afbouw: ignored, ...original } = baseline;
  const input = Object.fromEntries(INPUTS.map(p => [p, fs.readFileSync(path.join(root, p), 'utf8')]));
  const report = reconcile(original, JSON.parse(input[INPUTS[0]]), JSON.parse(input[INPUTS[1]]), JSON.parse(input[INPUTS[2]]),
    sourceMap(input[INPUTS[3]]), p => fs.existsSync(path.join(root, p)));
  report.inputs = [{ path: TARGET, scope: 'historische velden zonder afbouw', hash: hash(JSON.stringify(original)) },
    ...INPUTS.map(p => ({ path: p, hash: hash(input[p]) }))];
  // Eén regel per afbouwrij houdt de bestaande onderzoeksbijlage reviewbaar.
  const { apps, ...meta } = report;
  const current = JSON.stringify(meta, null, 2).slice(0, -2) + ',\n  "apps": [\n' +
    apps.map(row => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]\n}';
  return JSON.stringify(original, null, 2).slice(0, -2) + ',\n  "afbouw": ' + current.replace(/\n/g, '\n  ') + '\n}\n';
}
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 1 || !['--write', '--check'].includes(args[0])) throw new Error('Gebruik --write of --check');
    const text = build(), target = path.join(ROOT, TARGET);
    const inventory = JSON.parse(text);
    controleerStructuur(inventory.afbouw, inventory);
    if (args[0] === '--write') fs.writeFileSync(target, text);
    else if (fs.readFileSync(target, 'utf8') !== text) throw new Error('Widgetafbouwinventaris is verouderd; draai node scripts/widget-afbouw.js --write');
    console.log(JSON.stringify(JSON.parse(text).afbouw.summary));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { sourceMap, reconcile, build, controleerStructuur };
