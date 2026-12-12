'use strict';

/* Bevestiging van gedeelde inhoud en de onafhankelijke moderatielus. */
const CONTRACTEN = {};
const op = '2026-12-11';
function zet(pad, klasse, lezen, uitleg, kantoor = false) {
  CONTRACTEN['POST ' + pad] = {
    mutatieId: pad.slice(5).replace(/\//g, '.'), herkomst: 'mens', semantiek: { klasse },
    toegang: { klasse: kantoor ? 'AUTHENTICATED' : 'OBJECT_SCOPED', ...(kantoor ? {} : { objectVeld: 'sleutel' }),
      uitleg: kantoor ? 'Bestaande kantoorpoort met eigen persoonsinlog; eigen werk en eigen bezwaar aftekenen weigert de kern.' : 'Actor uit de sessie, uitgever uit bestaande tenantbinding; leden lezen en wissen alleen eigen inhoud, publicatie hercontroleert app, versie en toestemming.' },
    stand: lezen ? 'NOT_APPLICABLE' : klasse === 'nietHerhaalbaar' ? 'INTENTIONALLY_NON_IDEMPOTENT' : 'PROTECTED',
    waarom: uitleg,
    bewijs: { op, gemeten: 'test/appstore-samen.test.js, test/appstore-media.test.js, test/appstore-media-opslag.test.js en test/appstore-samen.e2e.js: expliciete bevestiging, isolatie, private zichtbaarheid, moderatie, onafhankelijk bezwaar, SQL-reservering, procescrash, opslagfouten, export en wissen; lokale fixtures, geen productievrijgave' },
    afgetekend: { door: 'Codex; code en lokale proeven, geen menselijke aftekening', op },
    ...(lezen ? { nagekeken: 'Projectie uit de eigen appgegevens; geen inhoud delen of extern effect.' } : {})
  };
}
zet('/api/appstore/samen/publiceer', 'idempotent', false, 'Het onveranderlijke voorstel hoort bij actor, app, versie, verlening en vervaltijd. Herhalen vindt dezelfde bijdrage; een gewiste bijdrage herleeft niet.');
zet('/api/appstore/samen/annuleer', 'idempotent', false, 'Alleen het eigen nog niet gepubliceerde voorstel vervalt; herhalen maakt niets.');
zet('/api/appstore/samen/mijn', 'idempotent', true, 'Alleen de eigen bijdragen, voorstellen, meldingen en blokkades, ook na stoppen.');
zet('/api/appstore/samen/wis', 'idempotent', false, 'Alleen eigen inhoud; een gewiste bijdrage blijft leeg.');
zet('/api/appstore/samen/bezwaar', 'nietHerhaalbaar', false, 'Bezwaar vraagt de gelezen besluitrevisie; een andere inhoud of verouderde revisie wordt geweigerd.');
for (const deur of ['persoon', 'uitgever', 'kantoor']) {
  zet('/api/appstore/' + deur + '/samen', 'idempotent', true, 'Lezen binnen de bestaande uitgevers- of kantoorbevoegdheid.', deur === 'kantoor');
  zet('/api/appstore/' + deur + '/samen/besluit', 'nietHerhaalbaar', false, 'Besluiten op de gelezen revisie; dezelfde mens beoordeelt het eigen bezwaar niet.', deur === 'kantoor');
}
zet('/api/appstore/media/lees', 'idempotent', true, 'Alleen de eigenaar kan een eigen foto na stoppen exporteren.');
zet('/api/appstore/media/wis', 'idempotent', false, 'Direct onleesbaar; wisontvangst volgt pas na gecontroleerde verwijdering van opslag en cache.');
for (const deur of ['persoon', 'uitgever', 'kantoor']) zet('/api/appstore/' + deur + '/samen/media', 'idempotent', true, 'Alleen media uit bijdragen binnen de bestaande moderatiebevoegdheid.', deur === 'kantoor');
module.exports = { CONTRACTEN };
