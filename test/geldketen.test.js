/* DE GOUDEN WEG (server/kern/kantoor/geldketen.js).

   Deze toets beproeft de BAAN en niet de motoren: die hebben hun eigen toetsen.
   Wat hier moet vaststaan is dat een geldhandeling er niet buitenom kan, en dat
   een keten die een verplichte as mist ook ECHT niet rond heet.

     1 de baan loopt: van klaarzetten tot uitgevoerd, met elke verplichte as
       gehaald en het dossier `rond`;
     2 zonder mens op naam gaat er niets (een gedeelde code is geen mens);
     3 zonder assurance gaat er niets;
     4 het mandaat wordt gevraagd en zegt NEE -- en dat is de as die werkt;
     5 een as op graad `vermoed` of `onbekend` telt NIET als gehaald, en het
       dossier zegt welke verplichte as open staat;
     6 de twee handelingsklassen eisen verschillende assen, en het verschil is
       uitgeschreven (atomair tegenover hervatbaar);
     7 uitvoeren zonder tweede handtekening gaat niet door als het besluit er een
       vraagt;
     8 het journaal is een hashketen die zichzelf verifieert.

   DE STUBS ZIJN MET OPZET DUN, behalve het voornemen: dat is de motor waar de
   baan op rust, dus die draait ECHT (kern/commercie/voornemen.js) met een echte
   beslislaag (kern/kantoor/geldbevoegdheid.js) erachter. Een baan die met een
   nagemaakt voornemen groen staat, bewijst niets over de baan. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');

const { maakGeldketen, KLASSEN, KETENS } = require('../server/kern/kantoor/geldketen');
const { maakVoornemens } = require('../server/kern/commercie/voornemen');
const { maakBeslis } = require('../server/kern/kantoor/geldbevoegdheid');
const bewijs = require('../server/kern/commercie/bewijstoken');

function huis({ zonderSleutel = false, nu } = {}) {
  const data = {};
  const bakken = {};
  const bak = (naam) => (bakken[naam] = bakken[naam] || []);
  const db = { data };
  const save = () => {};

  /* De tokenlaag met een ECHTE ondertekensleutel: zonder sleutel zegt de laag
     terecht dat een token een briefje is, en dan meet toets 1 iets anders dan
     hij denkt. Toets 5 gebruikt juist de variant zonder sleutel. */
  const token = bewijs.maakBewijstoken({
    sleutel: zonderSleutel ? null : Buffer.from('01234567890123456789012345678901'), nu,
    gezien: bewijs.geheugenGezien() });
  const beslisser = maakBeslis({ munt: token.munt });

  const kern = { beslis: beslisser.beslis };
  const voornemens = maakVoornemens({ db, save, verbruikToken: token.verbruik,
    beslis: (vraag) => kern.beslis(vraag) });

  /* DE ECHTE FRICTIEMOTOR, met een minimaal beleid eronder: `maakRisico` leest
     zijn grenzen uit het beleidsregister (kern/command/beleid.js, db-backed), en
     dat hoort niet in een unittoets. `getal` geeft hier de standaard terug, dus de
     motor rekent met zijn eigen ingebakken grenzen. Wat NIET mag is de MODULE
     meegeven in plaats van een motor -- dan heeft de baan geen `beoordeel` en zet
     zij de frictie-as stil op onbekend. Precies die fout zat in de bedrading. */
  const frictie = require('../server/kern/frictie').maakRisico({
    beleid: { getal: (naam, standaard) => standaard, waarde: (naam, standaard) => standaard } });
  const ketenlaag = maakGeldketen({ voornemens, frictie, bak });
  /* Een vastlegging die niet doorgaat: de opslag staat weer zoals op de foto, het proces niet. */
  const foto = () => {
    const [d, b] = [JSON.stringify(db.data), JSON.stringify(bakken)];
    return () => { db.data = JSON.parse(d); for (const k of Object.keys(bakken)) delete bakken[k]; Object.assign(bakken, JSON.parse(b)); };
  };
  return { ketenlaag, voornemens, bak, token, kern, foto };
}

