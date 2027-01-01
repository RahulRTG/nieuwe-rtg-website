/* De mutatiecontracten van de toestemming voor gezondheidsgegevens en de
   bewaartermijn van een gezin (5 oktober 2026, DPIA-GEZIN.md).

   - De gezinstoestemming hangt aan het gezin uit het lijf (`code`, plus een
     gezinssessie die bij dat gezin hoort): OBJECT_SCOPED. Geven is een stand
     zetten (de eerste datum blijft staan), intrekken wist wat er is; een
     tweede oproep doet dus niets meer.
   - De dagboektoestemming van wie 16 of ouder is: idem, op het eigen profiel.
   - De wisronde van de gezinnen is met opzet geen idempotente handeling maar
     een ronde, net als /api/techniek/bewaren/veeg: hij rekent elke keer opnieuw
     na wat rijp is. Een tweede ronde vindt het gewiste niet meer terug. */
'use strict';
const OP = '2026-10-05';
const AF = (bron) => ({ door: 'Claude, op grond van ' + bron + '; niet door een mens nagelezen', op: OP });
const gezin = { klasse: 'OBJECT_SCOPED', objectVeld: 'code' };

const CONTRACTEN = {
  'POST /api/foundation/gezin/toestemming/gezondheid': {
    mutatieId: 'foundation.gezin.toestemming.gezondheid', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: gezin, stand: 'PROTECTED',
    bewijs: { gemeten: 'test/gezondheidstoestemming.test.js toets 3 en 5 (' + OP + '): twee keer geven gaf twee keer ' +
      'hetzelfde antwoord, twee keer intrekken met WIS gaf twee keer 200 met toestemming: false.', op: OP },
    afgetekend: AF('test/gezondheidstoestemming.test.js')
  },
  'POST /api/rtf/welzijn/toestemming': {
    mutatieId: 'welzijn.dagboek.toestemming', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' }, toegang: gezin, stand: 'PROTECTED',
    bewijs: { gemeten: 'test/gezondheidstoestemming.test.js toets 4 (' + OP + '): twee keer geven gaf twee keer ' +
      'hetzelfde antwoord.', op: OP },
    afgetekend: AF('test/gezondheidstoestemming.test.js')
  },
  'POST /api/techniek/bewaren/gezinnen': {
    mutatieId: 'foundation.gezin.bewaren.veeg', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' }, toegang: { klasse: 'AUTHENTICATED', deur: 'techAuth + eigenaarAlleen' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Een wisronde rekent bij elke oproep opnieuw na welke gezinnen aangekondigd, oud genoeg en nog steeds ' +
      'ongebruikt zijn (foundation/gezinbewaren.js). Een afgespeeld antwoord zou "2 gewist" melden over een ronde die ' +
      'niets heeft gedaan. Zonder bevestig WIS is het een proef die niets verandert.',
    bewijs: { gemeten: 'test/gezinbewaren.test.js B3 (' + OP + '): twee proefrondes gaven hetzelfde getal en wisten ' +
      'niets; de WIS-ronde wiste de twee aangekondigde gezinnen en liet het gebruikte staan.', op: OP },
    afgetekend: AF('test/gezinbewaren.test.js')
  }
};

