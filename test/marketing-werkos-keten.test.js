/* DE AFDELINGEN VAN EEN ZAAK EN HAAR WERK OS-WERKRUIMTE, langs de echte deuren.

   Support, Pipeline en Delivery lezen de tickets, kansen en projecten van "de
   werkruimte van de zaak". Tot 22 december 2026 zocht de code die werkruimte
   onder de ZAAKCODE, en de toetsen zetten er zelf een onder die code neer. Een
   echte werkruimte heeft een eigen code, dus in het huis zelf kwam er nooit
   een ticket op de balie -- en geen enkele toets zag dat, omdat geen enkele
   toets de werkruimte langs de echte weg aanmaakte.

   Deze toets doet dat wel. Hij bouwt met de bestaande routes de keten die
   server/bedrijf/zaakketen.js loopt (en die de facturen al gebruikten):

     zaak  <- onderneming (beheerplek op de zaak als bewijs)
           <- Concern-entiteit (wijst de onderneming aan)
           <- werkruimte (een directielid dat de entiteit bezit, hangt hem eraan)
           <- en dat lid zet aan dat de zaak meeleest (bedrijf/zaakafdelingen.js)

   Welke schakel er kan breken staat uitputtend in test/zaakketen.test.js, op de
   laag zelf. Hier gaat het om de deuren: wie mag het aanzetten, wat ziet de zaak
   dan, en houdt het op als iemand het uitzet, losmaakt, vertrekt of opzegt. En
   wordt de werkruimte vernietigd, dan is de kopie bij de zaak ook echt weg.

   Draai los: node --test test/marketing-werkos-keten.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');

const DAG = 86400000;
const M = '/api/supplier/marketing/';
const kort = (r) => JSON.stringify(r.body).slice(0, 300);

/* Een zaak met een beheerder, en wat haar balie uit Werk OS laat zien. */
async function wereld(env) {
  const f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI', ...env });
  const w = { f, eigen: f.eigenaar.context, W: f.eigenaar.context.werkruimte };
  w.inlog = async () => { w.manager = (await f.api('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token; assert.ok(w.manager, 'de beheerder van de zaak logt in'); };
  w.goed = async (pad, body, token) => { const r = await f.api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + kort(r)); return r.body; };
  w.balie = async () => (await w.goed(M + 'balie', {}, w.manager)).voorstellen || [];
  w.uitWerkOs = async () => (await w.balie()).filter((v) => ['tickets', 'projecten', 'kansen'].includes(v.uitgang));
  w.vraag = async () => { for (const a of ['support/antwoorden', 'pipeline/opvolgen', 'delivery/updates']) await w.goed(M + a, {}, w.manager); };
  w.meelezen = (stand, context = w.eigen, token) => f.api('/api/bedrijf/werkruimte/zaakafdelingen', { ...context, stand }, token);
  w.stand = async (context = w.eigen) => (await w.goed('/api/bedrijf/uitgaven', { ...context })).zaakLeest;
  w.ticket = async (onderwerp, extra, context = w.eigen) => (await w.goed('/api/bedrijf/ticket/maak',
    { ...context, onderwerp, tekst: 'Sinds vanochtend.', melder: 'Rode Vos', prioriteit: 'hoog', ...extra })).ticket.id;
  /* Faalt de opzet hier, dan krijgt de toets nooit een `f` om te sluiten en bleef
     de server draaien: `node --test` hing dan tot iemand hem afbrak. */
  try {
    await w.inlog();
    await w.goed(M + 'dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, w.manager);
  } catch (e) { await f.sluit(); throw e; }
  return w;
}
/* Een extra account aan een lid van de werkruimte; geeft de inlog van dat account terug. */
async function koppelAccount(w, lid) {
  const email = 'lid-' + crypto.randomUUID() + '@example.test';
  const reg = await w.f.api('/api/auth/register', { name: 'Tweede lid', email, password: 'Test-werkgever-123!',
    phone: '0612345679', geboortedatum: '1986-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(reg.status, 200, kort(reg));
  await w.goed('/api/bedrijf/lid/koppel', lid.context, reg.body.token);
  return reg.body.token;
}

test('1. Support en Delivery vinden de werkruimte van de zaak via de keten, en pas als zij dat aanzet', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, W } = w;
  try {
    /* Werk in de werkruimte: een open ticket en een lopende opdracht met een klant. */
    const ticketId = await w.ticket('De lift staat stil');
    await f.maakWerk('Klant Een');

    /* Een VREEMDE werkruimte met ook een open ticket: hij hangt aan niets. */
    const vreemd = await f.maakRuimte('Een heel ander bedrijf');
    const beheerV = { werkruimte: vreemd.werkruimte, beheerToken: vreemd.beheerToken };
    const lidV = await w.goed('/api/bedrijf/lid/aanmeld', { werkruimte: vreemd.werkruimte, naam: 'Vreemde' });
    await w.goed('/api/bedrijf/lid/besluit', { ...beheerV, lidId: lidV.lidId, akkoord: true });
    await w.goed('/api/bedrijf/lid/rollen', { ...beheerV, lidId: lidV.lidId, rollen: ['directie'] });
    const ctxV = { werkruimte: vreemd.werkruimte, lidToken: lidV.lidToken };
    const ticketV = await w.ticket('GEHEIM-TICKET-ZETA', { tekst: 'Vertrouwelijk.', melder: 'Stille Uil', prioriteit: 'normaal' }, ctxV);

    await w.vraag();
    assert.deepEqual(await w.uitWerkOs(), [], 'zolang de werkruimte niet aan de zaak hangt, leest de zaak er niets uit');

    /* De keten, langs de echte routes (test/lib/ondernemen-verkoper.js). Die is
       gelegd om tekenlimieten te laten meetellen, en deelt dus nog niets. */
    const v = await verkoper(f);
    await w.vraag();
    assert.deepEqual(await w.uitWerkOs(), [], 'een koppeling alleen geeft de zaak geen klantvragen');
    assert.deepEqual([(await w.stand()).stand, (await w.stand()).zaak], ['uit', null]);

    /* Het toegangsbeeld van de ondernemer ziet haar wel, langs dezelfde keten. */
    const beeld = await w.goed('/api/onderneming/toegang', { id: v.onderneming }, v.token);
    assert.deepEqual(beeld.toegang.delen.filter((d) => d.soort === 'werkruimte').map((d) => d.code), [W]);
    /* En `onderneming.werkruimte`, de koppeling voor de contractklok, opent de afdelingen niet. */
    await w.goed('/api/onderneming/werkruimte', { id: v.onderneming, code: W }, v.token);
    await w.vraag();
    assert.deepEqual(await w.uitWerkOs(), []);

    /* WIE MAG HET AANZETTEN: de eigenaar van de entiteit, en niemand anders. */
    const hr = await f.lid('Hanna', ['hr']), directie = await f.lid('Dirk', ['directie']);
    assert.equal((await w.meelezen('misschien')).status, 400);
    assert.equal((await w.meelezen('aan', f.beheer)).status, 403, 'een beheer-token heeft geen gezicht');
    assert.equal((await w.meelezen('aan', hr.context)).status, 403, 'zonder het recht om de werkruimte te beheren');
    assert.equal((await w.meelezen('aan', directie.context)).status, 409, 'een lid zonder RTG-account bezit geen entiteit');
    await koppelAccount(w, directie);
    assert.equal((await w.meelezen('aan', directie.context)).status, 404, 'een directielid dat de entiteit niet bezit');
    assert.equal((await w.stand()).stand, 'uit', 'geen van die pogingen zette iets aan');
    /* En wie de entiteit WEL bezit, maar geen zaak beheert: de vreemde werkruimte met een eigen bv. */
    const inlogV = await koppelAccount(w, { context: ctxV });
    const bv = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Vreemde BV', land: 'NL', rechtsvorm: 'bv' }, inlogV)).entiteit.id;
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...ctxV, entiteitId: bv });
    const zonderZaak = await w.meelezen('aan', ctxV);
    assert.equal(zonderZaak.status, 409, kort(zonderZaak));
    assert.match(zonderZaak.body.error, /geen zaak die u nu beheert/);
    assert.equal((await w.stand(ctxV)).stand, 'uit');
    const aan = await w.meelezen('aan');
    assert.equal(aan.status, 200, kort(aan));
    assert.deepEqual([aan.body.zaakLeest.stand, aan.body.zaakLeest.zaak], ['aan', 'KIKUNOI']);
    assert.match(aan.body.let, /open tickets zonder antwoord, kansen in de fase offerte en lopende projecten/, 'het antwoord zegt wat er gedeeld wordt');

    /* Nu het eigen ticket op de balie, en het vreemde niet. */
    await w.vraag();
    const tickets = (await w.balie()).filter((x) => x.uitgang === 'tickets');
    assert.equal(tickets.length, 1, 'precies het ene open ticket van de eigen werkruimte: ' + JSON.stringify(tickets.map((x) => x.gastlijn)));
    const t = tickets[0];
    assert.equal(t.gastlijn.key, 'ticket:' + W + ':' + ticketId, 'de sleutel draagt de werkruimte');
    assert.equal(t.gastlijn.gast, 'Rode Vos');
    assert.equal(JSON.stringify(await w.balie()).includes('GEHEIM-TICKET-ZETA'), false, 'het ticket van de vreemde werkruimte komt nergens voor');

    /* Goedkeuren zet het antwoord in Werk OS, in dit ticket. */
    await w.goed(M + 'balie/beslis', { id: t.id, actie: 'aanpassen', concept: 'Wij sturen vandaag een monteur.' }, w.manager);
    const goed = await w.goed(M + 'balie/beslis', { id: t.id, actie: 'goedkeuren', versie: 2 }, w.manager);
    assert.equal(goed.voorstel.uitgevoerd, true, JSON.stringify(goed.voorstel).slice(0, 300));
    assert.match(goed.voorstel.uitkomst, /eerste reactie op het ticket gezet in Werk OS/);
    /* Werk OS telt de reacties zelf: na een tweede reactie van een mens staan er
       twee, dus het goedgekeurde antwoord staat in DIT ticket. */
    const terug = await w.goed('/api/bedrijf/ticket/reageer', { ...w.eigen, ticketId, tekst: 'Monteur is onderweg.' });
    assert.equal(terug.reacties, 2, 'het goedgekeurde antwoord en deze reactie');
    assert.equal(terug.sla.reactieGehaald, true, 'de reactieklok stond al stil door het goedgekeurde antwoord');
    await w.vraag();
    assert.equal((await w.balie()).filter((x) => x.uitgang === 'tickets' && x.status === 'wacht').length, 0, 'een beantwoord ticket komt niet terug');

    /* Delivery ziet het lopende project met zijn klant. */
    const projecten = (await w.balie()).filter((x) => x.uitgang === 'projecten');
    assert.equal(projecten.length, 1, 'het lopende project van de eigen werkruimte');
    assert.equal(projecten[0].project.klant, 'Klant Een');
    assert.ok(projecten[0].project.id.startsWith(W + ':'), 'ook het projectnummer draagt de werkruimte');

    /* Het vreemde ticket is nooit aangeraakt. */
    const vreemdTerug = await w.goed('/api/bedrijf/ticket/reageer', { ...ctxV, ticketId: ticketV, tekst: 'Eerste echte reactie.' });
    assert.equal(vreemdTerug.reacties, 1, 'niemand schreef eerder in het ticket van de vreemde werkruimte');

    /* Tot slot: hij houdt zijn bv en zijn plek in de werkruimte, maar beheert de zaak niet
       meer. Uitzetten kan hij nog, aanzetten niet. */
    const plek = (await w.goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find((x) => x.name === 'Test ondernemer');
    await w.goed('/api/supplier/staff/remove', { staffId: plek.id }, w.manager);
    assert.equal((await w.meelezen('uit')).status, 200);
    const nee = await w.meelezen('aan');
    assert.equal(nee.status, 409, kort(nee)); assert.match(nee.body.error, /geen zaak die u nu beheert/);
  } finally { await f.sluit(); }
});

test('2. uitzetten, losmaken en vertrekken: de zaak leest meteen niets meer, ook niet wat er al op haar balie lag', { timeout: 240000 }, async () => {
  const w = await wereld(), { f } = w;
  try {
    const v = await verkoper(f), collega = await f.lid('Cor', ['directie']);
    await w.ticket('Lekkage GEHEIM-X', { tekst: 'De kelder GEHEIM-X loopt vol.' });
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await w.vraag();
    const open = async () => (await w.uitWerkOs())[0];
    const zichtbaar = async (wat) => { const x = await open(); assert.equal(x.bronDicht, undefined, wat); assert.match(x.gastlijn.vraag, /GEHEIM-X/, wat); };
    const verborgen = async (wat) => {
      const lijst = await w.balie(), x = lijst.find((y) => y.uitgang === 'tickets');
      assert.equal(x.bronDicht, true, wat);
      assert.equal(JSON.stringify(lijst).includes('GEHEIM-X'), false, wat);
      assert.equal(JSON.stringify(lijst).includes('Rode Vos'), false, wat);
      for (const actie of ['goedkeuren', 'aanpassen']) {
        const r = await f.api(M + 'balie/beslis', { id: x.id, actie, concept: 'Toch.' }, w.manager);
        assert.equal(r.status, 409, wat + ' ' + actie); assert.match(r.body.error, /alleen afwijzen/);
      }
      await w.vraag();
      assert.equal((await w.uitWerkOs()).length, 1, wat + ': er komt ook niets nieuws bij');
    };
    await zichtbaar('aangezet');

    /* Uitzetten mag iedereen die de werkruimte beheert, ook wie de entiteit niet bezit. */
    const uit = await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...collega.context, stand: 'uit' });
    assert.equal(uit.zaakLeest.stand, 'uit');
    await verborgen('uitgezet door een collega');
    assert.equal((await w.meelezen('uit')).status, 200, 'nog eens uitzetten verandert niets');

    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await zichtbaar('weer aangezet: er was niets gewist');

    /* Losmaken en dezelfde entiteit er weer aan: dat is geen nieuwe toestemming. */
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...w.eigen, entiteitId: '' });
    await verborgen('losgemaakt van de entiteit');
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...w.eigen, entiteitId: v.entiteit });
    assert.equal((await w.stand()).stand, 'uit', 'opnieuw koppelen zet het meelezen niet terug');
    await verborgen('opnieuw gekoppeld zonder keuze');
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await zichtbaar('opnieuw gekozen');

    /* Omhangen naar een tweede bv en weer terug is ook geen nieuwe toestemming. De keuze
       draagt het nummer van de entiteit; bleef zij staan, dan ging zij bij het terughangen
       vanzelf weer op, zonder dat iemand iets had aangezet. */
    const tweedeBv = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Tweede BV', land: 'NL', rechtsvorm: 'bv' }, v.token)).entiteit.id;
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...w.eigen, entiteitId: tweedeBv });
    assert.equal((await w.stand()).stand, 'uit', 'aan een andere bv gehangen');
    await verborgen('aan een andere bv gehangen');
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...w.eigen, entiteitId: v.entiteit });
    assert.equal((await w.stand()).stand, 'uit', 'terug bij de eerste bv: de oude keuze komt niet vanzelf terug');
    await verborgen('terug bij de eerste bv zonder nieuwe keuze');
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await zichtbaar('en weer gekozen');

    /* De rol verloopt, en komt terug. */
    const rol = (rollen) => w.goed('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen });
    await rol(['hr']);
    assert.equal((await w.stand(collega.context)).stand, 'vervallen', 'de werkruimte ziet dat de keuze niet meer opgaat');
    await verborgen('zonder het recht om de werkruimte te beheren');
    /* Wie hem het recht teruggeeft, zet daarmee niet ook zijn keuze weer aan. */
    await rol(['directie']);
    const terug = await w.stand(collega.context);
    assert.equal(terug.stand, 'vervallen'); assert.match(terug.uitleg, /tussendoor/, 'en de werkruimte leest waarom');
    await verborgen('met het recht terug, maar zonder nieuwe keuze');
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await zichtbaar('opnieuw gekozen na zijn terugkeer');
    /* Dezelfde rol nog eens zetten, met een rol erbij, is geen onderbreking. */
    await rol(['directie', 'hr']);
    await zichtbaar('zijn rol is alleen opnieuw bewaard');

    /* Uit dienst: dit is de gewone manier waarop zo'n koppeling ongemerkt blijft hangen. */
    await w.goed('/api/bedrijf/lid/uit-dienst', { ...f.beheer, lidId: f.eigenaar.id, reden: 'Vertrokken' });
    assert.equal((await w.stand(collega.context)).stand, 'vervallen');
    await verborgen('de eigenaar is uit dienst');
    const beeld = await w.goed('/api/onderneming/toegang', { id: v.onderneming }, v.token);
    assert.equal(beeld.toegang.werkruimte, false, 'en hij ziet zelf ook niet meer wie er in die werkruimte zit');
    await w.goed('/api/bedrijf/lid/besluit', { ...f.beheer, lidId: f.eigenaar.id, akkoord: true });
    assert.equal((await w.stand(collega.context)).stand, 'vervallen');
    await verborgen('weer toegelaten door een collega, zonder dat hij zelf iets koos');

    /* Afwijzen kan nog wel: de zaak moet haar balie leeg kunnen maken. */
    const nee = await w.goed(M + 'balie/beslis', { id: (await open()).id, actie: 'afwijzen' }, w.manager);
    assert.equal(nee.voorstel.status, 'afgewezen');
    assert.equal(JSON.stringify(nee).includes('GEHEIM-X'), false);
  } finally { await f.sluit(); }
});