const OPGAVE = (extra) => Object.assign({
  klasse: 'geld-reeks',
  handeling: 'GELD_INNEN',
  pad: '/api/office/bank/incasso',
  doel: 'incassoronde tot nu',
  mens: { naam: 'ans', sleutel: 'user-1' },
  assurance: { ok: true, bewezen: true },
  streefstand: 'elke vaste betaling die aan de beurt was, is geind of staat met een mislukking bij zijn post',
  /* De vooruitblik zegt WAAROVER zij gaat en welke werkwoorden zij impliceert -- net
     als de echte route. `over` is de weg die het geld werkelijk beweegt en niet deze
     aanvraag; zie geldketen/gevolgpoort.js. Zonder die twee velden is de as
     `gevolgcontract` onbekend en is de keten niet rond, en dat is de bedoeling. */
  tegenfeit: { graad: 'vermoed', uitslag: { aantal: 2, bedragCenten: 4000 }, reden: 'bovengrens: wat aan de beurt is',
    over: '/api/office/bank/handtekening/bevestig', effecten: ['GELD_BEWEGEN', 'SCHRIJVEN_ANDERMANS'] },
  stappen: [{ wat: 'incassoronde', doel: 'tot 1', centen: 4000, gegevens: { tot: 1 } }],
  totaalCenten: 4000,
  sleutel: 'incasso:1',
  uitvoerbelofte: { graad: 'gemeten', uitslag: 'hervatbaar per post', reden: 'de ronde zet volgendeAt per post vooruit' },
}, extra || {});

test('1. de baan loopt van klaarzetten tot uitgevoerd, en het dossier is rond', async () => {
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE());
  assert.ok(klaar.ok, 'klaarzetten gaf: ' + JSON.stringify(klaar));
  const id = klaar.voornemen.id;

  /* 4.000 cent zit onder de tweede-handtekeninggrens van besluit.js (1.000 euro)
     en boven de grens voor een verse bevestiging (500 euro) -- die laatste is
     gegeven via de assurance, dus dit hoort GEKEURD te zijn. */
  assert.equal(klaar.voornemen.stand, 'GEKEURD', 'stand na keuring: ' + klaar.voornemen.stand +
    ' (' + JSON.stringify(klaar.voornemen.besluit) + ')');

  let gedaan = null;
  /* De tweede mens tekent, precies zoals de route dat doet: onder de
     goedkeuringsgrens vraagt het voornemen zelf geen handtekening, maar de deur
     heeft er een geeist -- en dan hoort die as gevuld te zijn. */
  const t = ketenlaag.tekenAf({ id, door: 'bert' });
  assert.ok(t.ok, 'aftekenen gaf: ' + JSON.stringify(t));
  assert.equal(t.aanDeDeur, true, 'onder de grens hoort dit de deur-variant te zijn');

  const r = await ketenlaag.uitvoer({ id, door: 'bert',
    doe: async (stap) => { gedaan = stap; return { ok: true, uitgevoerd: 2, bedragCenten: 4000 }; } });
  assert.ok(r.ok, 'uitvoeren gaf: ' + JSON.stringify(r));
  assert.equal(r.voornemen.stand, 'UITGEVOERD');
  assert.ok(gedaan, 'de uitvoerder is nooit aangeroepen');
  assert.equal(gedaan.centen, 4000);
  assert.ok(String(gedaan.idemSleutel).startsWith('incasso:1'),
    'de stap draagt de economische sleutel van het voornemen: ' + gedaan.idemSleutel);

  const d = ketenlaag.dossier(id).dossier;
  assert.deepEqual(d.open, [], 'deze verplichte assen staan nog open: ' + d.open.join(', '));
  assert.equal(d.rond, true);
});

test('2. zonder mens op naam gaat er niets', () => {
  const { ketenlaag } = huis();
  const r = ketenlaag.klaarzet(OPGAVE({ mens: null }));
  assert.equal(r.status, 403);
  assert.match(r.error, /mens op naam/);
});

