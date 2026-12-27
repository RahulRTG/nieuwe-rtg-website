/* HET TEAMPOSTVAK VAN EEN BEHEERDER DIE WEG IS (MARKETING.md par. 6.4).

   Een RTMAIL-team is van het lid dat het oprichtte, niet van de zaak. Een beheerder
   koppelt haar eigen team; vertrekt zij, dan komt zij de zaak niet meer in en kan zij
   dus ook niet meer loskoppelen. Bij elke lezing en bij elk antwoord is de vraag
   daarom of de eigenaar van het team NU beheerder van deze zaak is.

   Tegen een echte server, met echte post tussen twee zaken: HOSHI schrijft het team
   aan, KIKUNOI leest. De laatste twee toetsen lopen de vraag zelf na, zonder server.
   Draai: node --test test/marketing-teampost-vertrek.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wereld, kort, M } = require('./lib/teampost');

let w;
test.before(async () => { w = await wereld(); });
test.after(async () => { if (w) await w.sluit(); });
/* Geen spoor van de post, het team of zijn eigenaar. */
const zwijgt = (wat, geheimen, waar) => { const s = JSON.stringify(wat); for (const g of geheimen) assert.equal(s.includes(g), false, waar + ' noemt ' + g + ': ' + s.slice(0, 400)); };

test('1. na haar vertrek leest de zaak haar teampost niet meer, en gaat er niets meer uit haar naam de deur uit', { timeout: 120000 }, async () => {
  const tess = await w.beheerder('Tess Teambaas'), team = await tess.team('Tess Advies');
  assert.equal((await w.koppel(team, tess.werk)).status, 200);
  await w.schrijf(team, 'Eerste vraag GEHEIM-A', 'Doet u ook GEHEIM-A?');
  assert.equal(await w.vraag(), 1, 'zolang zij er werkt, leest Support haar team');
  const [een] = await w.uitTeam(team);
  assert.match(een.gastlijn.vraag, /GEHEIM-A/); assert.match(een.gastlijn.gast, /@/, 'zolang mag de zaak zien wie er schreef');
  assert.equal((await w.beslis(een.id, 'goedkeuren')).body.voorstel.uitgevoerd, true);
  assert.equal((await w.ontvangen(team)).length, 1, 'tegenproef: dit antwoord vertrok');
  await w.schrijf(team, 'Tweede vraag GEHEIM-B', 'En GEHEIM-B?');
  assert.equal(await w.vraag(), 1);
  const wacht = (await w.uitTeam(team)).find((v) => v.status === 'wacht');
  assert.match(wacht.gastlijn.vraag, /GEHEIM-B/);

  await w.vertrekt(tess);
  assert.equal((await w.koppel(null, tess.werk)).status, 401, 'zelf loskoppelen kan zij niet meer');

  /* Nieuwe post aan haar team is van haar, en van niemand anders. */
  await w.schrijf(team, 'Derde vraag GEHEIM-C', 'Alleen voor u: GEHEIM-C.');
  assert.equal(await w.vraag(), 0, 'Support leest het team niet meer');
  const geheim = ['GEHEIM', 'Tess', team.adres, een.gastlijn.gast];
  const na = await w.uitTeam(team);
  assert.deepEqual(na.map((v) => [v.status, v.bronDicht]), [['wacht', true], ['goedgekeurd', true]], 'er komt niets bij, en wat er lag is verborgen');
  zwijgt(na, geheim, 'de balie');
  for (const v of na) assert.match(v.concept, /teampostvak dat niet meer aan uw zaak is gekoppeld/);

  for (const actie of ['goedkeuren', 'aanpassen']) {
    const r = await w.beslis(wacht.id, actie, { concept: 'Toch maar.' });
    assert.equal(r.status, 409, actie + ' ' + kort(r));
    assert.match(r.body.error, /teampostvak.*alleen afwijzen/); zwijgt(r.body, geheim, actie);
  }
  assert.equal((await w.ontvangen(team)).length, 1, 'er vertrok niets meer vanaf haar teamadres');
  const weg = await w.beslis(wacht.id, 'afwijzen');
  assert.equal(weg.status, 200, kort(weg)); zwijgt(weg.body, geheim, 'afwijzen');

  /* Het scherm zegt waarom, zonder te zeggen wie. */
  const stand = await w.stand();
  assert.equal(stand.koppeling, null);
  assert.match(stand.vervallen, /vervallen: de eigenaar van het team is geen beheerder meer van uw zaak/);
  zwijgt(stand, geheim, 'de stand van de koppeling');
  /* Haar post is niet weg: zij leest hem in haar eigen postvak. */
  assert.match(JSON.stringify(await w.goed('/api/member/rtmail/team/postvak', { id: team.id, alles: true }, tess.token)), /GEHEIM-C/);

  /* Wie er nog werkt, haalt de oude koppeling weg; dan is er ook niets meer vervallen. */
  assert.equal((await w.koppel(null, w.manager)).body.koppeling, null);
  assert.deepEqual([(await w.stand()).vervallen, (await w.uitTeam(team))[0].bronDicht], [null, true]);
});

