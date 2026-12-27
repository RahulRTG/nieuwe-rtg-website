/* VERGETEN -- blijft er na "verwijder mijn gegevens" echt niets achter?

   Het recht op vergetelheid (AVG art. 17) is makkelijk te BELOVEN en moeilijk
   waar te maken in een systeem dat gegroeid is. De verwijderroute is ooit
   geschreven toen er een handvol takken in de database stonden; inmiddels zijn
   het er ruim honderdvijftig. Elke nieuwe functie die iets onder de sleutel van
   een lid wegschrijft, is een nieuwe plek waar dat lid kan blijven staan --
   zonder dat iemand het merkt, want niets faalt.

   Deze test doet daarom niet wat de verwijderroute zegt te doen, maar kijkt na
   afloop met een bezem door de HELE database: komt de sleutel of de codenaam
   van het verwijderde lid nog ergens voor? Zo ja, dan staat hier welke tak.

   Zo blijft de belofte meegroeien met het systeem in plaats van erachteraan.

   Draai los: node --test test/vergeten.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
// de strenge poort mag de stderr van onze eigen server meelezen
const { bewaakKind, maakBetaaldRtgTestaccount } = require('./helper');
// de wandeling langs de zaken, gedeeld met test/vergeten-zaken-route.test.js
const { openZaken, laatSporen, leefDoor } = require('./lib/zaaksporen');
// en langs wat een zaak zelf bijhoudt, gedeeld met test/vergeten-zaakdossiers-route.test.js
const { openDossiers, laatDossiers, leefDoorDossiers } = require('./lib/zaakdossiers');
const { laatEigenSporen } = require('./lib/eigensporen');   // en langs wat van haar zelf is

const PORT = 4700 + Math.floor(Math.random() * 80);
const BASE = 'http://127.0.0.1:' + PORT;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-'));
const SERVER = path.join(__dirname, '..', 'server', 'server.js');

let kind, token = null, tokenB = null, codenaam = null, sleutel = null;
let bestandenVoor = [], bestandenVanWilma = [];
/* Woorden die zij zelf intypte. De bezem zocht alleen naar WIE zij was; wat zij schreef
   ("mijn zoon kreeg noten") kon blijven staan zonder dat er iets zakte. */
const merkwoorden = [];
let zaken = null;
const NAAM = 'Wilma Wegduiker';
const MAIL = 'wilma@vergeten.test';

/* Een piepklein maar geldig PNG (1x1, transparant). Groot genoeg om door de
   Ontsmetter en de mediastore te komen, klein genoeg om hier te staan. */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/* Wat staat er op SCHIJF? De bezem hieronder leest db.json, maar de zwaarste
   persoonsgegevens staan daar niet in -- daar staat alleen een verwijzing naar
   een los, versleuteld bestand in DATA_DIR/media (Salon-foto's, snaps,
   site-beelden), DATA_DIR/bestanden (de kluis) of DATA_DIR/uploads (de
   paspoortscans en selfies). Die mappen waren nooit onderdeel van deze test, en
   precies daar bleef alles staan.

   'uploads' is er als laatste bij gekomen, en dat was de ergste: elke upload
   schreef een NIEUW bestand met een tijdstempel terwijl de database er maar EEN
   onthield, en de selfienaam stond in member_state -- die rij verdwijnt mee met
   het account, dus na deleteUser was hij niet eens meer te lezen. Een lid dat
   drie keer een scherpere foto probeerde (wat de afwijzingsmail letterlijk
   aanraadt) liet twee paspoortscans en een selfie achter, en kreeg "ok: true". */
function opSchijf() {
  const uit = [];
  for (const map of ['media', 'bestanden', 'uploads']) {
    const p = path.join(TMP, map);
    let namen = [];
    try { namen = fs.readdirSync(p); } catch (e) { namen = []; }
    for (const n of namen) uit.push(path.join(p, n));
  }
  return uit;
}

const wacht = (ms) => new Promise(r => setTimeout(r, ms));

/* WACHTEN TOT IETS WAAR IS, in plaats van een ronde getal gokken.

   Drie plekken in dit bestand wachtten op "de opslag laten landen" of "de bezem
   zijn werk laten doen" met 400 of 600 ms. Dat is een gok die twee kanten op
   fout gaat: op deze machine bijna altijd te lang, en op een trage machine te
   kort -- en dan meldt deze toets dat een bestand nog op schijf staat terwijl
   het wegschrijven nog liep, of juist dat er niets is terwijl het er zo komt.
   Bij een toets over VERGETEN WORDEN is dat het slechtste soort onbetrouwbaar:
   allebei de uitslagen zeggen iets zwaars dat niet waar hoeft te zijn.

   totdat() vraagt het gewoon opnieuw tot het antwoord er is, met een ruim
   budget en een leesbare fout als het niet gebeurt. */