test('3. zonder vastgestelde assurance gaat er niets', () => {
  const { ketenlaag } = huis();
  for (const a of [null, { ok: false }, {}]) {
    const r = ketenlaag.klaarzet(OPGAVE({ assurance: a }));
    assert.equal(r.status, 401, 'assurance ' + JSON.stringify(a) + ' werd toegelaten');
  }
});

test('4. het mandaat wordt gevraagd en zegt nee -- en die as doet mee', () => {
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE());
  const as = klaar.dossier.assen.find(a => a.as === 'mandaat');
  assert.ok(as, 'de mandaat-as staat niet in het dossier');
  assert.equal(as.uitslag, 'niet zelfstandig');
  assert.equal(as.graad, 'gemeten');
  assert.ok(as.reden && as.reden.length > 20, 'de mandaat-as hoort een uitgeschreven reden te dragen');

  /* En de baan vertrouwt daar niet blind op: zegt het mandaat ooit JA op een
     geldhandeling, dan stopt de baan in plaats van door te lopen. */
  const raar = maakGeldketen({ voornemens: null, frictie: null, bak: () => [],
    mandaatBron: () => ({ mag: true, reden: 'zogenaamd toegestaan' }) });
  const r = raar.klaarzet(OPGAVE());
  assert.ok(r.status >= 400, 'een mandaat dat ja zegt op geld hoort de baan te stoppen');
});

test('5. vermoed en onbekend tellen niet als gehaald, en het dossier zegt wat er open staat', async () => {
  /* Zonder ondertekensleutel kan er geen bewijstoken worden gemunt. De baan gaat
     door -- het voornemen draait dan op zijn STAND -- maar de as `bewijsDraagt`
     is NIET gehaald, en dat hoort in het dossier te staan in plaats van te
     verdwijnen. */
  const { ketenlaag } = huis({ zonderSleutel: true });
  const klaar = ketenlaag.klaarzet(OPGAVE());
  assert.ok(klaar.ok, JSON.stringify(klaar));
  const as = klaar.dossier.assen.find(a => a.as === 'bewijsDraagt');
  assert.equal(as.graad, 'onbekend');
  assert.ok(klaar.dossier.open.includes('bewijsDraagt'),
    'bewijsDraagt hoort bij de open assen te staan: ' + klaar.dossier.open.join(', '));
  assert.equal(klaar.dossier.rond, false, 'een keten met een open as hoort niet rond te heten');
});

test('6. de twee klassen eisen verschillende assen, met de reden erbij', () => {
  assert.ok(KLASSEN['geld-eenmalig'].verplicht.includes('atomair'));
  assert.ok(!KLASSEN['geld-reeks'].verplicht.includes('atomair'),
    'alles-of-niets is bij een reeks de verkeerde garantie');
  assert.ok(KLASSEN['geld-reeks'].verplicht.includes('hervatbaar'));
  assert.match(KLASSEN['geld-reeks'].waaromNiet.atomair, /verkeerde garantie/i,
    'een as die NIET verplicht is, hoort een uitgeschreven reden te dragen');
  /* Geen klasse mag stiller worden dan de andere: elke as die de ene wel eist en
     de andere niet, staat in `waaromNiet`. */
  for (const [naam, k] of Object.entries(KLASSEN)) {
    const anderen = Object.entries(KLASSEN).filter(([n]) => n !== naam);
    for (const [, ander] of anderen)
      for (const as of ander.verplicht)
        if (!k.verplicht.includes(as))
          assert.ok(k.waaromNiet[as], 'klasse ' + naam + ' eist "' + as + '" niet en zegt niet waarom');
  }
});

