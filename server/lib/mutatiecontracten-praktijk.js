'use strict';
const CONTRACTEN = {};
for (const pad of ['ondernemen', 'ondernemen/scenario']) CONTRACTEN['POST /api/bedrijf/' + pad] = {
  mutatieId: 'bedrijf.' + pad.replaceAll('/', '.'), herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: 'NOT_APPLICABLE',
  nagekeken: 'Alleen lezen en rekenen in de actuele werkruimte. Klant- en projectrechten; geldvelden en scenario vragen geldrecht. Geen generieke antwoordcache.',
  bewijs: { op: '2026-12-12', gemeten: 'test/ondernemen.test.js en test/ondernemen-http.test.js: scope, financiële afscherming, bronversies en ongewijzigde brongegevens.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-12' }
};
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
for (const pad of ['beeld', 'wijzig']) CONTRACTEN['POST /api/bedrijf/overdracht/' + pad] = {
  mutatieId: 'bedrijf.overdracht.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'beeld' ? 'NOT_APPLICABLE' : 'PROTECTED',
  nagekeken: 'Persoonlijke actuele projectrechten. Voorstellen vraagt mens en kennis; aanvaarden alleen door de vervanger. Canonieke taak, kennisversie, dagelijkse rolcontrole, bronafdruk en duurzame actorbon. Geen bevoegdheidstoekenning.',
  bewijs: { op: '2026-12-12', gemeten: 'test/werk-overdracht.test.js en test/werk-overdracht-http.test.js: naamambiguiteit, rolvensters, bronwijziging, acceptatie, herhaling, herstart en intrekking.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-12' }
};
CONTRACTEN['POST /api/bedrijf/praktijk/stap'].nagekeken += ' Budget en meerwerk vragen persoonlijke financiële goedkeuring, huidige kostenbron en opdrachtversie; acceptatie behoudt de oorspronkelijke afspraak.';
CONTRACTEN['POST /api/bedrijf/praktijk/stap'].bewijs = { op: '2026-12-12',
  gemeten: 'test/praktijk-aanpassing.test.js en test/praktijk-aanpassing-http.test.js: kosten zonder dubbeltelling, gewijzigde bron, oude schrijver, herhaling, herstart en ingetrokken financiële rechten; bestaande praktijkproeven blijven van toepassing.' };
for (const pad of ['financien', 'kassaldo']) CONTRACTEN['POST /api/bedrijf/ondernemen/' + pad] = {
  mutatieId: 'bedrijf.ondernemen.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'kassaldo' ? 'PROTECTED' : 'NOT_APPLICABLE',
  nagekeken: 'Persoonlijk financieel recht en de actuele gekoppelde entiteitseigenaar. Saldo schrijft via Onderneming, met duurzame actor- en ondernemingsgebonden herhaling. Geen bankbetaling.',
  bewijs: { op: '2026-12-12', gemeten: 'test/ondernemen-financien.test.js en test/ondernemen-factuur-http.test.js: ontbrekende bron, weekgrenzen, canoniek saldo, herhaling en ingetrokken rechten.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-12' }
};
for (const pad of ['voorbeeld', 'boek', 'beeld', 'pdf', 'afwikkelen']) CONTRACTEN['POST /api/bedrijf/ondernemen/factuur/' + pad] = {
  mutatieId: 'bedrijf.ondernemen.factuur.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: ['boek', 'afwikkelen'].includes(pad) ? 'PROTECTED' : 'NOT_APPLICABLE',
  nagekeken: 'Persoonlijke actuele rollen, gekoppelde entiteitseigenaar en bronversie. Boeken gebruikt canonieke facturatie en dezelfde duurzame opdrachtbon. Geen automatische verzending.',
  bewijs: { op: '2026-12-12', gemeten: 'test/ondernemen-factuur.test.js en test/ondernemen-factuur-http.test.js: bron, bedrag, herhaling, intrekking en canonieke factuur; test/factuur-afwikkeling.test.js: deelontvangst, betwisting en tegenboeking.' },
  afgetekend: { door: 'Codex: implementatie en geautomatiseerde controle, geen productie-goedkeuring', op: '2026-12-12' }
};

for (const pad of ['beeld', 'schrijf', 'wijzig']) CONTRACTEN['POST /api/bedrijf/uren/' + pad] = {
  mutatieId: 'bedrijf.uren.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'beeld' ? 'NOT_APPLICABLE' : 'PROTECTED',
  nagekeken: 'Persoonlijke actuele projectrechten; actor, datum, versie en duurzame bon. Goedkeurder verschilt van schrijver; correcties bewaren historie.',
  bewijs: { op: '2026-12-12', gemeten: 'test/taak-uren.test.js en test/taak-uren-http.test.js: daglimiet, correcties, goedkeuring en herhaling.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-12' }
};

for (const pad of ['voorbeeld', 'verstuur']) CONTRACTEN['POST /api/bedrijf/ondernemen/factuur/herinnering/' + pad] = {
  mutatieId: 'bedrijf.ondernemen.herinnering.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'verstuur' ? 'PROTECTED' : 'NOT_APPLICABLE',
  nagekeken: 'Persoonlijk RTG-account is hetzelfde werkruimtelid; actuele financiële rechten en entiteitseigenaar vóór herhaling. Versie bindt schuld, dag, contact en tekst. Canonieke interne RTMail-ontvangst, factuurverwijzing en actorbon staan duurzaam samen.',
  bewijs: { op: '2026-12-12', gemeten: 'test/factuur-herinnering.test.js, test/rtmail-eenmaal.test.js en test/ondernemen-herinnering-http.test.js: actuele schuld, bronwijziging, gelijktijdigheid, herstart, dubbele post en intrekking.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-12' }
};
for (const pad of ['beeld', 'zet']) CONTRACTEN['POST /api/bedrijf/klant/contacten/' + pad] = {
  mutatieId: 'bedrijf.klant.contacten.' + pad, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' }, stand: pad === 'zet' ? 'PROTECTED' : 'NOT_APPLICABLE',
  nagekeken: 'Huidige klantrechten vóór herhaalbon, versie van de oorspronkelijke contactlijst en duurzame actorbon. De bestaande klant blijft de enige relatiebron.',
  bewijs: { op: '2026-12-12', gemeten: 'test/klant-contacten-http.test.js: nieuwe bewerking, versieconflict, invoergrenzen, twee herstarts en ingetrokken klantrechten.' },
  afgetekend: { door: 'Codex: codecontrole en geautomatiseerde tests, geen productie-goedkeuring', op: '2026-12-12' }
};

Object.assign(CONTRACTEN, require('./mutatiecontracten-uitgave').CONTRACTEN);
