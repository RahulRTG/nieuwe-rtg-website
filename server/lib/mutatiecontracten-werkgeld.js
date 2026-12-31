/* ============================================================================
   MUTATIECONTRACTEN -- WERK, LOON EN LIDMAATSCHAP: de routes die een halve lus
   rond maken (30 december 2026).

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   ========================================================================== */
'use strict';
const OP = '2026-12-30';
const AF = { door: 'Claude Code, handler geschreven en nagelezen, herhaling gemeten; niet door een mens nagelezen', op: OP };
const eens = (mutatieId, let_, gemeten) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'hooguitEens' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'PROTECTED',
  bewijs: { gemeten: 'tegen een draaiende server: ' + gemeten, op: OP }, afgetekend: AF
});

/* Een leesroute: verandert niets, dus er valt ook niets te dubbelen. */
const lees = (mutatieId, let_, nagekeken, gemeten) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'NOT_APPLICABLE', nagekeken,
  bewijs: { gemeten: 'tegen een draaiende server: ' + gemeten, op: OP }, afgetekend: AF
});

const CONTRACTEN = {
  'POST /api/staff/klok/voorstel': eens('staff.klok.voorstel',
    'Alleen een eigen dienst: staffId komt uit de sessie en een dienst van een ander is 404.',
    'test/klok-herstel.test.js: dezelfde eindtijd een tweede keer verandert niets en geeft geen tweede melding.'),
  'POST /api/staff/klok/beoordeel': eens('staff.klok.beoordeel',
    'managerOnly, binnen de eigen zaak; over de eigen uren alleen als er geen andere manager is.',
    'test/klok-herstel.test.js: een tweede oordeel is 409, en een eindtijd die intussen wijzigde ook.'),
  'POST /api/supplier/payroll/terug': eens('supplier.payroll.terug',
    'managerOnly; de zaak komt uit het token en een run van een ander is 404.',
    'test/loonrun-lus.test.js: een tweede keer terugsturen is 409 en een definitieve run ook.'),
  'POST /api/supplier/payroll/vervanger': eens('supplier.payroll.vervanger',
    'managerOnly; de zaak komt uit het token en een run van een ander is 404. Alleen als er geen vrije manager is.',
    'test/loon-vervanger.test.js: RTG twee keer vragen geeft een vraag; een nieuwe code maakt de vorige ongeldig.'),
  'POST /api/member/loonrun/open': lees('member.loonrun.open.lezen', 'Een eigen account en een geldige code van precies deze run; wie er zelf in staat krijgt 403.',
    'loonrunMetCode() en leesbeeld() in payroll/vervangtekenaar.js zoeken en kopieren; geen save().',
    'test/loon-vervanger.test.js: herhaald gelezen, en een verkeerde code is 404.'),
  'POST /api/member/loonrun/teken': eens('member.loonrun.teken',
    'Een eigen account en een geldige code; nooit iemand die zelf in de run staat.',
    'test/loon-vervanger.test.js: een tweede keer is 404 en de zaak krijgt een bericht.'),
  'POST /api/office/payroll/run/namens': eens('office.payroll.run.namens',
    'naamAuth: een kantoormens op naam, en nooit iemand die zelf in de run staat.',
    'test/loon-vervanger.test.js: een tweede keer is 409 en er is een factuur.'),
  'POST /api/office/payroll/run/vervallen': eens('office.payroll.run.vervallen',
    'naamAuth: een kantoormens op naam; de codenaam staat bij het vervallen.',
    'test/loonrun-lus.test.js: een run die al vervallen is, is 409.'),
  'POST /api/supplier/contract/weiger': eens('supplier.contract.weiger',
    'Alleen het personeelslid aan wie het contract gericht is; ieder ander leest 404.',
    'test/zaakcontract-lus.test.js: een tweede weigering is 409 en de zaak krijgt een bericht.'),
  'POST /api/supplier/contract/intrek': eens('supplier.contract.intrek',
    'managerOnly, binnen de eigen zaak, en niet als de ontvanger al tekende.',
    'test/zaakcontract-lus.test.js: een tweede keer intrekken is 409 en de ontvanger krijgt een bericht.'),
  'POST /api/concern/toegang/intrek': eens('concern.toegang.intrek',
    'De eigenaar van de entiteit, alleen voor wie daar uit dienst is op een zaak die hij nu beheert, en nooit voor zichzelf.',
    'test/uit-dienst-lus.test.js: alleen die ene plek gaat dicht; daarna staat de persoon er niet meer en is het 409.'),
  'POST /api/member/apply/intrek': eens('member.apply.intrek',
    'Alleen de eigen sollicitatie: de sleutel komt uit de sessie, een andere is 404.',
    'test/sollicitatie-lus.test.js: een tweede keer is 409 en de zaak krijgt een bericht.'),
  'POST /api/rtf/solliciteer/intrek': eens('rtf.solliciteer.intrek',
    'Het gezinstoken bepaalt het profiel; alleen de eigen sollicitatie, anders 404.',
    'test/sollicitatie-lus.test.js: een tweede keer is 409.'),
  'POST /api/aanmelding/bewijs/weiger': eens('aanmelding.bewijs.weiger',
    'officeAuth, en op naam: zonder herleidbaar persoon is het 400.',
    'test/lidmaatschap-lus.test.js: een tweede besluit over hetzelfde stuk is 409 en de aanvrager krijgt een bericht.'),
  'POST /api/mijn/aanmelding': lees('aanmelding.mijn.lezen', 'Het account uit de sessie; zonder account is de lijst leeg.',
    'aanmeldingen/mijn.js filtert en kopieert, zonder de naam of notitie van het kantoor; geen save().',
    'test/lidmaatschap-lus.test.js: herhaald gelezen, en een ander account ziet niets.'),
  'POST /api/aanmelding/bewijs/open': lees('aanmelding.bewijs.open.lezen', 'officeAuth.',
    'bewijsOpen() in aanmeldingen/klaarzetten.js filtert op "ingediend" en kopieert; geen save().',
    'test/lidmaatschap-lus.test.js: herhaald gelezen; een stuk staat er tot een mens beslist.'),
  'POST /api/concern/toegang': lees('concern.toegang.lezen', 'Alleen de eigenaar van de entiteit; ieder ander leest 404.',
    'concernGelijkloop() telt en verandert niets; geen save().',
    'test/uit-dienst-lus.test.js: herhaald gelezen, en een ander krijgt 404.')
};
module.exports = { CONTRACTEN };
