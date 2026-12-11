#!/usr/bin/env node
'use strict';
/* Afgeleide onderzoeksbijlage, GEEN nieuw product- of completion-register.
 * Hergebruikt de DS-meting, catalogi, MAPPEN, eigenaars en bestaande bewijzen.
 * Alleen --schrijf schrijft de twee rapportbestanden; geen runtimecode wijzigt.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { selectie } = require('./lib/schermbronnen');
const root = path.resolve(__dirname, '..');
const basis = 'docs/rtg-premium-inventaris';
const lees = f => fs.readFileSync(path.join(root, f), 'utf8');
const json = f => JSON.parse(lees(f));
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const uniek = xs => [...new Set(xs)].sort();
const matches = (s, re) => [...s.matchAll(re)].map(m => m[1]);
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const kaal = s => String(s || '').split(/[?#]/)[0];
const attr = (s, name) => (s.match(new RegExp('\\b' + name + '=["\']([^"\']*)["\']', 'i')) || [])[1] || null;
const cel = s => String(s ?? '-').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\n/g, ' ');
function verwijderHtmlCommentaar(tekst) {
  let rest = String(tekst);
  let schoon = '';
  while (true) {
    const begin = rest.indexOf('<!--');
    if (begin === -1) return schoon + rest;
    schoon += rest.slice(0, begin);
    const einde = rest.indexOf('-->', begin + 4);
    if (einde === -1) return schoon;
    rest = rest.slice(einde + 3);
  }
}
function lokaal(ref, vanaf) {
  if (/^(?:[a-z]+:|\/\/|#)/i.test(ref)) return null;
  return ref.startsWith('/') ? 'public' + kaal(ref) : path.posix.normalize(path.posix.join(path.posix.dirname(vanaf), kaal(ref)));
}
function tabel(koppen, rijen) {
  return '| ' + koppen.join(' | ') + ' |\n|' + koppen.map(() => '---').join('|') + '|\n' + rijen.map(r => '| ' + r.map(cel).join(' | ') + ' |').join('\n') + '\n';
}
function overigeBron(bron) {
  if (bron.startsWith('storeapps/')) return { bron, soort: 'isolated-app-package',
    groep: 'Geïsoleerde apppakketten', reden: 'Eigen productbundel buiten de RTG-webroot; de cel en pakketversie vallen onder APPSTORE.md.',
    behandeling: 'Pakket en sandbox behouden; eigen versie, machtigingen en taakacceptatie via de App Store toetsen' };
  if (bron.startsWith('ontwerp/') || bron.startsWith('.ontwerp/')) return { bron, soort: 'design-source',
    groep: 'Ontwerpbronnen', reden: 'Ontwerp of ontwerponderdeel; geen gedeployd productscherm.',
    behandeling: 'Als ontwerpreferentie behouden; productacceptatie op de werkelijke gebruikersinterface uitvoeren' };
  if (bron.startsWith('artifacts/praktijk/')) return { bron, soort: 'historical-failure-capture',
    groep: 'Historische foutopnamen', reden: 'Opgeslagen foutbeeld uit een eerdere praktijkproef; geen actuele productbron.',
    behandeling: 'Als historische waarneming behouden; niet als actuele interface of geslaagde proef tellen' };
  return { bron, soort: 'unclassified', groep: 'Nog te classificeren HTML-bronnen',
    reden: 'Buiten de publieke broninventaris; functie en eigenaar nog niet inhoudelijk vastgesteld.',
    behandeling: 'Eerst bronfunctie en producteigenaar vaststellen; geen migratie- of uitsluitbesluit afleiden' };
}
function inventariseer() {
  const bestanden = uniek(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean))
    .filter(f => !f.startsWith(basis) && fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile());
  const manifest = bestanden.map(f => {
    const b = fs.readFileSync(path.join(root, f));
    return { bestand: f, bytes: b.length, sha256: hash(b), groep: f.includes('/') ? f.split('/')[0] : '(root)' };
  });
  process.stderr.write('DS-laadgraaf meten…\n');
  const ds = require('./ontwerpsysteem').meet();
  const eigenaar = json('SCHERMEIGENAAR.json');
  const contract = json('public/ds/contract.json');
  const appwerkt = json('APPWERKT.json');
  const experience = json('EXPERIENCEWERKT.json');
  const schermroutes = json('SCHERMROUTES.json');
  const functie = require('./schermfunctie').meet();
  const catalogus = [
    ...require('../server/kern/appcatalogus-data').APPS.map(x => ({ ...x, bron: 'RTG' })),
    ...require('../server/kern/rtfappcatalogus-data').R.map(([id, naam, categorie, doelgroep, url, uitleg]) => ({ id, naam, categorie, doelgroep, url, uitleg, bron: 'RTF' }))
  ];
  const wereld = require('./lib/wereldregister');
  const schermbronnen = selectie('html-bronnen', root);
  const schermPerBestand = new Map(schermbronnen.documenten.map(x => [x.bron, x]));
  const html = uniek([...bestanden.filter(f => /\.html$/i.test(f)), ...schermPerBestand.keys()]);
  const overigeHtml = html.filter(f => !schermPerBestand.has(f)).map(overigeBron);
  const buitenManifest = schermbronnen.documenten.filter(x => !bestanden.includes(x.bron));
  if (buitenManifest.length) throw new Error('Schermbronnen ontbreken in het Git-bronmanifest: ' + buitenManifest.map(x => x.bron).join(', '));
  const paginas = html.map(bestand => {
    const s = lees(bestand), schoon = verwijderHtmlCommentaar(s);
    const schermbron = schermPerBestand.get(bestand);
    const overig = schermbron ? null : overigeBron(bestand);
    const url = schermbron ? schermbron.route : null;
    const sleutel = bestand.replace(/^public\//, '');
    const scripts = uniek(matches(schoon, /<script\b[^>]*\bsrc=["']([^"']+)["']/gi));
    const styles = uniek(matches(schoon, /<link\b[^>]*\bhref=["']([^"']+\.css(?:[?#][^"']*)?)["']/gi));
    const direct = uniek([...scripts, ...styles].map(x => lokaal(x, bestand)).filter(Boolean));
    const eigenScripts = direct.filter(f => /\.js$/.test(f) && fs.existsSync(path.join(root, f)));
    const bron = [schoon, ...eigenScripts.map(lees)].join('\n');
    const o = eigenaar.schermen[sleutel] || null;
    const bewijs = appwerkt.regels.filter(x => kaal(x.ingang) === url);
    const exp = experience.screens.filter(x => kaal(x.route) === url);
    const oordeel = eigenaar.oordelen.filter(x => (x.schermen || []).includes(sleutel));
    const dsStand = ds.paginas[bestand] || null;
    const volledigDs = ds.gemigreerd.includes(bestand);
    const inline = matches(schoon, /<[^>]+\bstyle\s*=\s*["']([^"']*)["']/gi).length;
    const signalen = uniek(matches(bron, /\b(RTG(?:DsEdge|Adaptief|AppMenu|Sprong|Gewicht|Metgezel|Edge\w*))\b/g));
    return {
      bestand, url, schermId: schermbron ? schermbron.id : null,
      titel: (schoon.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || null,
      groep: overig ? overig.groep : bestand.startsWith('public/apps/foundation/') ? 'Foundation' : bestand.startsWith('public/apps/') ? 'Apps en beheer' : bestand.startsWith('public/site/') || bestand === 'index.html' || bestand === 'explore/index.html' ? 'Publieke site' : 'Overig publiek',
      eigenaar: o, oordelen: oordeel, wereld: attr(schoon.match(/<(?:html|body)\b[^>]*data-rtg-world[^>]*>/i)?.[0] || '', 'data-rtg-world'),
      schermtypen: uniek(matches(schoon, /data-ds-schermtype=["']([^"']+)["']/g)),
      catalogus: catalogus.filter(x => kaal(x.url) === url),
      scripts, styles, ontbrekendeDirecteBronnen: direct.filter(f => !fs.existsSync(path.join(root, f))),
      ds: dsStand, volledigDs, inlineStijlattributen: inline,
      panelen: uniek(matches(schoon, /<(?:section|dialog|main|aside)\b[^>]*\bid=["']([^"']+)["']/gi)),
      edge: { signalen, actieMarkeringen: (bron.match(/data-ds-actie|data-rtg-edge-bar/g) || []).length, grens: 'Alleen bronvermeldingen in HTML en direct geladen scripts; geen bereikbaarheid- of autorisatiebewijs. Gedeelde injecties staan in de DS-laadgraaf.' },
      apiVermeldingenOpgeslagen: schermroutes.perScherm.filter(x => [bestand, ...eigenScripts].includes(x.bestand)),
      bewijs: { dsBrowsercontract: contract.bewijs[bestand] || contract.bewijs[sleutel] || null, appwerkt: bewijs, experience: exp, actueelDoorlopen: false },
      behandeling: overig ? overig.behandeling : o?.rol === 'alias' ? 'Alias behouden; bestemming/context toetsen' : oordeel.some(x => x.stand === 'open') ? 'Open consolidatieoordeel eerst behandelen' : !o && bestand.startsWith('public/apps/') ? 'Eigenaarschap eerst vaststellen' : volledigDs ? 'DS verfijnen; functionele en visuele acceptatie uitvoeren' : 'Migreren naar bestaande DS-compositie; taak en rechten behouden',
    };
  });
  process.stderr.write('Geïsoleerde router meten…\n');
  // De bestaande routekaart gebruikt zelf een tijdelijke datamap; nooit de live data.
  const env = { ...process.env, RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' };
  delete env.RTG_DATA_DIR; delete env.PORT;
  const router = JSON.parse(execFileSync(process.execPath, ['scripts/routekaart.js', '--json'], { cwd: root, env, encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024 }));
  const perGroep = {};
  for (const f of manifest) {
    const g = perGroep[f.groep] ||= { bestanden: 0, bytes: 0 }; g.bestanden++; g.bytes += f.bytes;
  }
  const publieke = paginas.filter(x => x.bestand.startsWith('public/') || x.bestand === 'index.html' || x.bestand === 'explore/index.html');
  return {
    soort: 'afgeleide onderzoeksbijlage; geen completion-register', gemetenOp: new Date().toISOString(),
    broninventaris: { ...schermbronnen.verantwoording, overigeHtml },
    commit: git(['rev-parse', 'HEAD']).trim(), branch: git(['branch', '--show-current']).trim(), werkboom: git(['status', '--short']),
    grens: ['Alle Git-gevolgde en niet-genegeerde lokale bestanden; geheime/runtime/genegeerde bestanden bewust buiten scope.', '100% bestandsdekking is geen 100% toestand-, functie-, visuele of beveiligingsdekking.', 'Panelen zijn letterlijke HTML-ids; dynamisch gemaakte schermen en toestanden vereisen runtime-taakproeven.', 'Bestaande bewijsregisters worden als historische bron gekopieerd, niet opnieuw als groen verklaard.', 'Routes zijn vers geregistreerd in een geïsoleerde server; niet alle routes zijn aangeroepen.', 'Geen productwijzigingen, consolidatiebesluiten, verwijderingen of deployment in deze ronde.'],
    telling: { bestanden: manifest.length, html: paginas.length, publiekeHtml: publieke.length, appsHtml: paginas.filter(p => p.bestand.startsWith('public/apps/')).length, dsGemigreerd: ds.gemigreerd.length, dsPaginas: Object.keys(ds.paginas).length, stijlblokken: Object.keys(ds.blokken).length, stijlbladen: Object.keys(ds.bladen).length, injecterendeScripts: Object.keys(ds.injectie).length, catalogus: catalogus.length, uniekeCatalogusPaden: uniek(catalogus.map(x => kaal(x.url))).length, capabilities: Object.keys(eigenaar.capabilities).length, openOordelen: eigenaar.oordelen.filter(x => x.stand === 'open').length, routerPaden: router.aantal, zonderEigenaarApps: paginas.filter(p => p.bestand.startsWith('public/apps/') && !p.eigenaar).length },
    aansluiting: { htmlBuitenDsMeting: paginas.filter(x => !ds.paginas[x.bestand]).map(x => x.bestand), eigenaarZonderBestand: Object.keys(eigenaar.schermen).filter(x => !html.includes('public/' + x)), catalogusZonderBestand: catalogus.filter(x => x.url.startsWith('/') && !html.includes('public' + kaal(x.url))), experienceZonderBestand: experience.screens.filter(x => !html.includes('public' + kaal(x.route))) },
    manifestHash: hash(JSON.stringify(manifest)), manifest, perGroep, paginas, catalogus,
    werelden: { MAPPEN: wereld.MAPPEN, LINKS: wereld.LINKS, OSAPPS: wereld.OSAPPS, TABS: wereld.TABS },
    ontwerp: ds, componentContract: contract, eigenaars: eigenaar, functieOverlap: functie,
    router, historischeBewijsBronnen: { appwerkt: { stempel: appwerkt.stempel, telling: appwerkt.telling }, experience: { candidateCommit: experience.candidateCommit, sourceHash: experience.sourceHash, summary: experience.summary, status: experience.status }, schermroutes: { stempel: schermroutes.stempel, grens: schermroutes.grens } },
  };
}
function rapport(r) {
  let s = '# RTG - volledige broninventaris voor premium migratie\n\n';
  s += `Gemeten: ${r.gemetenOp}. Branch: \`${r.branch}\`. Commit: \`${r.commit}\`, inclusief lokale wijzigingen.\n\n`;
  s += 'Dit is een reproduceerbare inventaris van de lokale checkout, niet van de live productieomgeving. Geen nieuwe waarheid naast SCHERMEIGENAAR, APPWERKT of het DS-contract. De JSON-bijlage bevat iedere bestandsvingerafdruk, schermrij, laadgraaf, catalogusregel, eigenaarsbesluit en geregistreerde serverroute.\n\n';
  s += '## Dekking en harde grenzen\n\n' + r.grens.map(x => '- ' + x).join('\n') + '\n\n';
  s += `Publieke fysieke schermbronnen: ${r.broninventaris.geselecteerd}, uit \`scripts/lib/schermbronnen.js\`. Daarnaast ${r.broninventaris.overigeHtml.length} HTML-bronnen buiten dat bereik, afzonderlijk ingedeeld als apppakket, ontwerpbron, historische foutopname of nog te onderzoeken bron. Apppakketten blijven productscope onder hun eigen sandbox en toelatingspoort. Iedere bron heeft een expliciete reden in de JSON-bijlage. Explore behoudt zijn canonieke route \`/explore/\`.\n\n`;
  s += tabel(['Doorsnede', 'Aantal'], Object.entries(r.telling));
  s += '\n## Codebasis\n\n' + tabel(['Map', 'Bestanden', 'Bytes'], Object.entries(r.perGroep).map(([k,v]) => [k,v.bestanden,v.bytes]));
  s += '\n## Wat de migratie moet oplossen\n\n';
  s += `- ${r.telling.dsGemigreerd} pagina’s voldoen aan de bestaande statische DS-migratiemeting; dat bewijst nog geen overeenkomst met de goedgekeurde concepten.\n`;
  s += `- ${r.telling.stijlblokken} HTML-bronnen bevatten stijlblokken. ${r.telling.injecterendeScripts} scripts hebben gemeten stijlinjecties. Niet blind verwijderen: eerst de werkelijke laadweg en taak bewijzen.\n`;
  s += `- ${r.telling.zonderEigenaarApps} HTML-bronnen onder apps hebben geen rij in SCHERMEIGENAAR. Dat kan een hulpscherm of pakket zijn; het is geen automatische opdracht tot verwijderen.\n`;
  s += '- Edge-signalen zijn geen bewijs dat alle schermacties via Edge werken. Per capability blijven actie, rol/tenant, bevestiging, resultaat, fout en hervatten te kwalificeren.\n';
  s += '- README bevat verouderde uitspraken over de voordeur en Node-versie. De actuele projectinstructie en serverbron gaan voor; documentatie moet bij de migratie worden gelijkgetrokken.\n\n';
  s += '## Bestaande consolidatiebesluiten - open\n\n' + tabel(['Schermen', 'Klasse', 'Eigenaar', 'Reden/vervolg'], r.eigenaars.oordelen.filter(x => x.stand === 'open').map(x => [x.schermen.join(', '),x.klasse,x.eigenaar,JSON.stringify(x)]));
  s += '\n## Aansluitverschillen - niets stil weggelaten\n\n';
  for (const [k,v] of Object.entries(r.aansluiting)) s += `### ${k} (${v.length})\n\n` + (v.length ? v.map(x => '- ' + (typeof x === 'string' ? x : JSON.stringify(x))).join('\n') : 'Geen.') + '\n\n';
  s += '## Elk HTML-scherm en iedere overige HTML-bron\n\nDS = de bestaande statische migratiemeting. Edge = letterlijke integratiesignalen, niet volledig bewezen bediening. Een ontbrekend type is niet op basis van de bestandsnaam verzonnen. Detailinformatie en gekoppelde historische bewijzen staan per bestand in de JSON-bijlage.\n\n';
  for (const groep of uniek(r.paginas.map(x => x.groep))) {
    s += `### ${groep}\n\n` + tabel(['Bestand', 'Titel', 'Eigenaar / capability', 'Type', 'DS', 'Edge-signalen', 'Aanpak'], r.paginas.filter(x => x.groep === groep).map(x => [x.bestand,x.titel,x.eigenaar ? `${x.eigenaar.rol}: ${x.eigenaar.capability || ''}` : 'Niet geregistreerd',x.schermtypen.join(', ') || 'Niet verklaard',x.volledigDs ? 'Ja' : 'Nee',x.edge.signalen.join(', ') || 'Geen directe vermelding',x.behandeling])) + '\n';
  }
  s += '## Centrale componenten\n\n' + r.componentContract.componenten.map(x => '- ' + x).join('\n') + '\n\n';
  s += '## Bewijsstand en vervolg\n\n';
  s += 'Geen scherm is in deze inventaris opnieuw visueel of interactief geaccepteerd. De historische APPWERKT-stand is ' + JSON.stringify(r.historischeBewijsBronnen.appwerkt) + '. Experience meldt ' + JSON.stringify(r.historischeBewijsBronnen.experience.status) + '. Deze verschillende meetlatten mogen niet als één kwaliteitsscore worden gepresenteerd.\n\n';
  s += 'Voor uitvoering: eerst open eigenaarschap en consolidatiegevallen beoordelen; dan gedeelde DS/Edge-referenties; vervolgens alle schermrijen per familie migreren. Per rij: rol/tenant, taaklus, Edge-pariteit, mobiel/desktop, lege/laad/fout/offline/verlopen/hersteltoestand, toegankelijkheid en prestaties bewijzen. Historische URL’s blijven behouden of krijgen een getoetste doorverwijzing. Schermen met zorg, minderjarigen, identiteit en geld behouden hun domeingrenzen.\n\n';
  s += '## Reproduceren\n\n`node scripts/premium-inventaris.js --schrijf`\n\nDe generator leest de huidige checkout en start uitsluitend de bestaande geïsoleerde routekaart. Uitvoer: dit rapport en `rtg-premium-inventaris.json`. SHA-256 van het bronmanifest: `' + r.manifestHash + '`. Genegeerde build-, runtime- en geheime bestanden zijn geen broninventaris; de inventaris meldt daarover geen volledigheid.\n';
  return s;
}
if (require.main === module) {
  const r = inventariseer();
  if (process.argv.includes('--schrijf')) {
    fs.writeFileSync(path.join(root, basis + '.json'), JSON.stringify(r, null, 2) + '\n');
    fs.writeFileSync(path.join(root, basis + '.md'), rapport(r));
  }
  console.log(JSON.stringify({ telling: r.telling, aansluiting: r.aansluiting }, null, 2));
}
module.exports = { inventariseer, rapport, lokaal, tabel, verwijderHtmlCommentaar };