test('3. wie geen beheerder van de zaak meer is, opent haar niets meer; een offerte die tien dagen stil ligt komt op de balie', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, W } = w;
  try {
    await verkoper(f);
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    /* Een offerte uit het gewone ondernemersscherm: vraag, dan voorstel. De klant beslist nog. */
    const aanbodId = (await f.doe('aanbod', { naam: 'Cursus', soort: 'dienst', prijswijze: 'vast', bedragMinor: 9000, locatie: 'Haarlem' })).body.aanbodId;
    const projectId = (await f.doe('vraag', { aanbodId, klant: 'Klant Stil', vraag: 'Een cursus' })).body.projectId;
    const stap = await f.doe('stap', { projectId, versie: 1, stap: 'voorstel', bedragMinor: 9000, toelichting: 'Een dagdeel' });
    assert.equal(stap.status, 200, kort(stap));
    await w.vraag();
    assert.deepEqual(await w.uitWerkOs(), [], 'een offerte van vandaag krijgt geen herinnering, en een klant die nog niets besloot geen stand van zijn project');

    await f.herstart({ RTG_KLOK: '+11d' });
    await w.inlog();
    await w.vraag();
    const [kans, ...rest] = await w.uitWerkOs();
    assert.deepEqual(rest, []);
    assert.equal(kans.uitgang, 'kansen');
    assert.equal(kans.kans.klant, 'Klant Stil');
    assert.ok(kans.kans.id.startsWith(W + ':'));
    assert.match(kans.concept, /offerte/);
    assert.ok(Date.parse(kans.op) - Date.now() > 10 * DAG, 'de klok van het huis staat elf dagen vooruit');

    /* Zijn plek bij de zaak eindigt. Dat gebeurt op het personeelsscherm van de zaak,
       waar niemand aan een werkruimte denkt. */
    const team = (await w.goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff;
    const plek = team.find((x) => x.name === 'Test ondernemer');
    assert.ok(plek, 'hij staat in het team: ' + JSON.stringify(team).slice(0, 200));
    await w.goed('/api/supplier/staff/remove', { staffId: plek.id }, w.manager);
    const na = (await w.balie()).find((x) => x.id === kans.id);
    assert.equal(na.bronDicht, true, 'geen beheerder van de zaak meer: zijn werkruimte spreekt niet meer voor haar');
    assert.equal(JSON.stringify(na).includes('Klant Stil'), false);
  } finally { await f.sluit(); }
});