// Eigen Steun vereist doelgebonden eigen authenticatie. Gewone en door een
// ouder uitgegeven gezinssessies blijven gesloten voor deze vier routes.
for (const actie of ['historie', 'toestemming', 'bewaar', 'import']) {
  CONTRACTEN['POST /api/rtf/welzijn/steun/' + actie] = {
    mutatieId: 'welzijn.steun.' + actie, herkomst: 'mens',
    semantiek: { klasse: actie === 'historie' ? 'idempotent' : 'sleutelVereist' },
    toegang: gezin, stand: actie === 'historie' ? 'NOT_APPLICABLE' : 'PROTECTED',
    ...(actie === 'historie' ? { nagekeken: 'Codex las routes/welzijn.js en de Steun-eigenaren: ' +
      'actuele account-, gezins- en credentialcontrole gevolgd door zuivere decryptie/projectie. ' +
      'test/gezin-eigen-authenticatie.test.js vergelijkt de volledige bron voor en na historie; geen externe schrijver.' } : {}),
    bewijs: { op: '2026-12-16', gemeten: 'test/gezin-eigen-authenticatie.test.js: echte accountkluis, ' +
      'passkey en COW-routeketen; herhaalde toestemming, bewaren, import en intrekken houden dezelfde bron en ontvangst. ' +
      'Inhoudsconflict geeft 409, oude import herstelt geen gewiste historie. ' +
      'test/welzijn-steun.test.js bewijst domeinrevisies en drie antwoordcaches. Geen volledige HTTP/PG-kwalificatie.' },
    afgetekend: { door: 'Codex: bronreview en gerichte proeven; geen menselijke vrijgave', op: '2026-12-16' }
  };
}
CONTRACTEN['POST /api/rtf/welzijn/steun/ouderstatus'] = {
  mutatieId: 'welzijn.steun.ouderstatus', herkomst: 'mens',
  semantiek: { klasse: 'idempotent' }, toegang: gezin, stand: 'NOT_APPLICABLE',
  nagekeken: 'Codex las routes/welzijn.js, welzijn-steun.js en welzijn-steun-opslag.js: ' +
    'uitsluitend actuele bron lezen en toestemming projecteren, geen historie of externe schrijver. ' +
    'De echte db.data-proxyproef controleert dat de lezing niets muteert.',
  bewijs: { op: '2026-12-16', gemeten: 'test/welzijn-steun.test.js: ouders zien alleen toestemming; ' +
    'beschadigde historie wordt niet gelezen; echte db.data-proxy blijft gelijk. ' +
    'Alle drie antwoordcaches worden gepasseerd.' },
  afgetekend: { door: 'Codex: bronreview en gerichte proeven; geen menselijke vrijgave', op: '2026-12-16' }
};
CONTRACTEN['POST /api/rtf/welzijn/steun/oudertoestemming'] = {
  mutatieId: 'welzijn.steun.oudertoestemming', herkomst: 'mens',
  semantiek: { klasse: 'sleutelVereist' }, toegang: gezin, stand: 'PROTECTED',
  bewijs: { op: '2026-12-16', gemeten: 'test/welzijn-steun.test.js: herhaling na onbevestigde opslag ' +
    'geeft dezelfde ontvangst, gewijzigde inhoud conflicteert, oude intrekking wist geen nieuwe historie. ' +
    'Actuele gezinsrol en revisie worden opnieuw gecontroleerd onder het collectieslot; opslagfout rolt terug. ' +
    'Gerichte routeproeven, geen volledige HTTP/PG-kwalificatie.' },
  afgetekend: { door: 'Codex: bronreview en gerichte proeven; geen menselijke vrijgave', op: '2026-12-16' }
};
// Sociale naamdeling: uitsluitend ciphertext, bestaande naamlaag en actuele
// contact- en toestelgrenzen. Deze classificatie is geen productievrijgave.
for (const actie of ['bereid', 'activeer', 'lees', 'intrek']) {
  const lezen = actie === 'lees', bereiden = actie === 'bereid';
  CONTRACTEN['POST /api/member/naam/delen/' + actie] = {
    mutatieId: 'identiteit.socialeNaam.' + actie, herkomst: 'mens',
    semantiek: { klasse: lezen || actie === 'intrek' ? 'idempotent' : bereiden ? 'nietHerhaalbaar' : 'sleutelVereist' },
    toegang: { klasse: 'AUTHENTICATED', deur: 'Eigen account, actuele sessie en verplicht toestelbezitsbewijs' },
    stand: lezen ? 'NOT_APPLICABLE' : bereiden ? 'INTENTIONALLY_NON_IDEMPOTENT' : 'PROTECTED',
    ...(bereiden ? { waarom: 'Iedere expliciete voorbereiding geeft een nieuw kort venster; geen naamvrijgave. Maximaal 500 vensters per afzender; aflopende voorbereidingen worden verwijderd.' } : {}),
    ...(lezen ? { nagekeken: 'Alleen de actuele toestelenvelopes van geldige naamtoestemmingen; geen externe schrijver of ontsleuteling. De collectiepoort bevestigt de actuele opslaggrens.' } : {}),
    bewijs: { op: '2026-12-31', gemeten: 'test/naamdeling-http.test.js, test/naamdeling.test.js en test/naamdeling.pg.test.js: ' +
      'ontvangst alleen voor geautoriseerde contacttoestellen, intrekking verwijdert envelopes, activatie-CAS weigert herhaling, ' +
      'twee Node-processen respecteren gelijktijdige intrekking. Geen generieke antwoordcache of platformbrede vrijgave.' },
    afgetekend: { door: 'Codex: bronreview en gerichte functionele proeven, geen onafhankelijke vrijgave', op: '2026-12-31' }
  };
}

module.exports = { CONTRACTEN };