async function totdat(wat, kijk, ms) {
  const eind = Date.now() + (ms || 15000);
  for (;;) {
    let uit = null;
    try { uit = kijk(); } catch (e) { uit = null; }
    if (uit) return uit;
    if (Date.now() >= eind) throw new Error('wachtte ' + (ms || 15000) + 'ms tot ' + wat + ', en dat gebeurde niet');
    await wacht(25);
  }
}
function post(pad, body, tok) {
  const h = { 'Content-Type': 'application/json' };
  if (tok) h.Authorization = 'Bearer ' + tok;
  return fetch(BASE + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
}

/* Voor een stap die MOET landen: een spoor dat er niet komt, bewijst later niets. */
async function lukt(pad, body, tok) {
  const r = await post(pad, body, tok);
  const tekst = await r.text();
  assert.equal(r.status, 200, pad + ' landt: ' + tekst.slice(0, 240));
  return JSON.parse(tekst);
}

/* RTG_DEMO=1 is hier nodig en het staat er met reden. Deze toets heeft een
   CATALOGUS nodig (een partner om sporen bij achter te laten). Sinds de
   livegang-schoonmaak is gerepareerd, staat er in een niet-demo-database geen
   enkele geseede partner meer -- dat is de bedoeling en niet een gebrek. Een
   toets die een catalogus nodig heeft, moet dus om de demostand vragen. Wat
   deze toets bewijst verandert er niet door: hij werkt met leden die hij zelf
   registreert. */
test('een lid aanmaken dat overal sporen achterlaat', async () => {
  /* RTG_STORE=json is hier een bewuste testkeuze, geen omweg. Een verse
     installatie draait op SQLite (store.db), en die inhoud is exact dezelfde --
     alleen het doosje verschilt. Met de JSON-opslag kan de bezem hieronder
     rechtstreeks lezen wat er op schijf staat, zonder dat de test een
     databaseschema hoeft te kennen dat met elke functie kan veranderen. */
  kind = spawn(process.execPath, [SERVER], {
    env: { ...process.env, NODE_ENV: 'test', RTG_BEZITSBEWIJS: 'aanbevolen', PORT: String(PORT), RTG_DATA_DIR: TMP,
      SMTP_URL: '', RTG_DEMO: '1', RTG_STORE: 'json' },
    // stderr naar 'pipe' zodat de strenge poort meeleest (zie helper.bewaakKind)
    stdio: ['ignore', 'ignore', 'pipe']
  });
  bewaakKind(kind);
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(BASE + '/api/health')).ok) break; } catch (e) {}
    await wacht(200);
  }

  const reg = await post('/api/auth/register', {
    name: NAAM, email: MAIL, phone: '0611111111', password: 'geheim12345',
    geboortedatum: '1988-05-05', tier: 'rtg', pasApp: 'rtg'
  });
  assert.equal(reg.status, 200, 'registreren lukt');
  token = (await reg.json()).token;
  maakBetaaldRtgTestaccount(TMP, MAIL);

  /* Een TWEEDE lid, en niet als decor: zonder iemand anders is "alleen zij ziet
     haar cadeaukaart" een bewering die niet kan zakken. Hij blijft verder overal
     buiten -- de bezem hieronder gaat over haar. */
  const mailB = 'bram' + Date.now() + '@x.test';
  const regB = await post('/api/auth/register', {
    name: 'Buurman Bram', email: mailB, phone: '0622222222',
    password: 'geheim12345', geboortedatum: '1987-07-07', tier: 'rtg', pasApp: 'rtg'
  });
  assert.equal(regB.status, 200, 'het tweede lid registreert ook');
  tokenB = (await regB.json()).token;
  maakBetaaldRtgTestaccount(TMP, mailB);

  const antwoord = await (await post('/api/state', {}, token)).json();
  const staat = antwoord.state || antwoord;
  codenaam = staat.user && staat.user.codename;
  sleutel = 'user-' + (staat.user && staat.user.id);
  assert.ok(codenaam, 'het lid heeft een codenaam: ' + codenaam);
  // wat er al op schijf stond voordat Wilma iets deed (seed-beeld e.d.)
  bestandenVoor = opSchijf();

  /* Nu sporen achterlaten in verschillende hoeken. Niet uitputtend -- dat kan
     ook niet met 157 takken -- maar wel in de soorten die er in de praktijk
     toe doen: een profiel-document, een bericht, een voorkeur, een lijstje. */
  /* Deze vier MOETEN landen. Zij liepen stil op een adres dat niet bestaat of een lijf dat
     niet klopte, en zo bleef haar agenda na het verwijderen staan zonder dat de bezem hem
     ooit zag (zie NOG_OPEN hieronder). */
  await lukt('/api/cv/save', { name: 'W. de Zeiler', contact: 'via RTG', headline: 'Iets van Wilma', skills: 'zeilen' }, token);
  await lukt('/api/salon/plaats', { tekst: 'Hallo vanuit de Salon' }, token);
  merkwoorden.push('ZIEKENHUISPROEF');
  await lukt('/api/agenda/toevoegen', { titel: 'Controle ZIEKENHUISPROEF', datum: '2027-09-01', tijd: '10:00' }, token);
  await lukt('/api/live/start', { lat: 52.1, lng: 4.3 }, token);
  /* En praten met Rahul. Dat stond hier niet, en juist daarom bleef zijn
     geheugen na het verwijderen gewoon staan: de bezem hieronder veegt door de
     hele database, maar een tak die nooit is aangemaakt kan hij niet vinden.
     Wat er in staat is precies wat art. 17 bedoelt -- de weetjes die het lid
     zelf deelde en de laatste beurten van het gesprek. */
  /* Een VAKBEWIJS, en dat is hier geen decor. Deze rij draagt een eigen
     sleutelvorm (lid:<accountId>) in plaats van user-<accountId>, en de bezem
     onderaan zoekt op die laatste -- hij kan hem dus NIET zien. Zonder deze
     regel plus de gerichte bewering verderop, zou een vergeten lid zijn
     vakbewijzen gewoon achterlaten zonder dat iets klaagde. */
  await post('/api/vakbewijs/zet', { wat: 'vog', nummer: 'VOG-VERGEET-1', tot: '2030-01-01' }, token);

  /* En SLEUTELWOORDEN, om dezelfde reden: die staan op het kale account-id. */
  const woorden = await post('/api/sleutelwoorden/zet', { woorden: ['lavendel', 'kompas', 'orkaan', 'veranda'] }, token);
  assert.equal(woorden.status, 200, 'de sleutelwoorden landen');
  assert.equal((await post('/api/sleutelwoorden/zet', { woorden: ['tulpen', 'narcis', 'violen', 'distel'] }, tokenB)).status, 200);

  await post('/api/fluister', { q: 'plan mijn dag' }, token);
  await post('/api/fluister', { q: 'onthoud dat ik graag bij het raam zit' }, token);

  /* En dan BREED. De bezem hieronder is zo goed als de wandeling hierboven: een
     tak die dit lid nooit aanraakt, kan hij niet vinden. Precies zo bleef Rahuls
     geheugen staan. Daarom loopt Wilma nu langs de takken die aan haar SLEUTEL
     hangen -- dat is het lijstje waarmee ze weer terug te vinden zou zijn.

     Per stap wordt afgedwongen dat de actie ook echt landde (zie hieronder):
     een aanroep die stilletjes 404't voegt geen dekking toe maar suggereert die
     wel, en dat is erger dan hem weglaten. */
  const partners = (await (await post('/api/suppliers', {}, token)).json()).suppliers || [];
  const zaak = partners.find(p => (p.menu || []).length) || partners[0];
  assert.ok(zaak && zaak.code, 'er is een partner om sporen bij achter te laten');
  const talen = (await (await post('/api/member/taal', {}, token)).json()).talen || [];

  const sporen = [
    ['/api/zorgprofiel/zet', { allergenen: ['noten'], deel: true }],
    ['/api/member/taal/zet', { code: (talen[0] && (talen[0].code || talen[0])) || 'nl' }],
    ['/api/favoriet', { supplierCode: zaak.code }],
    ['/api/wallet/voeg', { soort: 'klantenkaart', titel: 'Kaart van Wilma', code: 'WIL-1234' }],
    ['/api/bestanden/upload', { naam: 'wilma.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from('van Wilma').toString('base64') }],
    ['/api/order', { supplierCode: zaak.code, items: ((zaak.menu || [])[0] ? [{ id: zaak.menu[0].id, qty: 1 }] : []) }],
    ['/api/verify/upload', { image: 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64') }],
    ['/api/giftcard/buy', { supplierCode: zaak.code, bedrag: 25 }],
    ['/api/splits', { ref: 'x', metKeys: [] }],
    ['/api/review', { soort: 'order', ref: 'x', score: 5 }],
    /* EN DE PLEKKEN, want die stonden nergens in deze wandeling en daardoor ook
       niet in de bezem: een opgeslagen plek, een flitsmelding op een punt, en
       een melding openbare ruimte (die ook als waarneming in het stadsweefsel
       landt). Alle drie hangen aan haar sleutel of codenaam, en de vergeetroute
       kende ze niet (server/kern/vergeten/positie.js). */
    ['/api/mob/favoriet', { naam: 'Bij Wilma', plek: { zaak: zaak.code } }],
    ['/api/flits/meld', { soort: 'file', lat: 52.0907, lng: 5.1214, land: 'NL' }],
    ['/api/gemeente/meld', { categorie: 'afval', tekst: 'Volle container bij Wilma', lat: 52.0907, lng: 5.1214 }]
  ];
  const geland = [];
  for (const [pad, lijf] of sporen) {
    const r = await post(pad, lijf, token);
    if (r.status === 200) geland.push(pad);
  }
  /* Minstens zes moeten echt raak zijn, anders is deze wandeling in stilte
     leeggelopen (een endpoint dat hernoemd wordt, valt hier op) en zou de bezem
     hieronder groen staan zonder iets te hebben geveegd. */
  assert.ok(geland.length >= 6, 'te weinig sporen geland (' + geland.length + '): ' + geland.join(', '));

  /* EN VLIEGEN. De vergeetroute kende de luchthaven niet, en deze wandeling vloog
     nergens heen: haar sleutel en codenaam bleven dus staan op elke order, elke
     boeking en elk charter, en de bezem zweeg. Alle drie nu, met wat er vanzelf bij
     komt: het paspoort dat een vlucht vraagt, een visumtaak in haar agenda (daarom
     New York), en een instapkaart met een koffer op haar codenaam. Hier telt elke
     stap; een vlucht die niet landt, zegt niets over vergeten. */
  const goed = async (pad, lijf, tok) => {
    const r = await post(pad, lijf, tok), uit = await r.json();
    assert.equal(r.status, 200, pad + ' landt: ' + JSON.stringify(uit).slice(0, 200));
    return uit;
  };
  const chef = (await goed('/api/supplier/roster', { code: 'LUCHT' })).staff.find(m => m.role === 'manager');
  const ops = (await goed('/api/supplier/login', { code: 'LUCHT', staffId: chef.id, pin: '1234' })).token;
  const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await goed('/api/onboarding/paspoort', { nummer: 'NXWILMA77', vervaldatum: '2099-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1988-05-05' }, token);
  const vlucht = (await goed('/api/lucht/vlucht/maak', { nummer: 'RT931', soort: 'vertrek', bestemming: 'New York', datum: dag(20), tijd: '11:00' }, ops)).vlucht;
  await goed('/api/lucht/verkoop/zet', { id: vlucht.id, stoelen: 5, prijs: 45000 }, ops);
  const { kenmerk } = (await goed('/api/member/vluchten/bord', {}, token)).vluchten.find(x => x.id === vlucht.id).verkoop;
  await goed('/api/member/vluchten/order/maak', { id: vlucht.id, aantal: 2, prijs: 45000, kenmerk, idem: 'wilma-vliegt' }, token);
  const los = (await goed('/api/lucht/vlucht/maak', { nummer: 'RT932', soort: 'vertrek', bestemming: 'Nice', datum: dag(30), tijd: '09:00' }, ops)).vlucht;
  await goed('/api/member/vluchten/boek', { id: los.id }, token);
  const aanvraag = await goed('/api/member/vluchten/charter', { soort: 'helikopter', bestemming: 'Mallorca', datum: dag(0), tijd: '23:30', idem: 'wilma-chartert' }, token);
  const charter = (await goed('/api/lucht/charters', {}, ops)).charters.find(c => c.code === aanvraag.charter.code);
  const beslist = await goed('/api/lucht/charter/beslis', { id: charter.id, akkoord: true }, ops);
  await goed('/api/member/vluchten/incheck', { id: beslist.boeking.id, koffers: 1 }, token);

  /* DE CADEAUKAART IS VAN HAAR, en dat hoort ze ook te ZIEN. Dit staat hier en
     niet in een eigen bestand omdat de kaart hierboven net gekocht is: een
     toets die zijn eigen aanleiding maakt, meet de keten en niet de vorm.

     Waarom hij ertoe doet: /api/giftcards/mine filtert op `customerKey`, en dat
     is de enige scheiding tussen de kaarten van twee leden. Valt die filter weg,
     dan leest iedereen de codes van andermans tegoed -- geld dus. De route stond
     in geen enkele toets.

     DE MUTATIE: haal de filter op customerKey weg in routes/member/boeken.js.
     De tweede bewering zakt dan. */
  const mijne = await (await post('/api/giftcards/mine', {}, token)).json();
  assert.ok((mijne.kaarten || []).some(k => k.bedrag === 25),
    'de zojuist gekochte kaart staat in haar eigen overzicht');
  const vreemde = await (await post('/api/giftcards/mine', {}, tokenB)).json();
  assert.equal((vreemde.kaarten || []).some(k => k.bedrag === 25), false,
    'en een ander lid ziet hem niet: een cadeaukaart draagt saldo, dus dit is geld');

  /* EN EEN ZAAK DIE HAAR POST MAG STUREN. Die aanmelding en haar journaal hangen
     aan haar CODENAAM en niet aan haar sleutel, dus geen van de takken hierboven
     raakte ze: na het verwijderen telde de zaak haar gewoon nog mee. De
     voorstellen op de marketingbalie staan in test/zaakpost-gast-routes.test.js. */
  const opPost = await post('/api/member/zaakpost/zet', { zaak: zaak.code, aan: true }, token);
  assert.equal(opPost.status, 200, 'de aanmelding voor post landt: ' + (await opPost.text()).slice(0, 160));

  /* EN NU DE SPOREN DIE NIET IN db.json STAAN. Drie plekken die alle drie
     alleen een verwijzing in de database achterlaten en de echte inhoud op
     schijf zetten: een Salon-post met foto, een foto in de eigen
     site-bibliotheek, en het kluisbestand hierboven. Deze drie stonden nooit in
     deze test, en daardoor bleef de bezem groen terwijl alles er nog lag. */
  const salon = await post('/api/salon/plaats', { tekst: 'Wilma met beeld', media: [{ beeld: PNG, alt: 'stipje' }] }, token);
  assert.equal(salon.status, 200, 'de Salon-post met foto landt: ' + (await salon.text()).slice(0, 160));
  const siteFoto = await post('/api/site/foto', { dataUrl: PNG }, token);
  assert.equal(siteFoto.status, 200, 'de site-foto landt: ' + (await siteFoto.text()).slice(0, 160));

  /* EN DE IDENTITEITSMAP, want dat was het ergste gat. De wandeling hierboven
     deed EEN paspoort-upload; het probleem ontstaat pas bij de TWEEDE. Elke
     upload schreef een nieuw bestand met een tijdstempel terwijl de database er
     maar een onthield, dus de eerste bleef als wees achter -- en dat gebeurt in
     de praktijk, want de afwijzingsmail raadt letterlijk aan het opnieuw te
     proberen met een duidelijkere foto. De selfie was nog erger: zijn naam
     stond in member_state, en die rij verdwijnt mee met het account, dus na
     deleteUser was hij niet eens meer te lezen om te wissen. */
  const tweede = await post('/api/verify/upload', { image: PNG }, token);
  assert.equal(tweede.status, 200, 'een tweede paspoortpoging landt: ' + (await tweede.text()).slice(0, 160));
  const selfie = await post('/api/verify/selfie', { image: PNG }, token);
  assert.equal(selfie.status, 200, 'de selfie landt: ' + (await selfie.text()).slice(0, 160));

  /* En meteen de andere helft van hetzelfde gat, want die valt buiten de bezem
     hieronder: die kijkt na het VERWIJDEREN, en daar wordt inmiddels alles van
     dit account gewist. Voor een lid dat nooit verwijdert -- de meesten -- is de
     vraag of de map überhaupt begrensd is. Twee paspoortpogingen horen EEN
     bestand op te leveren, niet twee. Zonder die grens is er geen plafond, geen
     bewaartermijn en geen opruimtaak, en gaat er 5 MB per verzoek in. */
  const id = String(sleutel).replace('user-', '');
  let inMap = [];
  try { inMap = fs.readdirSync(path.join(TMP, 'uploads')); } catch (e) {}
  const bewijzen = inMap.filter(n => n.startsWith(id + '-') && !n.startsWith(id + '-selfie-'));
  const selfies = inMap.filter(n => n.startsWith(id + '-selfie-'));
  assert.equal(bewijzen.length, 1,
    'na twee paspoortpogingen staat er precies EEN bewijs op schijf (nu: ' + bewijzen.join(', ') + ')');
  assert.equal(selfies.length, 1, 'en precies een selfie (nu: ' + selfies.join(', ') + ')');

  /* WACHTEN TOT DE BESTANDEN ER ZIJN, niet 400 ms. De vijf hieronder zijn de
     ondergrens van deze toets; zolang er minder staan is de opslag nog bezig
     (of is de wandeling stilletjes leeggelopen, en dan zakt de wacht met die
     reden erin in plaats van dat de bewering eronder het als "te weinig"
     meldt). */
  const na = await totdat('de vijf bestanden van Wilma op schijf stonden', () => {
    const nu = opSchijf().filter(p => !bestandenVoor.includes(p));
    return (nu.length >= 5 && nu.some(p => p.includes('/uploads/'))) ? nu : null;
  });
  bestandenVanWilma = na;
  /* Vijf is de ondergrens: de kluisupload, de Salon-foto, de site-foto, het
     paspoort en de selfie. Blijft dit eronder, dan is de wandeling hierboven in
     stilte leeggelopen en bewijst de controle na het verwijderen niets. */
  assert.ok(bestandenVanWilma.some(p => p.includes('/uploads/')),
    'er staat een identiteitsbewijs op schijf om over te controleren: ' + bestandenVanWilma.join(', '));
  assert.ok(bestandenVanWilma.length >= 5,
    'te weinig bestanden op schijf van Wilma (' + bestandenVanWilma.length + '): ' + bestandenVanWilma.join(', '));
});

/* EN LANGS DE ZAKEN. Wat een zaak van een lid in haar boeken krijgt hangt aan zijn
   codenaam, zijn sleutel of zijn RTMAIL-adres, en draagt vaak zijn eigen woorden. Geen
   van deze plekken stond in de wandeling hierboven, dus na het verwijderen las een zaak
   zijn vraag in de Mall gewoon door en stond zijn beoordeling met codenaam op een
   openbare lijst, terwijl deze bezem groen bleef. */
test('en langs de zaken: vragen, een beoordeling, een offerte, een notitie, een concept, de bel en de volgers', async () => {
  zaken = await openZaken(lukt);
  merkwoorden.push(...(await laatSporen({ lukt, zaken, lid: { token, codenaam } })).woorden);
});
test('en langs wat van haar zelf is: haar notities, agenda, vakantiehuis, De Salon en wat zij bij Bram achterliet', async () => {
  const bram = { token: tokenB, codenaam: (await lukt('/api/state', {}, tokenB)).state.user.codename };
  merkwoorden.push(...(await laatEigenSporen({ lukt, lid: { token, codenaam }, ander: bram, zaak: zaken.zaak })).woorden);
});

/* EN LANGS WAT EEN ZAAK ZELF OVER HAAR BIJHOUDT EN VOOR HAAR KLAARHOUDT. Zij schreef daar vaak
   niets: de winkel noteerde haar maten, de bediening haar allergie, en het vakbord plande na
   het verwijderen haar volgende afspraak gewoon in. */
test('en langs wat een zaak over haar bijhoudt: een vaste afspraak, een dossier, een gastprofiel, een bezorging, een gastenlijst', async () => {
  zaken = await openDossiers(lukt, zaken);
  merkwoorden.push(...(await laatDossiers({ lukt, zaken, lid: { token, codenaam, key: sleutel }, buur: tokenB })).woorden);
});

test('na verwijderen is het account echt weg', async () => {
  const weg = await post('/api/privacy/delete', {}, token);
  assert.equal(weg.status, 200, 'de verwijderroute meldt succes');

  // het token doet niets meer
  const na = await post('/api/state', {}, token);
  assert.ok(na.status === 401 || na.status === 403, 'de sessie is beeindigd (kreeg ' + na.status + ')');

  // en opnieuw inloggen kan niet
  const inlog = await post('/api/auth/login', { login: MAIL, password: 'geheim12345', pasApp: 'rtg' });
  assert.ok(inlog.status >= 400, 'het account bestaat niet meer (kreeg ' + inlog.status + ')');
});

/* WAT MET EEN GROND BLIJFT STAAN, per tak en per SOORT. Een hele tak vrijstellen zou
   betekenen dat deze bezem er nooit meer iets ziet; nu zakt hij zodra er een ander
   gegeven van haar in opduikt.

   HET GROOTBOEK VAN RTG PAY HOUDT ZIJN CODENAAM, en dat is een besluit met een
   grond en een grens -- geen vrijstelling omdat het lastig was.

   DE GROND. paySaldi en payBoekingen zijn de financiele administratie van het
   gesloten circuit (TOKEN.md, GELD.md). Een saldo en zijn boekingen zijn geld:
   art. 52 AWR vraagt zeven jaar bewaring van de administratie, en AVG art. 17
   lid 3 onder b laat daar de ruimte voor. Een boeking uit een grootboek halen
   is bovendien niet wissen maar VALSEN -- een grootboek dat niet meer sluit,
   bewijst niets meer, ook niet ten gunste van het lid zelf.

   DE GRENS, EN DIE IS DE HELE REDEN DAT DIT MAG. Wat er blijft staan is een
   CODENAAM, en na deze bezem leidt die nergens meer naartoe: de gids is de
   laatste plek waar de sleutel aan de codenaam vastzit (zie de toelichting bij
   gidsWeg in server/kern/gids.js) en die wordt geveegd. Wat overblijft is dus
   een pseudoniem zonder sleutel -- voor iedereen zonder de kluis, en de kluisrij
   van dit lid is vernietigd. Zou die afbeelding ergens ANDERS blijven bestaan,
   dan valt deze grond weg en hoort dit weer te zakken; daarom staat hier alleen
   'codenaam' vrij en niet 'sleutel' of 'NAAM/E-MAIL'.

   Zet iemand hier later een echte naam of de sleutel in, dan zakt deze toets
   gewoon. Dat is precies de bedoeling van een vrijstelling per SOORT in plaats
   van per tak. */
const AUDITTAK = new Map([
  ['handelingLog', ['sleutel']],
  ['paySaldi', ['codenaam']],
  ['payBoekingen', ['codenaam']],
  // dezelfde grond: het bewijs van binnengekomen geld; de sleutel gaat eruit
  ['betaalWaarheid', ['codenaam']],
  // de facturen van haar bestellingen, met haar als koper: ook die administratie bewaart de wet
  ['facturen', ['sleutel', 'codenaam']],
  // haar reactie onder de post van een ander: de woorden blijven, zij is eruit (kern/vergeten/anoniem.js)
  ['posts', ['WINTERPROEF']],
  // Werk OS: de naam waaronder zij bij een organisatie werkte is van dat dossier; haar account en haar
  // toegang zijn eraf (kern/tenant/vergeten.js)
  ['werkruimtes', ['WERKNAAMPROEF']]
]);

/* NOG NIET GEWIST, en dat staat hier met naam en reden in plaats van als stil gat. Dit
   zijn geen vrijstellingen: de bezem vindt haar hier nog, en elk van deze plekken vraagt
   een besluit of een andere eigenaar. Er kan niets bij komen zonder dat de toets zakt, en de
   laatste toets hieronder zakt als een plek intussen WEL schoon is: dan hoort de regel weg. */
const NOG_OPEN = new Map([
  /* HET RTMAIL-POSTVAK ZELF. Een verstuurd bericht ligt in twee postvakken, het hare en dat
     van wie het kreeg. Wat daarmee gebeurt is een apart besluit van de eigenaar. */
  ['rtmail', ['RTMAIL-adres', 'POSTVAKPROEF']],
  /* Een bestelling, een reservering en een boeking houden haar sleutel, haar codenaam en
     haar opmerking erbij. Bij een bestelling en een boeking is die sleutel de index van de
     transactielaag; het punt staat open in server/kern/vergeten/positie.js. Zolang sleutel
     en codenaam daar naast elkaar staan, is het grootboek hierboven nog aan haar sleutel te
     koppelen. */
  ['orders', ['sleutel', 'codenaam', 'LATEXPROEF']],
  ['reserveringen', ['sleutel', 'codenaam', 'RAAMPROEF', 'GEBARENTOLKPROEF']],
  ['boekingen', ['sleutel', 'codenaam']],
  // het logboek van de medewerkers van een zaak: "beantwoordde ... van <codenaam>"
  ['supplierActivity', ['codenaam']],
  // de herhaalsleutels van RTG Pay: haar codenaam zit in de sleutel van de rij
  ['payIdem', ['codenaam']],
  ['payIdemAfdruk', ['codenaam']],
  /* Op wiens naam een rekening van RTG Eten staat (`gastId`): een betaling die pas na het
     verwijderen wordt bevestigd, vindt daar haar rekening mee terug. Haar sleutel staat niet op
     de rekening. Deze regel laat haar codenaam in de hele collectie door; welke plekken daar
     verder nog open zijn, zegt de kop van server/kern/horeca/vergeten.js. */
  ['horeca', ['codenaam']],
  /* Haar eigen kaartje met adres en woonplaats, dat een bezorging nodig heeft: geen deelbestand
     van server/kern/vergeten/ noemt deze collectie (server/kern/onboarding.js). */
  ['onboarding', ['sleutel']],
  // de meterstand per maand, op haar sleutel (server/kern/kosten/transactiemeter.js)
  ['kosten', ['sleutel']],
  /* Haar handtekening onder de overeenkomst, met de naam die zij typte. Haar adres en haar
     paspoort gaan wel weg; hoe lang RTG een akkoord bewaart is nergens vastgelegd, en dat is
     een besluit van de eigenaar (server/kern/onboarding/vergeten.js). */
  ['onboarding', ['sleutel', 'TEKENAARPROEF']]
]);

/* Per tak wat er van haar in staat. Een tak die het nog noemt is niet automatisch een
   overtreding -- een geanonimiseerde sollicitatie mag blijven -- maar de SLEUTEL en de
   CODENAAM zijn precies de twee dingen die er niet meer horen te zijn: daarmee is de
   persoon weer terug te vinden. En haar eigen WOORDEN zijn van haar, ook zonder naam.

   DE SLEUTELMATCH HAD EEN GAT, EN DAAR PASTE DE HELE KLUIS DOORHEEN. Er stond
   `tekst.includes('"' + sleutel + '"')`: de sleutel MET aanhalingstekens aan beide
   kanten. RTG Bestanden bewaart zijn borden onder de naam "lid:user-5" -- die begint niet
   met een aanhalingsteken voor de sleutel, dus die matchte niet. De hele kluis van het
   lid, mappen en al, kon blijven staan zonder dat deze test iets zei. Nu op een
   woordgrens: user-5 mag niet gevolgd worden door een cijfer (anders is user-50 een valse
   treffer), maar wat eraan VOORAF gaat maakt niet uit.

   HAAR RTMAIL-ADRES draagt haar codenaam in een andere schrijfwijze: "Stille Havik 47C9"
   is stille-havik-47c9@... en op oudere post stillehavik47c9 (server/kern/rtmail-adres.js).
   Wie op de codenaam zoekt, vindt geen van beide. */
function vindplaatsen(data) {
  const sleutelRe = sleutel ? new RegExp(sleutel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9])') : null;
  const lokaal = require('../server/kern/rtmail-adres').lokaalVan(codenaam);
  const adressen = [lokaal, lokaal.replace(/-/g, '')];
  assert.notEqual(adressen[0], adressen[1], 'twee schrijfwijzen, anders zoekt de tweede niets extra');
  assert.ok(merkwoorden.length >= 15, 'de wandeling langs de zaken heeft haar woorden achtergelaten');
  const uit = new Map();
  for (const [tak, waarde] of Object.entries(data)) {
    const tekst = JSON.stringify(waarde == null ? null : waarde);
    if (!tekst) continue;
    const wat = [];
    if (sleutelRe && sleutelRe.test(tekst)) wat.push('sleutel');
    // ook in kleine letters: zo staat een gastprofiel onder haar naam
    if (codenaam && tekst.toLowerCase().includes(codenaam.toLowerCase())) wat.push('codenaam');
    if (tekst.includes(NAAM) || tekst.includes(MAIL)) wat.push('NAAM/E-MAIL');
    if (adressen.some(a => tekst.toLowerCase().includes(a))) wat.push('RTMAIL-adres');
    wat.push(...merkwoorden.filter(m => tekst.includes(m)));
    if (wat.length) uit.set(tak, wat);
  }
  return uit;
}
/* Wat daarvan nergens met een reden genoemd staat. */
const zonderReden = (gevonden, ...redenen) => [...gevonden]
  .map(([tak, wat]) => [tak, wat.filter(w => !redenen.some(r => (r.get(tak) || []).includes(w)))])
  .filter(([, wat]) => wat.length).map(([tak, wat]) => tak + ' (' + wat.join(' + ') + ')');

test('de bezem door de hele database: geen sleutel, codenaam of naam meer', async () => {
  /* De server heeft zijn eigen kopie in het geheugen; we lezen wat er op schijf
     staat, want dat is wat na een herstart terugkomt en wat in een backup
     belandt. Dat is de eerlijke maat voor "weg". */
  /* WACHTEN TOT DE SLEUTEL WEG IS, niet 600 ms. Het teken is precies waar deze
     toets over gaat: zolang de sleutel nog in db.json staat is de bezem nog
     bezig. Blijft hij staan, dan zakt de wacht met die reden -- en dat is
     dezelfde uitslag als voorheen, alleen niet meer afhankelijk van hoe druk de
     machine was. */
  const bestand = path.join(TMP, 'db.json');
  /* WACHTEN OP DE TAKKEN DIE DE BEZEM WEL VEEGT, en niet op het hele bestand.
     Hier stond `!inhoud.includes(sleutel)` over db.json als geheel, en dat kan
     sinds het handelingsspoor bestaat NOOIT waar worden: die tak bewaart de
     sleutel met opzet (zie AUDITTAK hierboven, en de drie grondslagen hieronder). De
     wacht liep dus altijd zijn vijftien seconden vol en zakte met een reden die
     niets met de bezem te maken had -- een toets die alleen nog kan slagen als
     er toevallig niets is gelogd. Nu wacht hij op `users`, de tak waar de bezem
     als eerste doorheen gaat; wat daarna nog ergens staat, is precies wat de
     controle hieronder per tak beoordeelt. */
  await totdat('de sleutel van het lid overal weg was behalve waar dat een reden heeft',
    () => {
      if (!fs.existsSync(bestand)) return false;
      let d; try { d = JSON.parse(fs.readFileSync(bestand, 'utf8')); } catch (e) { return false; }
      return !Object.entries(d).some(([tak, waarde]) =>
        !AUDITTAK.has(tak) && !NOG_OPEN.has(tak) && JSON.stringify(waarde == null ? null : waarde).includes(sleutel));
    }).catch(() => {}); // blijft hij staan, dan zegt de lijst hieronder in welke tak
  const gevonden = vindplaatsen(JSON.parse(fs.readFileSync(bestand, 'utf8')));

  /* HET AUDITSPOOR, en waarom het NIET blanco is vrijgesteld.

     Het handelingsspoor (server/lib/handelingsspoor.js) bewaart per geslaagde
     schrijfactie de pseudonieme sleutel, en die blijft na wissing staan. Dat is
     een besluit met drie grondslagen die alle drie ergens anders staan dan
     hier: VERWERKINGSREGISTER.md punt 9 legt het doel en de afweging vast,
     server/bewaarbeleid.js geeft hem een termijn van een jaar, en AVG art. 17
     lid 3 laat de ruimte.

     Er is ook een technische reden die zwaarder weegt dan een voorkeur: het
     spoor is een HASHKETEN. Een regel achteraf bijstellen -- ook om er een
     sleutel uit te halen -- breekt de keten precies zoals een aanvaller dat zou
     doen, en dan is er geen auditspoor meer om iets mee vast te stellen. Wissen
     kan hier dus niet stil; het kan alleen door het bewijs zelf op te geven.

     Waarom dan niet gewoon de hele tak overslaan: dan ziet deze bezem er nooit
     meer iets. Zet iemand hier later een naam of een codenaam in -- door de
     body alsnog mee te loggen bijvoorbeeld -- dan hoort dat gewoon te zakken.
     Alleen de sleutel valt weg, de rest niet. */

  const raak = zonderReden(gevonden, AUDITTAK, NOG_OPEN);
  assert.deepEqual(raak, [],
    'na verwijderen staat dit lid nog in deze takken; elke tak hier is een plek ' +
    'waar het recht op vergetelheid niet is nagekomen:\n  ' + raak.join('\n  '));
});

/* EN DE BEZEM OVER DE SCHIJF. Dit was de blinde vlek van de test hierboven: die
   leest db.json, en juist de zwaarste gegevens staan daar niet in. De foto's uit
   De Salon, de beelden van een eigen site en de bestanden uit RTG Bestanden
   liggen als losse, met ONZE sleutel versleutelde bestanden in DATA_DIR. Een
   verwijderde verwijzing met een blijvend bestand is geen vergetelheid maar een
   wees die wij nog gewoon kunnen openen -- en bij de kluis gaat dat over
   paspoortscans, contracten en medische brieven. */
test('de vakbewijzen gaan mee, ook al ziet de bezem ze niet', async () => {
  /* GERICHT en niet via de bezem hierboven: die zoekt op de sleutel (user-<id>),
     de codenaam en de naam, en een vakbewijsrij draagt geen van drieen -- hij
     staat op lid:<accountId>. Precies daarom hoort deze bewering hier apart, en
     precies daarom is het gat er ooit ingeslopen. */
  const bestand = path.join(TMP, 'db.json');
  const data = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  const rijen = data.vakbewijzen || [];
  /* Alleen over HAAR. Het demopersoneel heeft zijn eigen vakbewijzen en die
     horen te blijven staan -- een bewering die alles wegveegt zou hier groen
     worden om de verkeerde reden. */
  const haar = 'lid:' + String(sleutel).replace('user-', '');
  assert.ok(rijen.length > 0, 'er staan wel vakbewijzen van anderen; anders bewijst het volgende niets');
  assert.equal(rijen.some(v => v && v.sleutel === haar), false,
    'er staat geen vakbewijs meer van haar (' + haar + '): ' + JSON.stringify(rijen).slice(0, 200));
  /* En het nummer al helemaal niet: dat woonde in het ledendossier en dat gaat
     met het account mee. */
  assert.equal(JSON.stringify(data).includes('VOG-VERGEET-1'), false,
    'en het documentnummer staat nergens meer');
});

test('de sleutelwoorden gaan mee, en die van een ander blijven', () => {
  // ook gericht: de rij draagt alleen het account-id als naam, en dat zoekt de bezem niet
  const rijen = JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8')).sleutelwoorden || {};
  assert.equal(Object.keys(rijen).length, 1, 'die van het andere lid staan er nog; anders bewijst het volgende niets');
  assert.equal(String(sleutel).replace('user-', '') in rijen, false, 'er staan geen sleutelwoorden meer van haar');
});

test('en de bezem over de schijf: geen weesbestanden van dit lid', async () => {
  assert.ok(bestandenVanWilma.length >= 5, 'de vorige test heeft bestanden vastgelegd om op te controleren');
  /* WACHTEN TOT ZE WEG ZIJN, niet 600 ms. Ook hier is het teken de bewering
     zelf. Blijft er een bestand staan, dan komt de wacht na zijn budget terug
     en zakt de deepEqual hieronder met de volledige lijst erbij -- dezelfde
     fout als voorheen, alleen niet meer omdat de machine traag was. */
  await totdat('de bestanden van het lid van schijf waren',
    () => bestandenVanWilma.every(p => !fs.existsSync(p))).catch(() => {});
  const blijven = bestandenVanWilma.filter(p => fs.existsSync(p));
  assert.deepEqual(blijven, [],
    'na verwijderen staan deze bestanden van het lid nog op schijf; elk bestand hier ' +
    'is inhoud die wij kunnen openen van iemand die gevraagd heeft vergeten te worden:\n  ' + blijven.join('\n  '));
});

test('de echte naam stond sowieso nooit in de gedeelde database', () => {
  /* Los van verwijderen: het hele privacy-ontwerp staat of valt hiermee. De
     operationele data draait op codenamen; de naam ligt versleuteld in de
     aparte kluis (rtg.db). Zou hij ook in db.json staan, dan was de kluis
     decoratie. */
  const bestand = path.join(TMP, 'db.json');
  const ruw = fs.readFileSync(bestand, 'utf8');
  assert.ok(!ruw.includes(NAAM), 'de echte naam staat niet in de gedeelde database');
  assert.ok(!ruw.includes(MAIL), 'het e-mailadres ook niet');
});

/* EN DAARNA GAAT HET BIJ DE ZAKEN GEWOON DOOR: een nieuwe Salon-post, en de afdelingen van de
   marketingbalie die voorstellen maken uit wat zij over klanten weten. Staat zij daarna weer
   ergens, dan was er iets blijven liggen waar een ander uit put. */
test('als de zaken daarna gewoon doorwerken, komt zij op geen nieuwe plek terug', async () => {
  const bestand = path.join(TMP, 'db.json');
  await leefDoorDossiers({ lukt, zaken });
  await leefDoor({ lukt, zaken });
  // het handelingsspoor noteert elke aanroep; staat de laatste op schijf, dan staat de rest er ook
  const data = await totdat('de laatste stap van de zaken op schijf stond', () => {
    const d = JSON.parse(fs.readFileSync(bestand, 'utf8')), r = d.handelingLog.find(x => x.pad === '/api/supplier/vak/pro' && x.status === 200);
    return r && d.handelingLog.some(x => x.pad === '/api/privacy/delete' && x.nr < r.nr) ? d : null;
  });
  /* DE BALIE, en dit hangt aan het RTMAIL-postvak hierboven. Support leest de post die nog
     onbeantwoord bij de zaak ligt en maakt daar een voorstel van, met haar adres en haar
     woorden. Een mail waar al een voorstel van was slaat hij na een wissing over
     (kern/marketing/balie-vergeten.js, isGewist); van deze was er nog geen. Zolang het
     bericht blijft liggen, blijft dit open. */
  const UIT_HET_POSTVAK = new Map([['marketingbalie', ['RTMAIL-adres', 'POSTVAKPROEF']]]);
  const raak = zonderReden(vindplaatsen(data), AUDITTAK, NOG_OPEN, UIT_HET_POSTVAK);
  assert.deepEqual(raak, [], 'zij is teruggekomen in:\n  ' + raak.join('\n  '));
});

test('wat hier als nog open staat, is dat ook: een plek die schoon werd, hoort uit de lijst', async () => {
  const schoon = () => {
    const gevonden = vindplaatsen(JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8')));
    return [...NOG_OPEN].flatMap(([tak, wat]) => wat.filter(w => !(gevonden.get(tak) || []).includes(w)).map(w => tak + ' (' + w + ')'));
  };
  // de meterstand gaat hooguit eens per vijf seconden naar schijf (kern/kosten/meter.js)
  await totdat('elke plek uit NOG_OPEN op schijf stond', () => !schoon().length).catch(() => {});
  assert.deepEqual(schoon(), [], 'haal deze regels uit NOG_OPEN, anders ziet de bezem het niet als de plek weer volloopt');
});

test.after(async () => {
  /* SIGTERM en wachten tot hij ECHT weg is, in plaats van kill() met 200 ms
     ernaast. De server flusht zijn snapshot op SIGTERM; pas als het proces weg
     is, is de map veilig om te verwijderen. */
  if (kind) {
    await new Promise(klaar => {
      if (kind.exitCode != null) return klaar();
      kind.on('exit', klaar);
      try { kind.kill('SIGTERM'); } catch (e) { klaar(); }
      setTimeout(() => { try { kind.kill('SIGKILL'); } catch (e) {} klaar(); }, 15000).unref();
    });
  }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});