test('3b. verwijdert hij zijn account, dan leest de zaak ook niets meer: zijn plek in haar team staat er dan nog', { timeout: 240000 }, async () => {
  const w = await wereld(), { f } = w;
  try {
    const v = await verkoper(f), collega = await f.lid('Cor', ['directie']);
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await w.ticket('Lekkage GEHEIM-V', { tekst: 'De kelder GEHEIM-V loopt vol.' });
    await w.vraag();
    assert.equal((await w.stand(collega.context)).stand, 'aan');
    assert.match(JSON.stringify(await w.uitWerkOs()), /GEHEIM-V/, 'tegenproef: tot nu toe leest de zaak mee');

    await w.goed('/api/privacy/delete', {}, v.token);
    const team = (await w.goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff;
    assert.ok(team.some((x) => x.name === 'Test ondernemer'), 'het team van de zaak noemt hem nog; daarom telt die plek alleen niet');
    assert.equal((await w.stand(collega.context)).stand, 'vervallen', 'de werkruimte ziet dat de keuze niet meer opgaat');
    await w.ticket('Nog een GEHEIM-V', {}, collega.context);
    await w.vraag();
    const na = await w.uitWerkOs();
    assert.deepEqual(na.map((x) => x.bronDicht), [true], 'het oude voorstel zwijgt en er komt niets bij');
    assert.doesNotMatch(JSON.stringify(na), /GEHEIM-V|Rode Vos/);
  } finally { await f.sluit(); }
});

test('4. een werkruimte die dichtgaat zwijgt, en wordt zij vernietigd dan is ook de kopie op de balie weg', { timeout: 240000 }, async () => {
  const w = await wereld({ RTG_STORE: 'json' }), { f, W } = w;
  try {
    await verkoper(f);
    await w.ticket('Lekkage GEHEIM-Y', { tekst: 'De kelder GEHEIM-Y loopt vol.' });
    await w.ticket('Sleutel GEHEIM-Z', { tekst: 'Ik ben mijn sleutel GEHEIM-Z kwijt.', melder: 'Grijze Wolf' });
    /* En een offerte uit het ondernemersscherm; welke dag die telt, staat straks in de opslag. */
    const aanbodId = (await f.doe('aanbod', { naam: 'Cursus', soort: 'dienst', prijswijze: 'vast', bedragMinor: 9000, locatie: 'Haarlem' })).body.aanbodId;
    const projectId = (await f.doe('vraag', { aanbodId, klant: 'Klant Later', vraag: 'Een cursus' })).body.projectId;
    const offerteOm = Date.now();
    assert.equal((await f.doe('stap', { projectId, versie: 1, stap: 'voorstel', bedragMinor: 9000, toelichting: 'Een dagdeel' })).status, 200);
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await w.vraag();
    const [een] = await w.uitWerkOs();
    await w.goed(M + 'balie/beslis', { id: een.id, actie: 'goedkeuren' }, w.manager);
    const tekst = async () => JSON.stringify(await w.uitWerkOs());

    const inTechniek = async () => (await w.goed('/api/techniek/inloggen', { login: 'rahul', wachtwoord: 'Imran' })).token;
    let tech = await inTechniek();
    const org = 'ORG-KETENPROEF';
    await w.goed('/api/techniek/tenant', { org, naam: 'Ketenproef' }, tech);
    await w.goed('/api/techniek/tenant/bind', { org, soort: 'werkruimte', code: W }, tech);
    await w.goed('/api/techniek/tenant/levensloop', { org, naar: 'opzegging', reden: 'De klant stopt.' }, tech);
    assert.match(await tekst(), /GEHEIM-Y/, 'tijdens de opzegtermijn werkt alles nog');
    await w.goed('/api/techniek/tenant/levensloop', { org, naar: 'bewaring', reden: 'Uitloop.', bewaardagen: 30 }, tech);
    assert.doesNotMatch(await tekst(), /GEHEIM|Rode Vos|Grijze Wolf/, 'in bewaring kan geen medewerker er meer bij, en de zaak dus ook niet');

    /* Eerst netjes stoppen: een harde stop laat de laatste schrijfronde niet meer op
       schijf komen. Meteen de tegenproef van de laatste regel van deze toets. */
    const bewaard = await f.opslag();
    assert.match(bewaard, /GEHEIM-Y/, 'verborgen is nog niet gewist: in de opslag staat het er nog');
    /* De stilte van een offerte telt vanaf de dag dat hij de deur uitging, en niet vanaf de
       eerste vraag van de klant (bedrijf/zaakwerk.js leest deze regel). */
    const kans = Object.values(JSON.parse(bewaard).werkruimtes[W].kansen).find((k) => k.klant === 'Klant Later');
    assert.deepEqual(kans.historie.map((h) => [h.van, h.naar]), [['lead', 'offerte']]);
    assert.ok(Date.parse(kans.historie[0].at) >= offerteOm && Date.parse(kans.at) <= offerteOm, 'de dag van de offerte, niet die van de vraag');
    await f.herstart({ RTG_KLOK: '+31d' });
    await w.inlog(); tech = await inTechniek();
    const weg = await w.goed('/api/techniek/tenant/vernietig', { org }, tech);
    assert.equal(weg.bewijs.kopieenBijZaken, 2, 'het bewijs telt ook wat er bij de zaak lag: ' + JSON.stringify(weg.bewijs).slice(0, 300));
    assert.doesNotMatch(JSON.stringify(weg), /GEHEIM|Rode Vos|Grijze Wolf/, 'en draagt zelf geen inhoud');
    /* Verborgen of gewist ziet er op het scherm hetzelfde uit; daarom hier de opslag zelf. */
    const na = await w.uitWerkOs();
    assert.deepEqual(na.map((v) => v.status).sort(), ['afgewezen', 'goedgekeurd'], 'wat de zaak besloot blijft; wat wachtte vervalt');
    const opslag = await f.opslag();
    assert.ok(opslag.includes(een.id), 'de opslag is gelezen: het voorstel zelf staat er nog');
    assert.equal(/GEHEIM-[YZ]|Grijze Wolf/.test(opslag), false, 'nergens in de opslag staat nog wat de melders schreven');
  } finally { await f.sluit(); }
});

test('5. aan, uit, aan, uit binnen een paar tellen: het laatste woord telt, en het antwoord zegt wat er staat', { timeout: 240000 }, async () => {
  /* De laag die een dubbele tik opvangt, speelde een woordelijk gelijk verzoek
     vijf seconden lang het oude antwoord terug. Bij een schakelaar is dat een
     leugen: "Geen zaak leest mee", terwijl de zaak doorlas. */
  const w = await wereld(), { f } = w;
  try {
    const v = await verkoper(f);
    await w.ticket('De verwarming tikt');
    for (const stand of ['aan', 'uit', 'aan', 'uit']) {
      const r = await w.meelezen(stand);
      assert.equal(r.status, 200, kort(r)); assert.equal(r.body.herhaald, undefined, stand + ' is echt uitgevoerd');
      assert.equal(r.body.zaakLeest.stand, stand); assert.equal((await w.stand()).stand, stand, 'het scherm van de werkruimte leest hetzelfde');
    }
    await w.vraag();
    assert.deepEqual(await w.uitWerkOs(), [], 'na de laatste "uit" leest de zaak niets');

    /* Hetzelfde voor de koppeling met de entiteit zelf: loskoppelen is loskoppelen. */
    const koppel = (entiteitId) => f.api('/api/bedrijf/werkruimte/entiteit', { ...w.eigen, entiteitId });
    await w.meelezen('aan');
    for (const id of ['', v.entiteit, '']) { const r = await koppel(id); assert.equal(r.status, 200, kort(r)); }
    assert.equal((await w.meelezen('aan')).status, 409, 'er hangt echt geen entiteit meer aan');
  } finally { await f.sluit(); }
});

test('5b. dezelfde entiteit nog eens koppelen verandert niets, en het antwoord zegt hoe het meelezen nu staat', { timeout: 240000 }, async () => {
  /* De keuzelijst begint bij de entiteit die er al aan hangt. Wie dan op de knop drukte, las
     "leest hierdoor niet mee" terwijl het meelezen aan stond en aan bleef. */
  const w = await wereld(), { f } = w;
  try {
    const v = await verkoper(f);
    const koppel = (entiteitId) => w.goed('/api/bedrijf/werkruimte/entiteit', { ...w.eigen, entiteitId });
    const regels = async () => (await w.goed('/api/bedrijf/journaal', { ...w.eigen, wat: 'entiteit-gekoppeld', reden: 'Nakijken.' })).regels.length;
    const nogEens = async (stand, woorden) => {
      const voor = await w.stand();
      assert.equal(voor.stand, stand);
      const r = await koppel(v.entiteit);
      assert.deepEqual([r.ok, r.entiteitId, r.ongewijzigd], [true, v.entiteit, true], stand);
      assert.equal(r.let, 'Er is niets gewijzigd. Deze werkruimte hangt aan uw entiteit Testbedrijf BV. Meelezen door uw zaak ' + woorden + '. ' + voor.uitleg);
      assert.deepEqual(await w.stand(), voor, stand + ': de stand is dezelfde gebleven');
    };
    assert.equal(await regels(), 1);
    await nogEens('uit', 'staat uit');
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });
    await nogEens('aan', 'staat aan');
    for (const rollen of [['hr'], ['directie']]) await w.goed('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen });
    await nogEens('vervallen', 'is vervallen');
    assert.equal(await regels(), 1, 'wat niet gebeurde, staat ook niet in het journaal');

    /* Een andere entiteit is wel een nieuwe koppeling, en daar leest de zaak echt niet mee. */
    const tweede = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Tweede BV', land: 'NL', rechtsvorm: 'bv' }, v.token)).entiteit.id;
    const om = await koppel(tweede);
    assert.equal(om.ongewijzigd, undefined);
    assert.match(om.let, /^Gekoppeld\. .*leest hierdoor niet mee; dat zet u apart aan\. Wat bij de vorige entiteit was gekozen/);
    assert.deepEqual([(await w.stand()).stand, await regels()], ['uit', 2]);
  } finally { await f.sluit(); }
});