test('7. uitvoeren kan niet vooruit op een voornemen dat een handtekening wacht', async () => {
  const { ketenlaag } = huis();
  /* 150.000 cent (1.500 euro) staat boven de tweede-handtekeninggrens van
     besluit.js, dus de keuring zet het voornemen op WACHT. */
  const klaar = ketenlaag.klaarzet(OPGAVE({ totaalCenten: 150000, sleutel: 'incasso:2',
    stappen: [{ wat: 'incassoronde', doel: 'tot 2', centen: 150000, gegevens: { tot: 2 } }] }));
  assert.ok(klaar.ok, JSON.stringify(klaar));
  assert.equal(klaar.voornemen.stand, 'WACHT', 'stand: ' + klaar.voornemen.stand);

  let geraakt = false;
  const r = await ketenlaag.uitvoer({ id: klaar.voornemen.id, door: 'bert',
    doe: async () => { geraakt = true; return { ok: true }; } });
  assert.equal(geraakt, false, 'er is geld bewogen zonder tweede handtekening');
  assert.ok(r.status >= 400, JSON.stringify(r));

  /* En met de handtekening van een ANDER gaat hij wel door. */
  const t = ketenlaag.tekenAf({ id: klaar.voornemen.id, door: 'bert' });
  assert.ok(t.ok, JSON.stringify(t));
  const r2 = await ketenlaag.uitvoer({ id: klaar.voornemen.id, door: 'bert',
    doe: async () => { geraakt = true; return { ok: true, uitgevoerd: 1 }; } });
  assert.ok(r2.ok, JSON.stringify(r2));
  assert.equal(geraakt, true);

  /* Dezelfde persoon tekent niet zijn eigen aanvraag af. */
  const eigen = ketenlaag.klaarzet(OPGAVE({ totaalCenten: 150000, sleutel: 'incasso:3',
    stappen: [{ wat: 'incassoronde', doel: 'tot 3', centen: 150000, gegevens: { tot: 3 } }] }));
  const zelf = ketenlaag.tekenAf({ id: eigen.voornemen.id, door: 'ans' });
  assert.ok(zelf.error, 'dezelfde persoon mocht zijn eigen voornemen aftekenen');
});

test('8. het journaal is een hashketen die zichzelf verifieert', async () => {
  const { ketenlaag, bak } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE());
  await ketenlaag.uitvoer({ id: klaar.voornemen.id, door: 'bert', doe: async () => ({ ok: true }) });
  const heel = ketenlaag.journaalVerifieer();
  assert.ok(heel.ok, 'de keten is niet heel: ' + JSON.stringify(heel));
  assert.ok(ketenlaag.journaalTop(), 'er is geen top van de keten');

  /* En hij merkt het als iemand een regel verbouwt -- anders is een hashketen
     een lijst met extra velden. */
  const j = bak('geldketenJournaal');
  assert.ok(j.length >= 2, 'er staan te weinig schakels om iets te bewijzen');
  j[j.length - 1] = Object.assign({}, j[j.length - 1], { wat: 'geldketen.verzonnen' });
  assert.equal(ketenlaag.journaalVerifieer().ok, false, 'een verbouwde regel bleef onopgemerkt');
});

