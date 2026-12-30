/* ============================================================================
   MUTATIECONTRACTEN -- LUSBESLUIT 2, DEEL C: DE ROUTES DIE IETS VERANDEREN.

   Deel van server/lib/mutatiecontracten.js; zie de kop daar voor de vorm.
   Per route staat uit elkaar wat gemeten is en wat alleen gelezen is. Dat een
   herhaling met dezelfde sleutel in de ronde werd opgevangen, bewijst de
   platformlaag (middleware/idempotentie.js) en niet de handler; daar leunt
   hier geen enkel besluit op.
   ========================================================================== */
'use strict';

const AF = { door: 'Claude, op grond van de route en de kern erachter; niet door een mens nagelezen', op: '2026-12-30' };
const BAAS = 'supplierAuth; managerOnly in de handler, een medewerker krijgt 403';
const BEVEILIGING = 'supplierAuth; eisBeveiliging in de handler laat alleen een beveiligingsbedrijf door';

const vast = (mutatieId, klasse, let_, bewijs) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'PROTECTED',
  bewijs: { gemeten: bewijs, op: '2026-12-30' }, afgetekend: AF
});
const opnieuw = (mutatieId, let_, waarom, bewijs) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'nietHerhaalbaar' },
  toegang: { klasse: 'AUTHENTICATED', let: let_ }, stand: 'INTENTIONALLY_NON_IDEMPOTENT',
  waarom, bewijs: { gemeten: bewijs, op: '2026-12-30' }, afgetekend: AF
});

/* De stand houdt de tweede oproep tegen. */
const STAND = 'gemeten: na de eerste geslaagde oproep gaven een oproep met een verse sleutel en de twee kale oproepen 409, zonder spoor. Gelezen: ';
/* Er wordt een waarde gezet, geen regel bijgeschreven. */
const ZET = 'gemeten: de kale oproepen slaagden en veranderden geen enkele gemeten collectie. Gelezen: ';

