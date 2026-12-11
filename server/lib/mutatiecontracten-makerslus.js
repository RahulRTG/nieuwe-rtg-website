/* Makerslus: de bedoeling is afgelezen aan de handlers en kern, nooit aan een
   routenaam. Ontvangst en mutatie delen opslag; uitvoer is geen externe plaatsing.
   De aftekening is een agentreview en uitdrukkelijk geen menselijke keuring. */
'use strict';
const OP = '2026-12-11';
const afgetekend = { door: 'Codex, bronreview en gerichte makersproeven; niet door een mens nagelezen', op: OP };
const ZAAK = { klasse: 'AUTHENTICATED', deur: 'supplierAuth; schrijven en export vragen managerOnly; dossier controleert deelnemers' };
const LID = { klasse: 'AUTHENTICATED', deur: 'auth; eigen geauthenticeerd account en eigen member_state' };
const CONTRACTEN = {};
function zet(pad, naam, toegang, stand, gemeten, nagekeken) {
  CONTRACTEN['POST ' + pad] = { mutatieId: naam, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
    toegang, stand, bewijs: { gemeten, op: OP }, nagekeken, afgetekend };
}
for (const actie of ['dossier', 'afschrift']) zet('/api/supplier/samenwerking/' + actie,
  'samenwerking.' + actie, ZAAK, 'NOT_APPLICABLE',
  'test/samenwerking-uitvoering.test.js: beide lezers herhaald; domeintoestand bytegelijk. test/samenwerking-keten.test.js: vreemde zaak krijgt 404.',
  'De handler leest alleen via dossier/afschrift. Geen save, bestand, verzending of gebruiksteller; de factuur is een levende leesverwijzing.');
zet('/api/supplier/samenwerking/uitvoering', 'samenwerking.uitvoering', ZAAK, 'PROTECTED',
  'test/samenwerking-uitvoering.test.js: dezelfde actor/sleutel/invoer eenmaal, conflict geweigerd. test/samenwerking-keten.test.js: echte factuur na procesherstart herhaald zonder tweede factuur.',
  'Sleutel, actor, inhoudhash en revisie zitten met afspraak, oplevering en factuurreferentie in de duurzame bundel. Geld verplaatsen en extern publiceren bestaan hier niet.');
for (const [prefix, naam, toegang] of [
  ['/api/supplier/creator/', 'creator.zaak', ZAAK], ['/api/creator/', 'creator.lid', LID]
]) {
  for (const actie of ['doel', 'proef', 'waarneming', 'evaluatie']) zet(prefix + actie, naam + '.' + actie,
    toegang, 'PROTECTED', 'test/creator-groei.test.js en test/creator-lid.test.js: actorcontrole, ontvangstherhaling, payloadconflict, versieconflict en geweigerde opslag. Alleen eigen werk.',
    'Gedeelde groeikern bewaart append-only revisies en ontvangst samen; leden gebruiken conditionele member_state-opslag, zaken de duurzame bundel. Geen scores over personen of automatische externe acties.');
  zet(prefix + 'export', naam + '.export', toegang, 'NOT_APPLICABLE',
    'test/creator-routes.test.js en test/creator-lid.test.js: herhaald lezen en exporteren verandert geen bronopslag. Tijdstip is projectie, geen opslag.',
    'exportGroei kopieert bestaande rijen; geen save, bestand of teller. De zaak voegt alleen de eigen profielprojectie toe.');
}
zet('/api/creator/overzicht', 'creator.lid.overzicht', LID, 'NOT_APPLICABLE',
  'test/creator-lid.test.js: herhaald lezen van een lege en gevulde werkruimte verandert geen member_state; geen supplier wordt aangemaakt.',
  'De ledenroute haalt alleen het eigen account en member_state op. Een lege werkruimte blijft een projectie tot de eerste schrijfactie.');
module.exports = { CONTRACTEN };