test('9. de ketendeclaratie noemt bestaande routes en een bestaande klasse', () => {
  assert.ok(KETENS.length >= 1);
  for (const k of KETENS) {
    assert.ok(KLASSEN[k.klasse], 'keten ' + k.naam + ' hangt aan een onbekende klasse');
    assert.ok(k.routes.length >= 2, 'een keten over een enkele route is geen keten');
    for (const r of k.routes) assert.match(r, /^\/api\//);
  }
});

/* ---------------------------------------------------------------------------
   DE GEVOLGPOORT (as 17, server/kern/kantoor/geldketen/gevolgpoort.js).

   De vooruitblik van het domein tegen het gevolgcontract van de handeling. Dit is de
   enige as van deze baan die op een TEGENSPRAAK weigert -- en dat is met opzet: een
   tegenspraak is een defect tussen twee VERKLARINGEN van mensen, dus daar is geen
   dekkingsprobleem aan dat eerst in de schaduw hoort te lopen.
   ------------------------------------------------------------------------- */

test('10. EEN TEGENSPRAAK LAAT DE HELE KETEN ZAKKEN, en zegt welke', () => {
  /* De opzettelijk foute paring: de geldvooruitblik wordt tegen het contract van de
     AANVRAAG gehouden, en dat contract sluit GELD_BEWEGEN met zoveel woorden uit
     (/api/office/bank/incasso zet klaar en verplaatst geen euro). Dit is geen
     verzonnen geval maar precies de modelleerfout die je maakt als je het subject
     van een vooruitblik raadt in plaats van het te laten zeggen. */
  const { ketenlaag } = huis();
  const r = ketenlaag.klaarzet(OPGAVE({
    tegenfeit: { graad: 'vermoed', uitslag: { aantal: 2, bedragCenten: 4000 }, reden: 'bovengrens',
      over: '/api/office/bank/incasso', effecten: ['GELD_BEWEGEN'] } }));
  assert.equal(r.status, 409, 'er hoort niets klaar te staan: ' + JSON.stringify(r).slice(0, 200));
  assert.match(r.error, /spreekt haar gevolgcontract tegen/);
  assert.equal(r.vergelijking.uitslag, 'CONFLICT');
  assert.equal(r.vergelijking.blokkeert, true);
  assert.deepEqual(r.vergelijking.conflicten.map(c => c.soort), ['TEGENSPRAAK']);
  assert.equal(r.vergelijking.conflicten[0].werkwoord, 'GELD_BEWEGEN');
  /* En er is geen voornemen ontstaan: een keten die stopt, laat niets half staan. */
  assert.equal(r.voornemen, undefined);
});

test('11. EEN GAT STOPT DE KETEN NIET, maar staat met naam in het dossier', async () => {
  /* "Hierover heeft niemand iets verklaard" is geen leugen. Wie daarop blokkeert, zet
     het huis stil op zijn eigen achterstand -- dus loopt de keten door en staat het
     gat in de as. BULK_UITVOER staat in geen van de twee lijsten van het contract van
     /handtekening/bevestig, dus hij is een gat en geen tegenspraak. */
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE({
    tegenfeit: { graad: 'vermoed', uitslag: { aantal: 2, bedragCenten: 4000 }, reden: 'bovengrens',
      over: '/api/office/bank/handtekening/bevestig',
      effecten: ['GELD_BEWEGEN', 'BULK_UITVOER'] } }));
  assert.ok(klaar.ok, 'een gat hoort de keten niet te stoppen: ' + JSON.stringify(klaar).slice(0, 200));
  const as = ketenlaag.dossier(klaar.voornemen.id).dossier.assen.find(a => a.as === 'gevolgcontract');
  assert.equal(as.uitslag, 'GATEN');
  assert.deepEqual(as.gaten, ['BULK_UITVOER'], 'het gat hoort met NAAM in de as te staan');
  /* En de as is toch GEHAALD: de vergelijking heeft gelopen en niets sprak elkaar
     tegen. De graad van de as gaat over of er vergeleken is -- zelfde onderscheid als
     bij `tegenfeit`, waar dat verschil deze baan al een keer duur is geweest. */
  assert.equal(as.graad, 'gemeten');
});

test('12. EEN VOORUITBLIK ZONDER WERKWOORDEN LAAT DE KETEN NIET ROND ZIJN', () => {
  /* Dit gat zat er echt in en de suite stond er groen bij: zonder werkwoorden werd er
     niets geimpliceerd, dus sprak niets iets tegen, dus zei de poort IN_ORDE -- een
     poort die niets kan zien en toch een vinkje geeft. Een ONTBREKENDE lijst is geen
     lege lijst; dat laatste moet het domein zeggen. */
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE({
    tegenfeit: { graad: 'vermoed', uitslag: { aantal: 2, bedragCenten: 4000 }, reden: 'bovengrens',
      over: '/api/office/bank/handtekening/bevestig' } }));
  assert.ok(klaar.ok, 'het hoort niet te WEIGEREN -- er is niets tegengesproken');
  const d = ketenlaag.dossier(klaar.voornemen.id).dossier;
  const as = d.assen.find(a => a.as === 'gevolgcontract');
  assert.equal(as.uitslag, 'ZONDER_WERKWOORDEN');
  assert.equal(as.graad, 'onbekend', 'niet kunnen vergelijken is geen gehaalde as');
  assert.ok(d.open.includes('gevolgcontract'), 'deze as hoort open te staan: ' + d.open.join(', '));
  assert.equal(d.rond, false);

  /* En de tegenproef: een EXPLICIET lege lijst is wel een bewering, en die komt door. */
  const leeg = ketenlaag.klaarzet(OPGAVE({ sleutel: 'incasso:2',
    tegenfeit: { graad: 'vermoed', uitslag: { aantal: 0, bedragCenten: 0 }, reden: 'niets op de rol',
      over: '/api/office/bank/handtekening/bevestig', effecten: [] } }));
  assert.ok(leeg.ok);
  const as2 = ketenlaag.dossier(leeg.voornemen.id).dossier.assen.find(a => a.as === 'gevolgcontract');
  assert.equal(as2.uitslag, 'IN_ORDE');
  assert.equal(as2.graad, 'gemeten');
});

