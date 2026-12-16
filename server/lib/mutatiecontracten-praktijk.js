'use strict';
const CONTRACTEN = {};
const paden = ['beeld', 'inrichten', 'aanbod', 'vraag', 'stap', 'delen', 'leverancier', 'betaalverzoek'];
for (const pad of paden) CONTRACTEN['POST /api/bedrijf/praktijk/' + pad] = {
  mutatieId: 'bedrijf.praktijk.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' },
  stand: pad === 'beeld' ? 'NOT_APPLICABLE' : 'PROTECTED',
  nagekeken: 'Werkruimtepoort en klanten/projectrechten. Schrijven controleert versie en duurzame herhaalsleutel; delen bewaart geen kaal geheim.',
  bewijs: { op: '2026-10-01', gemeten: 'test/praktijk.test.js: vijf werkprofielen en bronobjecten. test/praktijk-http.test.js en test/praktijk-transacties-http.test.js: echte routes, rechten, herhaling, leverancier en betalen.' },
  afgetekend: { door: 'Codex: implementatie en geautomatiseerde controle, geen menselijke UX-goedkeuring', op: '2026-10-01' }
};
for (const pad of ['beeld', 'besluit']) CONTRACTEN['POST /api/werk-gast/' + pad] = {
  mutatieId: 'werk.gast.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'sleutel' },
  stand: pad === 'beeld' ? 'NOT_APPLICABLE' : 'PROTECTED',
  nagekeken: 'Actueel, hash-only, tijdelijk en intrekbaar geheim voor precies één voorstel. Geen generieke antwoordcache. Akkoord vraagt de actuele versie en kan slechts eenmaal.',
  bewijs: { op: '2026-09-30', gemeten: 'test/praktijk-http.test.js: onbekende, verlopen en ingetrokken link, akkoord en dubbele beslissing.' },
  afgetekend: { door: 'Codex: implementatie en geautomatiseerde controle, geen menselijke UX-goedkeuring', op: '2026-09-30' }
};
for (const [pad,leest] of [['/api/werk-leverancier/beeld',true],['/api/werk-leverancier/besluit',false],
  ['/api/werk-gast/betaling/start',false],['/api/werk-gast/betaling/status',false]]) CONTRACTEN['POST '+pad] = {
  mutatieId:pad.slice(5).replaceAll('/','.'), herkomst:'mens', semantiek:{klasse:'idempotent'},
  toegang:{klasse:'OBJECT_SCOPED',objectVeld:'sleutel'},stand:leest?'NOT_APPLICABLE':'PROTECTED',
  nagekeken:'Actuele tijdelijke hash-only capability, tenant en uitgeversrechten; leveranciersbesluit versiegebonden eenmalig. Betaling gebruikt uitsluitend serverbedrag, ingestelde ontvanger en dezelfde duurzame betaalwaarheid. Geen generieke antwoordcache.',
  bewijs:{op:'2026-10-01',gemeten:'test/praktijk-transacties-http.test.js: echte routes, scope, dubbele beslissing, harde herstart, betaalstatus uitsluitend uit lokale providerfixture.'},
  afgetekend:{door:'Codex: implementatie en geautomatiseerde controle, geen menselijke UX-goedkeuring',op:'2026-10-01'}
};
CONTRACTEN['POST /api/bedrijf/ondernemen/grootboek/beeld'] = {
  mutatieId:'bedrijf.ondernemen.grootboek.beeld', herkomst:'mens',
  semantiek:{klasse:'idempotent'}, toegang:{klasse:'OBJECT_SCOPED',objectVeld:'werkruimte'},
  stand:'NOT_APPLICABLE',
  nagekeken:'Codex las ondernemen-grootboek, ondernemen-eigenaar en de grootboeklezers: ' +
    'acht broncollecties worden ververst, actuele persoonlijke geldrechten en de entiteitsketen gecontroleerd. ' +
    'Alleen projectie; geen financiele writer gemonteerd of externe dienst aangeroepen.',
  bewijs:{op:'2026-12-16',gemeten:'test/ondernemen-grootboek-lezen.test.js: werkelijke domeinmontage ' +
    'met bevroren brondata en verboden save slaagt; herhaalde lezingen tonen gewijzigde bronnen en rechten. ' +
    'Alle drie antwoordcaches gepasseerd. Gerichte routeproef; geen volledige HTTP/PG-keten.'},
  afgetekend:{door:'Codex: bronreview en gerichte proeven; geen menselijke vrijgave',op:'2026-12-16'}
};
for (const pad of ['/api/bedrijf/ondernemen', '/api/bedrijf/ondernemen/scenario']) CONTRACTEN['POST ' + pad] = {
  mutatieId: pad.slice(5).replaceAll('/', '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'NOT_APPLICABLE',
  nagekeken: 'Bestaande werkruimtepoort en klant/projectrechten. Geldvelden en scenario vereisen geldrecht; scenario controleert de bronversie. Alleen bronprojectie, geen opslag of externe betaling.',
  bewijs: { op: '2026-12-16', gemeten: 'test/ondernemen.test.js en test/ondernemen-http.test.js: bronlezing, rechten, bedragen, scenario en herstart.' },
  afgetekend: { door: 'Codex: bronreview en gerichte proeven; geen menselijke vrijgave', op: '2026-12-16' }
};
Object.assign(CONTRACTEN, require('./mutatiecontracten-uitgave').CONTRACTEN);
module.exports = { CONTRACTEN };