test('2. ontkoppeld, een ander team of een opgeheven team: wat er al lag is verborgen, ook op de pagina met veelgestelde vragen', { timeout: 120000 }, async () => {
  const noor = await w.beheerder('Noor Teambaas'), team = await noor.team('Noor Reizen'), ander = await noor.team('Noor Tweede');
  assert.equal((await w.koppel(team, noor.werk)).status, 200);
  for (const n of ['GEHEIM-1', 'GEHEIM-2']) await w.schrijf(team, 'Vraag ' + n, 'Hoe laat is ' + n + '?');
  assert.equal(await w.vraag(noor.werk), 2);
  for (const v of await w.uitTeam(team)) assert.equal((await w.beslis(v.id, 'goedkeuren')).body.voorstel.uitgevoerd, true);
  const { voorstel: pagina } = await w.goed(M + 'support/helpdocs', {}, w.manager);
  assert.match(pagina.concept, /GEHEIM-1[^]*GEHEIM-2|GEHEIM-2[^]*GEHEIM-1/);
  await w.schrijf(team, 'Vraag GEHEIM-3', 'En GEHEIM-3?');
  assert.equal(await w.vraag(), 1);
  const wacht = (await w.uitTeam(team)).find((v) => v.status === 'wacht');

  const allemaal = async () => (await w.uitTeam(team)).concat((await w.balie()).find((v) => v.id === pagina.id));
  const open = async (waar) => { const l = await allemaal(); assert.deepEqual(l.map((v) => v.bronDicht), [undefined, undefined, undefined, undefined], waar); assert.match(l[3].concept, /GEHEIM-1/, waar); };
  const dicht = async (waar) => {
    const l = await allemaal();
    assert.deepEqual(l.map((v) => v.bronDicht), [true, true, true, true], waar); zwijgt(l, ['GEHEIM', team.adres], waar);
    for (const id of [wacht.id, pagina.id]) {
      const r = await w.beslis(id, 'goedkeuren');
      assert.equal(r.status, 409, waar + ' ' + kort(r)); assert.match(r.body.error, /teampostvak.*alleen afwijzen/, waar);
    }
  };
  await open('gekoppeld');
  assert.equal((await w.koppel(null, noor.werk)).body.koppeling, null);
  await dicht('ontkoppeld');
  assert.equal((await w.koppel(team, noor.werk)).status, 200);
  await open('weer gekoppeld: er was niets gewist');
  assert.equal((await w.koppel(ander, noor.werk)).status, 200);
  await dicht('een ander team gekoppeld');
  assert.equal((await w.koppel(team, noor.werk)).status, 200);
  await w.goed('/api/member/rtmail/team/hef', { id: team.id }, noor.token);
  await dicht('het team is opgeheven');
  assert.match((await w.stand(noor.werk)).vervallen, /vervallen: het team bestaat niet meer/);
  assert.equal((await w.ontvangen(team)).length, 2, 'alleen wat gekoppeld was goedgekeurd, is verstuurd');
  await w.koppel(null, w.manager);
});

test('3. koppelen vraagt hetzelfde als lezen: wie de zaak niet op eigen naam beheert, krijgt een weigering en geen lege belofte', { timeout: 120000 }, async () => {
  /* De gedeelde bedrijfsinlog van de demo (in productie bestaat zij niet): beheer, met een
     eigen account en een eigen team, maar zonder eigen plek in het personeelsregister. */
  const bo = await w.lid('Bo Bedrijfsinlog'), team = await bo.team('Bo Buiten');
  await w.goed('/api/account/koppel', { soort: 'zaak', username: 'rahul', password: 'Imran' }, bo.token);
  const werk = (await w.goed('/api/account/start', { rol: 'zaak', code: 'KIKUNOI' }, bo.token)).token;
  assert.deepEqual((await w.stand(werk)).teams.map((t) => t.id), [team.id], 'het team is echt van hem');
  const r = await w.koppel(team, werk);
  assert.equal(r.status, 403, kort(r)); assert.match(r.body.error, /beheerder/);
  const na = await w.stand(werk);
  assert.deepEqual([na.koppeling, na.vervallen], [null, null], 'er is niets gekoppeld');
});