test('13. een handeling ZONDER contract blokkeert niet, en heet ook niet in orde', () => {
  /* De twee horen niet op elkaar te lijken. Zou "geen contract" als in orde tellen,
     dan keurt deze poort alles goed wat hij niet kent; zou hij blokkeren, dan kan er
     niets meer bewegen zolang het register drie regels draagt. */
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE({
    tegenfeit: { graad: 'vermoed', uitslag: { aantal: 1, bedragCenten: 100 }, reden: 'x',
      over: '/api/office/bank/rekening/rood', effecten: ['GELD_BEWEGEN'] } }));
  assert.ok(klaar.ok, 'zonder contract hoort er niets te weigeren');
  const as = ketenlaag.dossier(klaar.voornemen.id).dossier.assen.find(a => a.as === 'gevolgcontract');
  assert.equal(as.uitslag, 'ZONDER_CONTRACT');
  assert.equal(as.graad, 'onbekend');
  assert.match(as.reden, /niet hetzelfde als "geen conflict"/);
});

test('14. de keten onthoudt WELK verzoek uitvoerde, en geeft zijn voorspelling terug', async () => {
  /* De brug naar server/effectbon.js. Die bon wordt pas gemaakt als het antwoord de deur
     uit gaat, dus de keten kan hem niet lezen -- maar met dit id wordt hij straks wel
     gevonden. Zonder deze brug is de voorspelling van de aanvraag niet meer te koppelen
     aan de observatie van de uitvoering, en dan is er geen causale keten maar een
     voorspelling die nooit tegen iets wordt gehouden. */
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE());
  assert.ok(klaar.ok, JSON.stringify(klaar).slice(0, 200));
  const id = klaar.voornemen.id;

  /* De voorspelling staat op de as zodra de poort hem heeft gezien -- en NIET pas na de
     uitvoering: een voorspelling die je achteraf reconstrueert is geen voorspelling. */
  const as = ketenlaag.dossier(id).dossier.assen.find(a => a.as === 'gevolgcontract');
  assert.deepEqual(as.voorspeld, ['GELD_BEWEGEN', 'SCHRIJVEN_ANDERMANS']);

  /* Voor de uitvoering weet niemand welk verzoek het gaat doen. */
  assert.equal(ketenlaag.voorspellingVan('verzoek-1'), null);

  ketenlaag.tekenAf({ id, door: 'bert' });
  const r = await ketenlaag.uitvoer({ id, door: 'bert', verzoek: 'verzoek-1',
    doe: async () => ({ ok: true, uitgevoerd: 2, bedragCenten: 4000 }) });
  assert.ok(r.ok, JSON.stringify(r).slice(0, 200));

  assert.deepEqual(ketenlaag.voorspellingVan('verzoek-1'), ['GELD_BEWEGEN', 'SCHRIJVEN_ANDERMANS']);
  /* En een ander verzoek krijgt NULL en geen lege lijst: "niemand heeft iets voorspeld"
     is iets anders dan "er is voorspeld dat er niets gebeurt". */
  assert.equal(ketenlaag.voorspellingVan('verzoek-2'), null);
  assert.equal(ketenlaag.voorspellingVan(''), null);
});