test('6. wat langs een andere weg in de werkruimte komt, klopt ook: de werkbalk, de mail en een tijdelijke rol', { timeout: 240000 }, async () => {
  const w = await wereld(), { f } = w;
  try {
    const v = await verkoper(f);
    await w.goed('/api/bedrijf/werkruimte/zaakafdelingen', { ...w.eigen, stand: 'aan' });

    /* De werkbalk zette alleen een `titel`; de afdeling leest een onderwerp. */
    const { plan } = await w.goed('/api/bedrijf/handeling/plan', { ...w.eigen, bedoeling: 'maak een ticket: Kapotte lamp in de hal' });
    const bon = await w.goed('/api/bedrijf/handeling/doe', { ...w.eigen, planId: plan.id, bevestiging: plan.bevestiging });
    await w.vraag();
    const [t] = await w.uitWerkOs();
    assert.equal(t.gastlijn.afdeling, 'Kapotte lamp in de hal', 'het onderwerp van een ticket uit de werkbalk staat op de balie');
    /* De balie valt terug op de titel; het journaal van Werk OS zelf doet dat niet. */
    const ticketId = JSON.stringify(bon).match(/"soort":"ticket","id":"([^"]+)"/)[1];
    await w.goed('/api/bedrijf/ticket/sluit', { ...w.eigen, ticketId, oplossing: 'Lamp vervangen.' });
    const regels = (await w.goed('/api/bedrijf/journaal', { ...w.eigen, wat: 'ticket-gesloten', reden: 'Nakijken wat er in het journaal staat.' })).regels;
    assert.ok(JSON.stringify(regels).includes('Kapotte lamp in de hal'), 'en in het journaal van de werkruimte: ' + JSON.stringify(regels).slice(0, 300));

    /* Een prioriteit zonder norm liet het hele ticketscherm omvallen. */
    const post = await f.api('/api/bedrijf/post/omzetten', { ...w.eigen, soort: 'ticket', berichtId: 'x', prioriteit: 'URGENT!' }, v.token);
    assert.equal(post.status, 400, kort(post));
    assert.match(post.body.error, /Kies een prioriteit: /);

    /* Een datum die geen datum is, laat een tijdelijke rol nooit aflopen. */
    const hr = await f.lid('Hanna', ['hr']);
    for (const tot of ['31-12-2026', '2026-13-01', '2026-02-30', 'morgen']) {
      const r = await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: hr.id, rollen: [{ id: 'directie', van: '2026-01-01', tot }] });
      assert.equal(r.status, 400, tot + ' ' + kort(r)); assert.match(r.body.error, /is geen datum/);
      /* Hetzelfde met een datum voor alle rollen tegelijk, buiten de lijst om. */
      const los = await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: hr.id, rollen: ['directie'], van: '2026-01-01', tot });
      assert.equal(los.status, 400, tot + ' ' + kort(los)); assert.match(los.body.error, /is geen datum/);
    }
    assert.equal((await w.meelezen('uit', hr.context)).status, 403, 'geen van die pogingen gaf haar het recht om de werkruimte te beheren');
    await w.goed('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: hr.id, rollen: [{ id: 'directie', van: '2026-01-01', tot: '2999-01-01' }] });
    assert.equal((await w.meelezen('uit', hr.context)).status, 200, 'een geldende tijdelijke rol geeft het recht wel');
    await w.goed('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: hr.id, rollen: [{ id: 'directie', van: '2026-01-01', tot: '2026-02-01' }] });
    assert.equal((await w.meelezen('uit', hr.context)).status, 403, 'en eenmaal afgelopen niet meer');

    /* En de schermen van de onderneming openen met een zaak EN een werkruimte eraan.
       Tot 22 december 2026 gaf elke onderneming met een zaak hier een 500: de
       poort die de stappen naar de eerste klant telt, werd nooit doorgegeven. */
    for (const pad of ['dagbeeld', 'eersteklant', 'beeld', 'toegang']) await w.goed('/api/onderneming/' + pad, { id: v.onderneming }, v.token);
    const eerste = await w.goed('/api/onderneming/eersteklant', { id: v.onderneming }, v.token);
    assert.ok(JSON.stringify(eerste).includes('poort:'), 'de stappen van de poort tellen mee: ' + JSON.stringify(eerste).slice(0, 200));
  } finally { await f.sluit(); }
});

