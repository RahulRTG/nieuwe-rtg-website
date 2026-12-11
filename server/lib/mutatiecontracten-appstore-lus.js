'use strict';

/* Eigen bron, besloten distributie en productfeedback. De gedeelde kern wordt
   beproefd in appstore-prive-lus.test.js; de twee identiteitsdeuren in
   appstore-persoon.test.js en appstore-prive.e2e.js. Revisies zijn een
   toestandscontrole, geen stille herhaling van een opgeslagen antwoord. */
const OP = '2026-12-11';
const CONTRACTEN = {};
const bewijs = { op: OP, gemeten: 'test/appstore-prive-lus.test.js, test/appstore-persoon.test.js en test/appstore-prive.e2e.js: eigen bron, revisieconflict, intrekken, isolatie en melding tot bevestiging; lokale proef met testidentiteiten en testscanner, geen productieproef' };
function zet(pad, klasse, stand, waarom, lezen = false) {
  CONTRACTEN['POST ' + pad] = {
    mutatieId: pad.slice(5).replace(/\//g, '.'), herkomst: 'mens',
    semantiek: { klasse }, toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'sleutel', uitleg: 'Uitgever uit sessie en tenantregister, of de eigen ledenidentiteit; toegang en objecteigendom worden in de kern getoetst.' },
    stand, waarom, bewijs,
    afgetekend: { door: 'Codex; code gelezen en lokale proeven uitgevoerd, niet door een mens nagelezen', op: OP },
    ...(lezen ? { nagekeken: 'Alleen de eigen projectie uit App Store-state en bij bronexport integriteitsgecontroleerde bestanden; geen schrijfweg, bericht of geldbeweging.' } : {})
  };
}
for (const deur of ['persoon', 'uitgever']) {
  const p = '/api/appstore/' + deur;
  for (const staart of ['/project/lees', '/toegang', '/feedback']) zet(p + staart, 'idempotent', 'NOT_APPLICABLE', 'Alleen lezen.', true);
  zet(p + '/project/bewaar', 'nietHerhaalbaar', 'INTENTIONALLY_NON_IDEMPOTENT', 'Elke geldige revisie schrijft een nieuw concept. Een verouderde revisie krijgt 409; haal de actuele bron op.');
  zet(p + '/project/wis', 'idempotent', 'PROTECTED', 'Een verdwenen concept blijft verdwenen; een bestaande afwijkende revisie wordt geweigerd.');
  zet(p + '/toegang/uitnodigen', 'nietHerhaalbaar', 'INTENTIONALLY_NON_IDEMPOTENT', 'Een nieuwe uitnodiging heeft eigen eenmalige code, vervaltijd en intrekrecht. De code is alleen bij creatie zichtbaar.');
  zet(p + '/toegang/intrekken', 'idempotent', 'PROTECTED', 'Een ingetrokken uitnodiging krijgt geen tweede gebeurtenis.');
  zet(p + '/feedback/antwoord', 'nietHerhaalbaar', 'INTENTIONALLY_NON_IDEMPOTENT', 'Een nieuwe reactie verhoogt de revisie; dezelfde oude revisie geeft 409.');
}
zet('/api/appstore/toegang/aanvaard', 'idempotent', 'PROTECTED', 'Dezelfde uitnodiging blijft aan dezelfde actor gebonden; een andere actor krijgt 404.');
zet('/api/appstore/eigen-inhoud', 'idempotent', 'NOT_APPLICABLE', 'Alleen eigen appinhoud, berichten en meldingen; geen gedeelde of andermans potjes.', true);
zet('/api/appstore/feedback', 'idempotent', 'NOT_APPLICABLE', 'Uitsluitend de eigen meldingen lezen.', true);
zet('/api/appstore/feedback/meld', 'sleutelVereist', 'PROTECTED', 'De verzoeksleutel is aan actor, app en inhoud gebonden; ander bericht met dezelfde sleutel geeft 409.');
zet('/api/appstore/feedback/terug', 'nietHerhaalbaar', 'INTENTIONALLY_NON_IDEMPOTENT', 'Bevestigen of heropenen op de gelezen revisie; achterhaalde revisie geeft 409.');
zet('/api/appstore/feedback/hulp', 'idempotent', 'PROTECTED', 'De productmelding bewaart de Service-verwijzing; nogmaals hulp vragen geeft dezelfde zaak terug.');
module.exports = { CONTRACTEN };