test('15. boven de grens: na de handtekening draagt het voornemen bewijs, en een tweede ronde laat het dossier staan', async () => {
  const { ketenlaag } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE({ totaalCenten: 150000, sleutel: 'incasso:15',
    stappen: [{ wat: 'incassoronde', doel: 'tot 15', centen: 150000, gegevens: { tot: 15 } }] }));
  assert.equal(klaar.voornemen.stand, 'WACHT');
  const id = klaar.voornemen.id;
  assert.ok(ketenlaag.tekenAf({ id, door: 'bert' }).ok);
  const r = await ketenlaag.uitvoer({ id, door: 'bert', doe: async () => ({ ok: true, uitgevoerd: 1 }) });
  assert.ok(r.ok, JSON.stringify(r));
  const voor = ketenlaag.dossier(id).dossier;
  const as = (d, n) => d.assen.find(a => a.as === n);
  /* De herkeuring na de handtekening munt het token; die as stond hier op onbekend. */
  assert.equal(as(voor, 'bewijsDraagt').graad, 'gemeten', JSON.stringify(as(voor, 'bewijsDraagt')));
  assert.deepEqual(voor.open, [], voor.open.join(', '));

  /* Een tweede handtekening en uitvoering op hetzelfde, al uitgevoerde voornemen: geen
     geld, en het dossier van de eerste uitvoering wordt niet herschreven. */
  let geraakt = false;
  const t2 = ketenlaag.tekenAf({ id, door: 'carla' });
  assert.equal(t2.status, 409, JSON.stringify(t2));
  const r2 = await ketenlaag.uitvoer({ id, door: 'carla', doe: async () => { geraakt = true; return { ok: true }; } });
  assert.equal(r2.status, 409, JSON.stringify(r2));
  assert.equal(geraakt, false);
  const na = ketenlaag.dossier(id).dossier;
  assert.deepEqual(na.assen, voor.assen, 'het dossier van een uitgevoerd voornemen is herschreven');
});

test('16. een voornemen in een eindstand wordt niet opnieuw klaargezet, en er blijft niets achter', async () => {
  const { ketenlaag, voornemens } = huis();
  const klaar = ketenlaag.klaarzet(OPGAVE({ sleutel: 'incasso:16' }));
  assert.equal(klaar.voornemen.stand, 'GEKEURD');
  const r = await ketenlaag.uitvoer({ id: klaar.voornemen.id, door: 'bert', doe: async () => { throw new Error('kas te krap'); } });
  assert.ok(r.status >= 400);
  assert.equal(voornemens.vind(klaar.voornemen.id).stand, 'GESTAAKT');
  const aantal = ketenlaag.lijst({ limit: 100 }).aantal;
  const nogEens = ketenlaag.klaarzet(OPGAVE({ sleutel: 'incasso:16' }));
  assert.equal(nogEens.status, 409, JSON.stringify(nogEens));
  assert.equal(nogEens.eindstand, true);
  assert.equal(nogEens.voornemen.stand, 'GESTAAKT', 'de aanroeper hoort de stand te krijgen om zelf te beslissen');
  assert.equal(ketenlaag.lijst({ limit: 100 }).aantal, aantal, 'er is een dossier bijgezet voor een voornemen dat niet meer kan lopen');
});

/* HET BEWIJS BIJ DE TWEEDE HANDTEKENING. Een aanvraag staat tien minuten op het scherm van een collega, en een
   bewijs geldt er twee. Boven de goedkeuringsgrens werd het al gemaakt als hij tekent (toets 15); eronder bij de
   aanvraag, en dan was het verlopen voordat hij keek. */
const klaargezet = (ketenlaag, sleutel) => {
  const klaar = ketenlaag.klaarzet(OPGAVE({ sleutel }));
  assert.equal(klaar.voornemen.stand, 'GEKEURD', JSON.stringify(klaar.voornemen));
  return klaar.voornemen.id;
};

