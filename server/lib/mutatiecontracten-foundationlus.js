'use strict';
/* De lussen van de RTFoundation (december 2026). Elke stap leest eerst de stand van de
   bron: een tweede tik geeft hetzelfde beeld terug of een 4xx, en verandert niets. */
const OP = '2026-12-30';
const AF = { door: 'Claude (lussen Foundation), kern, routes en toetsen gelezen en beproefd; niet door een mens nagelezen', op: OP };
const stap = (id, deur, veld, gemeten) => ({
  mutatieId: id, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'OBJECT_SCOPED', deur, objectVeld: veld, uitleg: 'het object moet bij deze sessie of dit gezag horen; anders 403 of 404' },
  stand: 'PROTECTED', bewijs: { gemeten, op: OP }, afgetekend: AF });
const lees = (id, deur, wat, gemeten) => ({
  mutatieId: id, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', deur }, stand: 'NOT_APPLICABLE', nagekeken: wat, bewijs: { gemeten, op: OP }, afgetekend: AF });

const ACHTTIEN = 'test/lus-achttien.test.js: de overgang via de echte routes, dubbele keuze, verkeerde mens, ouder en jongvolwassene vertrekken';
const HULP = 'test/lus-achttien-hulp.test.js: vragen, weigeren, vrijgeven, journaal en overgang via de echte routes, elke stap twee keer';
const VRIJWILLIGER = 'test/lus-vrijwilliger.test.js: aanmelden, besluit, uren, stoppen, verloop en wissen via de echte routes, elke stap twee keer';
const JONG = 'test/lus-vrijwilliger-jong.test.js: vragen, toestemming, licht werk, intrekken en vervallen via de echte routes, elke stap twee keer';
const OPVANG = 'test/lus-opvang.test.js: aanvragen, weigeren, toezeggen, terugnemen, afronden en verloop via de echte routes, elke stap twee keer';
const GIFTPLAN = 'test/lus-giftplan.test.js: vastleggen, weigeren, stoppen en verloop via de echte routes, elk twee keer';
const WINKEL = 'test/lus-foundationmeldingen.test.js: kopen, klaarleggen, annuleren en terugbetalen via de echte routes, elk twee keer, met het saldo erbij';
const NETWERK = 'test/rtfos-netwerk.test.js: voorstellen en beslissen via de echte routes; de tweede tik geeft 409 en laat één voorstel en één besluit staan';
const CONTRACTEN = {
  'POST /api/rtfos/blauwdruk/verbetering': stap('foundation.blauwdruk.verbetering', 'officeAuth', 'projectId', NETWERK),
  'POST /api/rtfos/blauwdruk/verbetering/besluit': stap('foundation.blauwdruk.verbetering.besluit', 'officeAuth', 'verbetering', NETWERK),
  'POST /api/rtf/eigen-ingang/uitnodig': {
    mutatieId: 'foundation.ingang.uitnodigen', herkomst: 'mens', semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: { klasse: 'OBJECT_SCOPED', deur: 'auth', objectVeld: 'profielId', uitleg: 'alleen een profiel uit het gezin van dit account; anders 404' },
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'Elke oproep maakt een nieuwe eenmalige link en sluit de vorige; een herhaald geheim uit een cache mag niet bestaan.',
    bewijs: { gemeten: ACHTTIEN, op: OP }, afgetekend: AF },
  'POST /api/rtf/eigen-ingang/bekijk': lees('foundation.ingang.bekijken', 'auth', 'achttien.bekijk telt alleen wat er staat; geen save()', ACHTTIEN),
  'POST /api/foundation/school/kosten/betaler': stap('foundation.school.betaler', 'auth', 'code', 'test/lus-schoolkosten.test.js: stoppen, terugdraaien, vreemde en dubbele tik via de echte routes'),
  'POST /api/rtf/eigen-ingang/hulp': stap('foundation.ingang.hulp', 'auth', 'kenmerk', HULP),
  'POST /api/rtf/eigen-ingang/bezwaar': stap('foundation.ingang.bezwaar', 'auth', 'id', 'test/lus-achttien-datum.test.js: bezwaar van de ouder en van een vreemde, twee keer, via de echte routes'),
  'POST /api/office/balie/ingang': lees('office.balie.ingang', 'balieAuth', 'achttien.hulp.rij leest de open vragen; geen save()', HULP),
  'POST /api/office/balie/ingang/beslis': stap('office.balie.ingang.beslis', 'balieAuth', 'id', HULP),
  'POST /api/rtf/eigen-ingang/kies': stap('foundation.ingang.kiezen', 'auth', 'uitnodiging', ACHTTIEN),
  'POST /api/rtfos/vrijwilliger-mijn': lees('foundation.vrijwilliger.mijn', 'auth', 'aanmelding.mijn leest de eigen dossiers; geen save()', VRIJWILLIGER),
  'POST /api/rtfos/vrijwilliger-ouder': lees('foundation.vrijwilliger.ouder', 'auth', 'ouder.overzicht leest de kinderen van dit account; geen save()', JONG),
  'POST /api/rtfos/vrijwilliger-ouder/beslis': stap('foundation.vrijwilliger.ouder.beslis', 'auth', 'id', JONG),
  'POST /api/rtfos/vrijwilliger-mijn/aanmelden': stap('foundation.vrijwilliger.aanmelden', 'auth', 'stad', VRIJWILLIGER),
  'POST /api/rtfos/vrijwilliger-mijn/zet': stap('foundation.vrijwilliger.bijwerken', 'auth', 'id', VRIJWILLIGER),
  'POST /api/rtfos/vrijwilliger-mijn/uren': stap('foundation.vrijwilliger.uren', 'auth', 'id', VRIJWILLIGER),
  'POST /api/rtfos/vrijwilliger-mijn/stop': stap('foundation.vrijwilliger.stoppen', 'auth', 'id', VRIJWILLIGER),
  'POST /api/rtfos/portaal/vrijwilliger/stop': stap('foundation.vrijwilliger.stoppen.code', 'auth', 'code', VRIJWILLIGER),
  'POST /api/rtfos/vrijwilliger/besluit': stap('foundation.vrijwilliger.besluit', 'officeAuth', 'id', VRIJWILLIGER),
  'POST /api/rtfos/vrijwilliger/uren-weiger': stap('foundation.vrijwilliger.uren.weigeren', 'officeAuth', 'meldingId', VRIJWILLIGER),
  'POST /api/rtfos/gift/plan/afwijzen': stap('foundation.giftplan.weigeren', 'officeAuth', 'id', GIFTPLAN),
  'POST /api/rtfos/winkel/annuleer': stap('foundation.winkel.annuleren', 'auth', 'id', WINKEL),
  'POST /api/rtfos/opvang/intrek': stap('foundation.opvang.intrekken', 'officeAuth', 'id', OPVANG),
  'POST /api/rtfos/opvang/afronden': stap('foundation.opvang.afronden', 'officeAuth', 'id', OPVANG),
  'POST /api/rtfos/portaal/partner/opvang/terug': stap('foundation.opvang.terugnemen', 'auth', 'code', OPVANG)
};
module.exports = { CONTRACTEN };