test('4. de vraag wordt per lezing een keer gesteld, alleen als er iets uit een team ligt; en alleen een uitdrukkelijk ja telt', () => {
  const maak = require('../server/kern/marketing'), db = { data: { suppliers: [{ code: 'ZAAK' }] } }, D = (id) => ({ key: 'team:t1:' + id, codenaam: 'gast@rtmail', afdeling: 'Team: Tafel', vraag: 'Vraag ' + id });
  let antwoord = { ok: true }, gevraagd = 0;
  const m = maak({ db, save: () => {}, uitgangen: {}, support: { gastchat: () => [{ key: 'gast:ZAAK|x|Balie', codenaam: 'Stille Reiger', vraag: 'Is er plek?' }],
    team: (code, id) => (code === 'ZAAK' && id === 't1' ? [D('m1'), D('m2')] : []), teamNu: (code, id) => { gevraagd++; assert.deepEqual([code, id], ['ZAAK', 't1']); return antwoord; } } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const balie = () => { gevraagd = 0; return m.balie.lijst('ZAAK').voorstellen; };
  assert.deepEqual(m.teampost.stand('ZAAK'), { koppeling: null, vervallen: null });
  assert.equal(m.support.antwoordVoorstellen('ZAAK').perKanaal.teampost, 0);
  assert.deepEqual([balie().length, gevraagd], [1, 0], 'er ligt niets uit een team, dus er is niets te vragen');
  m.teampost.zet('ZAAK', 't1', 'mgr');
  assert.equal(m.support.antwoordVoorstellen('ZAAK').perKanaal.teampost, 2);
  assert.deepEqual([balie().filter((v) => v.bronDicht).length, gevraagd], [0, 1]);
  /* Een antwoord dat geen uitdrukkelijk ja is. */
  for (const a of [{ ok: false, waarom: 'het team bestaat niet meer' }, { ok: 1 }, {}, true, null, undefined]) {
    antwoord = a;
    const [gast, ...team] = balie().reverse();
    assert.deepEqual([gast.bronDicht, team.map((v) => v.bronDicht)], [undefined, [true, true]], JSON.stringify(a));
    assert.equal(m.teampost.team('ZAAK'), null);
    assert.match(m.teampost.stand('ZAAK').vervallen, a && a.waarom ? /vervallen: het team bestaat niet meer\. Support/ : /vervallen: of zij nog geldt, is nu niet na te gaan\. Support/);
    assert.equal(m.support.antwoordVoorstellen('ZAAK').perKanaal.teampost, 0);
  }
  /* En een marketinglaag die het nergens kan vragen, op dezelfde opslag. */
  const zonder = maak({ db, save: () => {}, uitgangen: {}, support: { team: () => { throw new Error('niet lezen zonder de vraag'); } } });
  assert.deepEqual(zonder.balie.lijst('ZAAK').voorstellen.map((v) => v.bronDicht), [true, true, undefined]);
  assert.equal(zonder.support.antwoordVoorstellen('ZAAK').perKanaal.teampost, 0);
  /* Een antwoord uit een teampostvak waarvan niet te zien is uit welk, toont niets. */
  antwoord = { ok: true };
  db.data.marketingbalie.ZAAK.find((v) => v.uitgang === 'teampost').gastlijn.key = 'm1';
  assert.deepEqual(balie().map((v) => v.bronDicht), [undefined, true, undefined]);
  /* Liet de afzender zich vergeten, dan is zijn voorstel gewist en valt er niets te verbergen. De
     zaak leest dan dat, en niet dat haar team is losgekoppeld: dat hangt er gewoon nog. */
  assert.equal(m.balie.vergeet({ codenaam: 'gast@rtmail', isVan: (n) => n === 'gast@rtmail' }), 2);
  for (const a of [{ ok: true }, { ok: false, waarom: 'het team bestaat niet meer' }]) {
    antwoord = a;
    const gewist = balie().filter((v) => v.uitgang === 'teampost');
    assert.deepEqual(gewist.map((v) => [v.concept, v.gastlijn.gast, v.bronDicht]), Array(2).fill(['(op verzoek verwijderd)', '(verwijderd)', undefined]), JSON.stringify(a));
  }
});

test('5. de vraag zelf: alleen een actieve beheerder met een open account telt, en wat niet te vragen is telt als nee', () => {
  const rij = { role: 'manager' }, account = { id: 7, actief: 1 };
  const nu = { staffByMember: (code, id) => (code === 'KIKUNOI' && id === 7 && rij.role ? rij : null), getUserById: (id) => (id === 7 ? account : null), isActief: (u) => !!u && u.actief === 1 };
  const team = { id: 't1', naam: 'Tess Advies', adres: 'tessadvies@rtmail', eigenaar: 'user-7', afgehandeld: {} };
  const mail = { id: 'm1', van: 'gast@rtmail', naar: team.adres, onderwerp: 'Tafel', tekst: 'Is er plek?', at: new Date().toISOString(), soort: 'persoonlijk' };
  const gestuurd = [];
  const bronnen = { accounts: () => nu, rtmailTeam: () => ({ teamMet: (id) => (id === 't1' ? team : null) }),
    rtmail: () => ({ wachtend: () => [mail], postvak: () => [mail], stuur: (m) => { gestuurd.push(m); return m; } }) };
  const zk = require('../server/opzet/kanalentoegang-post')(bronnen), key = 'team:t1:m1';
  const nee = (waar, code = 'KIKUNOI', id = 't1') => {
    assert.equal(zk.teamNu(code, id).ok, false, waar);
    assert.deepEqual(zk.teamdraden(code, id), [], waar);
    assert.match(zk.teamAntwoord(code, id, key, 'Ja.', 'Marta').error, /er is niets gestuurd/, waar);
    assert.deepEqual(gestuurd, [], waar);
  };
  nee('een andere zaak', 'HOSHI'); nee('geen zaak', ''); nee('een onbekend team', 'KIKUNOI', 't9');
  rij.role = 'staff'; nee('hij werkt er nog, maar is geen beheerder meer');
  rij.role = null; nee('uit dienst'); rij.role = 'manager';
  account.actief = 0; nee('zijn account is dicht'); account.actief = 1;
  for (const weg of ['staffByMember', 'getUserById', 'isActief']) { const f = nu[weg]; nu[weg] = undefined; nee('geen ' + weg); nu[weg] = f; }
  const accounts = bronnen.accounts;
  bronnen.accounts = undefined; nee('geen accounts om het aan te vragen');
  bronnen.accounts = () => null; nee('geen accounts om het aan te vragen'); bronnen.accounts = accounts;

  assert.deepEqual(zk.teamNu('KIKUNOI', 't1'), { ok: true });
  assert.deepEqual(zk.teamdraden('KIKUNOI', 't1').map((d) => [d.key, d.vraag]), [[key, 'Is er plek?']]);
  assert.deepEqual(zk.teamAntwoord('KIKUNOI', 't1', key, 'Ja.', 'Marta'), { ok: true });
  assert.deepEqual(gestuurd.map((m) => [m.van, m.naar, m.tekst]), [[team.adres, mail.van, 'Ja.\n\n-- Marta, namens Tess Advies']]);
});

test('6. schreef de afzender intussen door in de draad, dan staat dat er, zonder zijn woorden: de zin blijft staan als het team weg is', () => {
  const team = { id: 't1', naam: 'Tess Advies', adres: 'tessadvies@rtmail', eigenaar: 'user-7', afgehandeld: {} };
  const mail = (id, tekst) => ({ id, draad: 'm1', van: 'gast@rtmail', naar: team.adres, onderwerp: 'Tafel', tekst, at: new Date().toISOString(), soort: 'persoonlijk' });
  const een = mail('m1', 'Is er plek?'), twee = mail('m2', 'GEHEIM: er komt een kind met een notenallergie mee.'), gestuurd = [];
  const zaakKanalen = require('../server/opzet/kanalentoegang-post')({
    accounts: () => ({ staffByMember: () => ({ role: 'manager' }), getUserById: () => ({ id: 7, actief: 1 }), isActief: () => true }),
    rtmailTeam: () => ({ teamMet: () => team }),
    rtmail: () => ({ wachtend: () => [twee], postvak: () => [twee, een], stuur: (m) => { gestuurd.push(m); return m; } }) });
  /* Langs de uitgang van de balie (routes/supplier/marketing-teampost.js), met een kaart over het eerste bericht. */
  const uitgangen = {};
  require('../server/routes/supplier/marketing-teampost')({ zaakKanalen, managerOnly: () => true }, { teampost: { team: () => 't1' } }, uitgangen);
  const antwoord = () => uitgangen.teampost('KIKUNOI', { concept: 'Ja.', gastlijn: { key: 'team:t1:m1', vraag: 'Is er plek?', laatste: 'm1' } }, { actor: { name: 'Marta' } });
  const door = antwoord();
  assert.equal(door.error, 'in deze draad staat een nieuwer bericht; er is niets gestuurd. Lees uw antwoord na');
  assert.equal(door.nieuweVraag.vraag, twee.tekst, 'zijn woorden komen op de kaart, en die zwijgt als het team weg is');
  team.afgehandeld = { m2: true };
  assert.deepEqual(antwoord(), { error: 'deze draad wacht niet (meer) op het team; er is niets gestuurd' }, 'het team handelde het zelf al af');
  assert.deepEqual(gestuurd, []);
});