test('17. onder de grens tekent de tweede mens ook na negen minuten, en het bewijs zelf geldt geen seconde langer', async () => {
  let nu = 1_800_000_000_000;
  const { ketenlaag } = huis({ nu: () => nu });
  for (const minuten of [0, 3, 9]) {
    const id = klaargezet(ketenlaag, 'incasso:17:' + minuten);
    nu += minuten * 60000;
    assert.ok(ketenlaag.tekenAf({ id, door: 'bert' }).ok);
    const r = await ketenlaag.uitvoer({ id, door: 'bert', doe: async () => ({ ok: true, uitgevoerd: 2 }) });
    assert.ok(r.ok, 'na ' + minuten + ' minuten: ' + JSON.stringify(r).slice(0, 200));
    assert.deepEqual(ketenlaag.dossier(id).dossier.open, []);
  }
  // na het tekenen gelden de twee minuten zoals altijd, en zonder tekenen vanaf de aanvraag
  for (const tekent of [true, false]) {
    const id = klaargezet(ketenlaag, 'incasso:17:laat:' + tekent);
    if (tekent) { nu += 9 * 60000; assert.ok(ketenlaag.tekenAf({ id, door: 'bert' }).ok); }
    nu += 121000;
    let geraakt = false;
    const r = await ketenlaag.uitvoer({ id, door: 'bert', doe: async () => { geraakt = true; return { ok: true }; } });
    assert.equal(r.status, 409, JSON.stringify(r).slice(0, 200));
    assert.match(r.error, /verlopen/);
    assert.equal(geraakt, false);
  }
});

test('18. kwam de eerste poging niet vast, dan tekent dezelfde collega nog eens en gaat het door', async () => {
  const { ketenlaag, voornemens, foto } = huis();
  const id = klaargezet(ketenlaag, 'incasso:18'), zetTerug = foto();
  let keer = 0;
  const teken = async () => {
    const t = ketenlaag.tekenAf({ id, door: 'bert' });
    return t.ok ? ketenlaag.uitvoer({ id, door: 'bert', doe: async () => { keer++; return { ok: true, uitgevoerd: 2 }; } }) : t;
  };
  assert.ok((await teken()).ok);
  zetTerug();   // een ander verzoek was net eerder: van deze poging staat er niets, maar haar bewijs is op
  const r = await teken();
  assert.ok(r.ok, JSON.stringify(r).slice(0, 200));
  assert.equal(keer, 2);
  // staat hij er eenmaal, dan opent een derde handtekening niets meer
  assert.equal((await teken()).status, 409);
  assert.equal(keer, 2);
  assert.equal(voornemens.vind(id).stand, 'UITGEVOERD');
});

test('19. zegt het beleid bij het tekenen geen ja, dan staakt het voornemen en beweegt er niets', async () => {
  const { ketenlaag, voornemens, kern } = huis();
  const ja = kern.beslis, id = klaargezet(ketenlaag, 'incasso:19');
  const as = n => ketenlaag.dossier(id).dossier.assen.find(a => a.as === n);
  kern.beslis = () => null;   // een storing is geen besluit: het voornemen blijft zoals het was
  assert.equal(ketenlaag.tekenAf({ id, door: 'bert' }).status, 503);
  assert.equal(voornemens.vind(id).stand, 'GEKEURD');

  kern.beslis = () => ({ uitkomst: 'WEIGEREN', reden: 'Deze bevoegdheid is vanmiddag ingetrokken.' });
  const t = ketenlaag.tekenAf({ id, door: 'bert' });
  assert.equal(t.status, 403, JSON.stringify(t).slice(0, 200));
  assert.match(t.error, /vanmiddag ingetrokken/);
  assert.equal(voornemens.vind(id).stand, 'GESTAAKT');
  assert.deepEqual([as('autoriteit').uitslag, as('tweedeMens').graad], ['WEIGEREN', 'onbekend']);

  kern.beslis = ja;           // een nee wordt geen ja door het nog eens te vragen
  assert.equal(ketenlaag.tekenAf({ id, door: 'bert' }).status, 409);
  let geraakt = false;
  assert.equal((await ketenlaag.uitvoer({ id, door: 'bert', doe: async () => { geraakt = true; return { ok: true }; } })).status, 409);
  assert.equal(geraakt, false);
});