const CONTRACTEN = {
  'POST /api/reservering/annuleer': vast('reservering.annuleer', 'hooguitEens', 'auth; de kern zoekt alleen in de eigen reserveringen',
    STAND + 'kern/ervaring/tafel-afzegging.js weigert een reservering die al geannuleerd is, en de handler geeft pas geld terug na een geslaagde annulering.'),
  'POST /api/staff/mob/status': vast('staff.mob.status', 'hooguitEens', 'supplierAuth; ritVanZaak in de handler laat alleen een rit van de eigen zaak door',
    STAND + 'magNaar (kern/mobiliteit/keten.js) laat alleen de volgende stap toe; dezelfde stand nog eens is geen volgende stap.'),
  'POST /api/supplier/contract/teken': vast('supplier.contract.teken', 'hooguitEens',
    'supplierAuth; alleen de eigen partij, of een manager voor de zaak, anders 403',
    STAND + 'elke zijde tekent een keer; staat tekenZaak of tekenPartij er al, dan weigert de handler.'),
  'POST /api/supplier/handel/betalen': vast('supplier.handel.betalen', 'hooguitEens', BAAS,
    STAND + 'magStap in kern/handelsketen/factuur.js laat betalen alleen toe vanuit de gefactureerde stand.'),
  'POST /api/supplier/handel/factureren': vast('supplier.handel.factureren', 'hooguitEens', BAAS,
    STAND + 'kern/handelsketen/factuur.js toetst de stap en maakt de factuur in dezelfde vastlegging, dus er komt geen tweede.'),
  'POST /api/sport/scan': vast('sport.scan', 'hooguitEens', 'supplierAuth; poort in de route laat alleen een sportclub door',
    'gelezen: kern/sportclub/stadion.js zet een ticket op gescand; dezelfde code nog eens geeft geldig:false met "Al gescand bij de poort". ' +
    'Gemeten is alleen een code zonder geldig ticket: twee kale oproepen, geen spoor.'),

  'POST /api/rtf/meldingen/gelezen': vast('rtf.gezin.meldingen.gelezen', 'idempotent', 'auth; alleen de eigen meldingen',
    ZET + 'de handler zet gelezen op waar; nog eens zetten geeft dezelfde stand.'),
  'POST /api/rtf/ontkoppel': vast('rtf.gezin.ontkoppel', 'idempotent', 'auth; alleen de eigen koppeling',
    ZET + 'foundation/gasten/koppeling.js haalt de koppeling weg; een tweede oproep vindt er geen meer en laat alles staan.'),
  'POST /api/sleutelwoorden/weg': vast('sleutelwoorden.weg', 'idempotent', 'auth; de handler eist een echt account',
    ZET + 'swWeg wist de woorden van dit account; weg blijft weg.'),
  'POST /api/sport/plattegrond/zet': vast('sport.plattegrond.zet', 'idempotent', 'supplierAuth; poort in de route laat alleen een sportclub door',
    ZET + 'plattegrondZet vervangt de meegestuurde lijsten in hun geheel, dus er komt geen vak bij. Een vak zonder id krijgt wel ' +
    'bij elke oproep een nieuw id; het scherm neemt daarna de teruggegeven lijst over. Dat geval is niet gemeten.'),
  'POST /api/supplier/beauty/uren': vast('supplier.beauty.uren', 'idempotent', 'supplierAuth; de handler eist de functie beauty',
    ZET + 'de openingstijden worden gezet op de meegestuurde waarde.'),
  'POST /api/supplier/golf/baan': vast('supplier.golf.baan', 'idempotent', 'supplierAuth; de handler eist de functie golf',
    ZET + 'baanZet zet de stand van de baan op de meegestuurde waarde.'),
  'POST /api/supplier/beveiliging/budget': vast('supplier.beveiliging.budget', 'idempotent',
    BEVEILIGING + '; wijzigen vraagt ook managerOnly',
    ZET + 'zonder bedragen leest de route alleen; met periodeUren of tariefUur zet zij die waarde. De ronde liep zonder spoor, het zetten zelf is alleen gelezen.'),
  'POST /api/supplier/beveiliging/planauto': vast('supplier.beveiliging.planauto', 'idempotent', BEVEILIGING + ' en managerOnly',
    'gemeten: de eerste oproep van de ronde plande 5 diensten, de kale oproepen daarna geen. Gelezen: planAuto vult alleen plekken ' +
    'die nog open staan, dus een tweede oproep vindt die al bezet.'),
  'POST /api/supplier/bezorg/instellingen': vast('supplier.bezorg.instellingen', 'idempotent', BAAS,
    'gemeten: beide kale oproepen wijzigden alleen supplierActivity. Gelezen: de instellingen worden gezet op de meegestuurde ' +
    'waarde; wat er per oproep bij komt is een regel in het activiteitenlog.'),
  'POST /api/supplier/groothandel/voorraad': vast('supplier.groothandel.voorraad', 'idempotent', 'supplierAuth; eisGroothandel in de handler',
    ZET + 'zetVoorraad (kern/groothandel/assortiment.js) zet het getelde aantal; het is geen bijboeking.'),
  'POST /api/staff/fluister/focus': vast('staff.fluister.focus', 'idempotent', 'supplierAuth; de handler weigert zonder persoonlijke personeelslogin',
    ZET + 'kern/fluister/focus.js zet de totalen die het toestel stuurt en telt niets op; na een wissing weigert het een oud versienummer.'),
  'POST /api/supplier/eten/status': vast('supplier.eten.status', 'idempotent', 'supplierAuth; alleen een rekening van de eigen zaak',
    'gemeten: beide kale oproepen slaagden en wijzigden horeca en supplierActivity. Gelezen: dezelfde stand blijft staan of geeft ' +
    '409, eerste tijdstippen in de keuken blijven bewaard en de gast krijgt een stand een keer gemeld (kern/eten/lusmelding.js). ' +
    'Wat er per oproep wel verandert: een auditregel op de rekening, een activiteitenregel, en bij overgedragen het tijdstip van overdracht.'),

  'POST /api/supplier/handel/aanvraag': vast('supplier.handel.aanvraag', 'sleutelVereist', 'supplierAuth; de aanvraag staat op naam van de eigen zaak',
    'gemeten: zonder sleutel zette de tweede oproep een tweede aanvraag uit, met een melding aan de zaken. Met dezelfde sleutel niet. ' +
    'Gelezen: kern/handelsketen/ingangen.js bewaart idem op de aanvraag en geeft bij dezelfde sleutel de bestaande terug; het scherm ' +
    '(public/apps/handel-aanvraag.js) houdt een sleutel vast tot het gelukt is.'),

  'POST /api/staff/mob/positie': opnieuw('staff.mob.positie', 'supplierAuth; ritVanZaak in de handler laat alleen een rit van de eigen zaak door',
    'Elke plaatsmelding is een nieuwe waarneming met een eigen tijd. Twee keer dezelfde plek betekent dat het voertuig stilstaat, ' +
    'en dat hoort te blijven staan. kern/mobiliteit bewaart er een begrensd aantal.',
    'kale ronde zonder sleutel: beide oproepen slaagden en wijzigden mobOpdrachten.'),
  'POST /api/staff/oog/schouw': opnieuw('staff.oog.schouw', 'supplierAuth; de kern schrijft op naam van de zaak en de medewerker uit de sessie',
    'Een schouw is een regel in een journaal: wie keek wanneer en wat was de uitslag. Een tweede schouw met dezelfde uitslag is ' +
    'opnieuw gekeken en mag een eerdere regel niet vervangen. kern/oog.js bewaart er een begrensd aantal.',
    'kale ronde zonder sleutel: beide oproepen slaagden en wijzigden oogSchouwen en supplierActivity.'),
  'POST /api/supplier/beveiliging/pda/sos': opnieuw('supplier.beveiliging.pda.sos', BEVEILIGING,
    'Een tweede druk op de noodknop is een nieuw alarm. Hem inslikken omdat hij op de vorige lijkt kan iemand in nood zonder hulp ' +
    'laten; een dubbel alarm kost de meldkamer hooguit een blik.',
    'kale ronde zonder sleutel: beide oproepen slaagden en alarmeerden opnieuw (supplierNotifications en supplierActivity gewijzigd).')
};

module.exports = { CONTRACTEN };
