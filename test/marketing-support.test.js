/* BEWIJS: Support bindt het gelezen gesprek en antwoord, hercontroleert voor
   verzending en verbergt bewaarde gastinhoud bij ingetrokken deelname.
   Echte marketing-, kanaal- en communicatie-eigenaars met een mutable RAM-db.
   Save, meldingen en seinen zijn tellers; alleen expliciete foutgevallen
   vervangen de verzendfunctie. Geen HTTP-, PG-, crashherstel- of
   multiworkerbewijs. Draai: node --test test/marketing-support.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const maak = require('../server/kern/marketing');
const support = require('../server/kern/marketing/support');
const { maakComm } = require('../server/kern/comm');
const { maakCommGast } = require('../server/kern/comm/gast');

function wereld({ vorm = 'u', dossier = true } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const effecten = { saves: 0, seinen: [], meldingen: [] };
  let saveFout = false;
  const save = () => { effecten.saves++; if (saveFout) throw new Error('opslag onbereikbaar'); };
  const comm = maakComm({ db, save, crypto, codenaamVan: () => 'Stille Reiger',
    sein: (...a) => effecten.seinen.push(structuredClone(a)) });
  const gast = maakCommGast({ db, save, comm });
  const { zaakKanalen: k } = require('../server/opzet/kanalentoegang')({
    db: () => db, comm: () => comm, commGast: () => gast,
    notify: () => (...a) => effecten.meldingen.push(structuredClone(a))
  });
  const uitgangen = require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen: k });
  const m = maak({ db, save, uitgangen, gastchats: k.gastchats, gastToegang: k.gastToegang });
  if (dossier) m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: vorm }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const vraag = (tekst = 'Kan ik later inchecken?', lid = 'lid1', dept = 'Receptie', code = 'ZAAK') => {
    const bericht = gast.stuurGast(code, lid, dept, tekst, 'Stille Reiger', { codename: 'Stille Reiger' });
    return { bericht, g: comm.gesprekMetSleutel('gast:' + gast.lijnSleutel(code, lid, dept)) };
  };
  const balie = () => m.balie.lijst('ZAAK').voorstellen;
  const bereid = () => { assert.equal(m.support.antwoordVoorstellen('ZAAK').gemaakt, 1); return balie()[0]; };
  const stand = () => structuredClone({ data: db.data, effecten });
  const besluit = body => m.balie.beslis('ZAAK', body, 'Marta', { actor: { name: 'Marta' } });
  return { db, comm, gast, k, m, uitgangen, effecten, vraag, balie, bereid, stand, besluit,
    saveFout: () => { saveFout = true; } };
}

test('1. per open gastchat een antwoordconcept, complete vraag ernaast, niets verstuurd', () => {
  const w = wereld();
  const { g } = w.vraag('A'.repeat(450));
  w.vraag('B'.repeat(450));
  const voor = w.comm.gesprek('zaak:ZAAK', g.id, { aantal: 500 });
  const r = w.m.support.antwoordVoorstellen('ZAAK');
  assert.equal(r.gemaakt, 1);
  assert.equal(r.spoed, 0);
  assert.match(r.voorbehoud, /vaste woordenlijst/);
  const v = w.balie()[0];
  assert.equal(v.soort, 'antwoord');
  assert.equal(v.uitgang, 'gastchat');
  assert.equal(v.bron.agent, 'ticket-answering');
  assert.equal(v.concept, 'Dank voor uw bericht. We kijken ernaar en komen er zo snel mogelijk bij u op terug.');
  assert.deepEqual(v.gastlijn, { key: 'gast:ZAAK|lid1|Receptie', gast: 'Stille Reiger', afdeling: 'Receptie',
    vraag: 'A'.repeat(450) + '\n' + 'B'.repeat(450), spoed: [] });
  const bewaard = w.db.data.marketingbalie.ZAAK[0].gastlijn.bron;
  assert.equal(bewaard.gesprekId, g.id);
  assert.equal(typeof bewaard.berichtenAfdruk, 'string');
  assert.notStrictEqual(bewaard.deelnemers, g.deelnemers, 'opgeslagen identiteit is geen levende verwijzing');
  assert.deepEqual(w.comm.gesprek('zaak:ZAAK', g.id, { aantal: 500 }), voor);
  assert.deepEqual(w.effecten.meldingen, []);
  assert.deepEqual(w.m.support.antwoordVoorstellen('ZAAK'), { ...r, gemaakt: 0, overgeslagen: 1 });
});

test('2. spoedwoorden zijn uitlegbaar, deelwoorden geen vlag en aanspreekvorm blijft behouden', () => {
  const w = wereld({ vorm: 'je' });
  w.vraag('Mijn dochter is allergisch voor noten, ik wil annuleren');
  w.vraag('Ziekenhuis in de buurt?', 'lid2');
  assert.equal(w.m.support.antwoordVoorstellen('ZAAK').spoed, 1);
  const a = w.balie().find(v => v.gastlijn.key.includes('|lid1|'));
  const b = w.balie().find(v => v.gastlijn.key.includes('|lid2|'));
  assert.deepEqual(a.gastlijn.spoed, ['allergisch', 'annuleren']);
  assert.deepEqual(b.gastlijn.spoed, []);
  assert.match(a.concept, /^Dank voor je bericht\. .* bij je op terug\.$/);
  assert.deepEqual(support({}).spoedIn('Geld terug graag'), ['geld terug']);
});

test('3. gastwoorden staan buiten de huisregel; aangepast antwoord vereist zijn eigen gelezen tekst', () => {
  const w = wereld();
  const { g } = w.vraag('Is dit de laatste kans?');
  const v = w.bereid();
  assert.deepEqual(v.treffers, []);
  const a = w.besluit({ id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: 'Ja, laatste kans!' });
  assert.equal(a.ok, true);
  const voor = w.stand();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: a.voorstel.concept }).status, 422);
  assert.deepEqual(w.stand(), voor);
  const b = w.besluit({ id: v.id, actie: 'aanpassen', gezienConcept: a.voorstel.concept, concept: 'Later inchecken kan tot 22.00 uur.' });
  assert.equal(b.ok, true);
  const ok = w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: b.voorstel.concept });
  assert.equal(ok.voorstel.uitgevoerd, true);
  assert.equal(ok.voorstel.afhandeling, 'bezorgd');
  assert.equal(w.comm.gesprek('lid1', g.id).berichten.at(-1).tekst, b.voorstel.concept);
});

test('4. gastchat is uitsluitend een intern gebonden antwoord, geen vrije dossieromweg', () => {
  const w = wereld({ dossier: false });
  const b = { soort: 'antwoord', uitgang: 'gastchat', concept: 'Hoi' };
  const voor = w.stand();
  assert.equal(w.m.balie.voorstel('ZAAK', b, 'mgr').status, 400);
  assert.equal(w.m.balie.voorstel('ZAAK', { ...b, soort: 'post' }, 'mgr', { gastlijn: 'x' }).status, 400);
  assert.equal(w.m.balie.voorstel('ZAAK', b, 'mgr', { gastlijn: 'x' }).status, 400);
  assert.equal(w.m.balie.voorstel('ZAAK', b, 'mgr', { gastlijn: 'x', supportBron: { versie: 1, gesprekId: 'onbekend' } }).status, 409);
  assert.deepEqual(w.stand(), voor);
  w.vraag();
  const v = w.bereid();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).voorstel.uitgevoerd, true);
});

test('5. alleen onbeantwoorde eigen lijnen; andere afdeling en zaak blijven afzonderlijk', () => {
  const w = wereld();
  w.vraag('Hallo');
  w.gast.stuurZaak('ZAAK', 'lid1', 'Receptie', 'Dag', 'Marta');
  w.vraag('Kan ik later inchecken?');
  w.vraag('Drankje?', 'lid2', 'Bar');
  w.gast.stuurZaak('ZAAK', 'lid2', 'Bar', 'Komt eraan', 'Marta');
  w.vraag('Vraag bij andere zaak', 'lid3', 'Receptie', 'ANDERE');
  const lijnen = w.k.gastchats('ZAAK');
  assert.equal(lijnen.length, 1);
  assert.equal(lijnen[0].vraag, 'Hallo\nKan ik later inchecken?');
  assert.equal(lijnen[0].afdeling, 'Receptie');
  assert.doesNotMatch(lijnen[0].vraag, /lid1|Drankje|andere zaak/);
  assert.deepEqual(require('../server/opzet/kanalentoegang-afdelingen')({ commGast: () => null }).gastchats('ZAAK'), []);
});

test('6. eenmaal bevestigd antwoord in de juiste chat, herhalen en vreemde zaak weigeren', () => {
  const w = wereld();
  const { g } = w.vraag();
  const ander = w.vraag('Andere zaak', 'lid1', 'Receptie', 'ANDERE').g;
  const bar = w.vraag('Barvraag', 'lid2', 'Bar').g;
  w.gast.stuurZaak('ZAAK', 'lid2', 'Bar', 'Al beantwoord');
  const v = w.bereid(), lijn = w.db.data.marketingbalie.ZAAK[0].gastlijn;
  const voor = w.stand();
  assert.equal(w.k.gastAntwoord('ANDERE', lijn, v.concept).status, 409);
  assert.equal(w.k.gastAntwoord('ZAAK', { key: lijn.key }, v.concept).status, 409);
  assert.deepEqual(w.stand(), voor);
  const overige = [ander, bar].map(x => w.comm.gesprek(x.deelnemers[0], x.id));
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).voorstel.uitgevoerd, true);
  assert.equal(w.comm.gesprek('lid1', g.id).berichten.filter(m => !m.vanMij).length, 1);
  assert.deepEqual([ander, bar].map(x => w.comm.gesprek(x.deelnemers[0], x.id)), overige);
  assert.deepEqual(w.effecten.meldingen.map(a => [a[0], a[1].title]), [['lid1', 'Antwoord · Receptie']]);
  const na = w.stand();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 409);
  assert.deepEqual(w.stand(), na);
  assert.equal(w.m.support.antwoordVoorstellen('ZAAK').gemaakt, 0);
});

for (const actie of ['aanpassen', 'goedkeuren']) {
  test('Support: ontbrekend of verouderd gezienConcept weigert ' + actie + ' zonder effect', () => {
    const w = wereld(); w.vraag(); const v = w.bereid(), voor = w.stand();
    for (const gezienConcept of [undefined, 'oud concept']) {
      assert.equal(w.besluit({ id: v.id, actie, gezienConcept, concept: 'Een ander antwoord.' }).status, 409);
      assert.deepEqual(w.stand(), voor);
    }
  });
}

test('Support: 501 tekens en randwitruimte weigeren voor aanpassing; precies 500 gaat ongewijzigd naar de gast', () => {
  const w = wereld(); const { g } = w.vraag(); const v = w.bereid(), voor = w.stand();
  for (const concept of ['X'.repeat(501), ' Antwoord ', '', null]) {
    assert.equal(w.besluit({ id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept }).status, 422);
    assert.deepEqual(w.stand(), voor);
  }
  const a = w.besluit({ id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: 'X'.repeat(500) });
  assert.equal(a.ok, true);
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: a.voorstel.concept }).ok, true);
  assert.equal(w.comm.gesprek('lid1', g.id).berichten.at(-1).tekst, 'X'.repeat(500));
});

test('Support: oud opgeslagen antwoord van 501 tekens krijgt geen akkoord en wordt niet afgeknipt', () => {
  const w = wereld(); w.vraag(); w.bereid();
  w.db.data.marketingbalie.ZAAK[0].concept = 'X'.repeat(501);
  const v = w.balie()[0], voor = w.stand();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 422);
  assert.deepEqual(w.stand(), voor);
});

const veranderingen = [
  ['nieuwe gastvraag', w => w.vraag('Een aanvullende vraag.')],
  ['gewijzigde vraag', (w, g, bericht) => w.comm.wijzig('lid1', g.id, bericht.id, 'Toch een andere vraag.')],
  ['ingetrokken vraag', (w, g, bericht) => w.comm.wis('lid1', g.id, bericht.id)],
  ['ondertussen beantwoord', w => w.gast.stuurZaak('ZAAK', 'lid1', 'Receptie', 'Het team antwoordde al.')],
  ['zelfde tekst met andere berichtidentiteit', (w, g) => { w.db.data.commBerichten[g.id][0].id = 'vervangend-bericht'; }],
  ['laatste grens veranderd', (w, g) => { g.laatst = '2027-01-01T00:00:00Z'; }],
  ['andere afdeling', (w, g) => { g.meta.dept = 'Security'; }],
  ['andere zaak', (w, g) => { g.meta.zaak = 'ANDERE'; }],
  ['identiteit vervangen achter dezelfde sleutel', (w, g) => {
    w.db.data.commGesprekken = w.db.data.commGesprekken.filter(x => x.id !== g.id);
    w.vraag('Kan ik later inchecken?');
  }],
  ['gesprek verdwenen', (w, g) => { w.db.data.commGesprekken = w.db.data.commGesprekken.filter(x => x.id !== g.id); }],
  ['zaakdeelname ingetrokken', (w, g) => { g.deelnemers = ['lid1']; }],
  ['gastdeelname ingetrokken', (w, g) => { g.deelnemers = ['zaak:ZAAK']; }],
  ['oude voorstelbron ontbreekt', w => { delete w.db.data.marketingbalie.ZAAK[0].gastlijn.bron; }]
];
for (const [naam, wijzig] of veranderingen) {
  test('Support: ' + naam + ' weigert het gelezen akkoord zonder nieuwe effecten', () => {
    const w = wereld(); const { g, bericht } = w.vraag(); const v = w.bereid();
    wijzig(w, g, bericht);
    const voor = w.stand();
    assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 409);
    assert.deepEqual(w.stand(), voor, 'geen balie-, chat-, journaal-, save-, sein- of meldingseffect');
  });
}

test('Support: ook direct voor de verzendeigenaar wordt de volledige bron opnieuw gelezen', () => {
  const w = wereld(); w.vraag(); const v = w.bereid();
  const controleer = w.uitgangen.gastchat.controleer;
  let naExterneWijziging;
  w.uitgangen.gastchat.controleer = (...args) => {
    assert.equal(controleer(...args), null);
    w.vraag('Nieuwe context na de eerste controle.');
    naExterneWijziging = w.stand();
    return null;
  };
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 409);
  assert.deepEqual(w.stand(), naExterneWijziging);
});

for (const wie of ['lid1', 'zaak:ZAAK']) {
  test('Support: verwijderde deelname van ' + wie + ' verbergt vraag, sleutel en citerend concept zonder herstel', () => {
    const w = wereld(); const { g } = w.vraag('Mijn medicatie is PRIVATUM.'); const v = w.bereid();
    const a = w.besluit({ id: v.id, actie: 'aanpassen', gezienConcept: v.concept, concept: 'Over uw PRIVATUM: wij vragen het na.' });
    assert.equal(a.ok, true);
    g.deelnemers = g.deelnemers.filter(x => x !== wie);
    const voor = w.stand(), gelezen = w.balie()[0];
    assert.equal(gelezen.geblokkeerd, true);
    assert.equal(gelezen.concept, '');
    assert.doesNotMatch(JSON.stringify(gelezen), /PRIVATUM|Stille Reiger|lid1|Receptie|gastlijn|berichtenAfdruk/);
    assert.doesNotThrow(() => w.m.ochtend.lees('ZAAK'), 'de neutrale kaart blijft leesbaar voor de ochtend');
    assert.deepEqual(w.stand(), voor, 'lezen herstelt geen relatie en wist geen historie');
    const nee = w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: a.voorstel.concept });
    assert.equal(nee.status, 409);
    assert.deepEqual(w.stand(), voor);
    const afgewezen = w.besluit({ id: v.id, actie: 'afwijzen' });
    assert.equal(afgewezen.ok, true);
    assert.doesNotMatch(JSON.stringify(afgewezen), /PRIVATUM|Stille Reiger|lid1|Receptie|gastlijn/);
    assert.equal(w.db.data.marketingbalie.ZAAK[0].gastlijn.vraag, 'Mijn medicatie is PRIVATUM.');
    assert.deepEqual(g.deelnemers, voor.data.commGesprekken[0].deelnemers);
  });
}

test('Support: oud voorstel zonder bron op een alleen historische chat wordt niet geimporteerd door lezen of akkoord', () => {
  const w = wereld();
  w.db.data.guestChats = { 'ZAAK|lid1|Receptie': { supplierCode: 'ZAAK', customerKey: 'lid1', dept: 'Receptie',
    messages: [{ from: 'guest', text: 'PRIVATUM', at: '2026-12-01T12:00:00Z' }] } };
  w.db.data.marketingbalie = { ZAAK: [{ id: 'oud', soort: 'antwoord', uitgang: 'gastchat', status: 'wacht',
    concept: 'Over PRIVATUM', gastlijn: { key: 'gast:ZAAK|lid1|Receptie', vraag: 'PRIVATUM' } }] };
  const voor = w.stand();
  assert.doesNotMatch(JSON.stringify(w.balie()), /PRIVATUM|lid1|Receptie/);
  assert.equal(w.besluit({ id: 'oud', actie: 'goedkeuren', gezienConcept: 'Over PRIVATUM' }).status, 409);
  assert.deepEqual(w.stand(), voor);
  assert.equal(Object.hasOwn(w.db.data, 'commGesprekken'), false);
});

for (const fout of ['weigering', 'exception', 'geen bericht']) {
  test('Support: verzendeigenaar meldt ' + fout + '; geen vals akkoord, journaal of melding', () => {
    const w = wereld(); w.vraag(); const v = w.bereid(), voor = w.stand();
    w.gast.stuurZaak = () => {
      if (fout === 'exception') throw new Error('verbinding weg');
      return fout === 'weigering' ? { status: 409, error: 'gesprek gesloten' } : undefined;
    };
    const r = w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept });
    assert.equal(r.status, fout === 'weigering' ? 409 : 503);
    if (fout !== 'weigering') assert.equal(r.onzeker, true);
    assert.deepEqual(w.stand(), voor);
  });
}

test('Support: savefout na RAM-invoeging is onzeker; geen vals verzendbewijs of automatische herhaling', () => {
  const w = wereld(); const { g } = w.vraag(); const v = w.bereid();
  const balieVoor = structuredClone(w.db.data.marketingbalie), journaalVoor = structuredClone(w.db.data.marketingjournaal);
  const meldVoor = structuredClone(w.effecten.meldingen);
  w.saveFout();
  const r = w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept });
  assert.equal(r.status, 503);
  assert.equal(r.onzeker, true);
  assert.equal(w.comm.gesprek('lid1', g.id).berichten.at(-1).tekst, v.concept, 'RAM is geen duurzaam verzendbewijs');
  assert.deepEqual(w.db.data.marketingbalie, balieVoor);
  assert.deepEqual(w.db.data.marketingjournaal, journaalVoor);
  assert.deepEqual(w.effecten.meldingen, meldVoor);
  const na = w.stand();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 409);
  assert.deepEqual(w.stand(), na);
});

test('Support: ook eerdere gelezen inhoud buiten het vraagfragment bindt het akkoord', () => {
  const w = wereld(); const { g, bericht } = w.vraag('Eerste relevante context.');
  for (const tekst of ['Tweede vraag.', 'Derde vraag.', 'Vierde vraag.', 'Vijfde vraag.']) w.vraag(tekst);
  const v = w.bereid();
  assert.doesNotMatch(v.gastlijn.vraag, /Eerste relevante context/);
  w.comm.wijzig('lid1', g.id, bericht.id, 'De eerdere context is gewijzigd.');
  const voor = w.stand();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 409);
  assert.deepEqual(w.stand(), voor);
});

test('Support: alleen gelezen zetten of reageren verandert de gebonden berichtinhoud niet', () => {
  const w = wereld(); const { g, bericht } = w.vraag(); const v = w.bereid();
  w.comm.lees('zaak:ZAAK', g.id);
  w.comm.reactie('zaak:ZAAK', g.id, bericht.id, '👍');
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).voorstel.uitgevoerd, true);
  assert.equal(w.comm.gesprek('lid1', g.id).berichten.at(-1).tekst, v.concept);
});

test('Support: een verzonden of later afgeschermd gastantwoord wordt geen marketinginhoud', () => {
  const w = wereld(); const { g } = w.vraag(); const v = w.bereid();
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).ok, true);
  for (const intrekken of [false, true]) {
    if (intrekken) g.deelnemers = ['lid1'];
    const voor = w.stand();
    const r = w.m.repurposer.hergebruik('ZAAK', { id: v.id }, 'Marta');
    assert.equal(r.status, 409);
    assert.match(r.error, /supportvoorstel/);
    assert.deepEqual(w.stand(), voor);
  }
});

function oudeVoorraad(w) {
  w.db.data.guestChats = { 'ZAAK|lid1|Receptie': {
    supplierCode: 'ZAAK', customerKey: 'lid1', dept: 'Receptie', codename: 'Stille Reiger',
    messages: [{ from: 'guest', text: 'Historische context: een allergie.', at: '2025-01-01T10:00:00Z' }],
    unreadGuest: 0, unreadPartner: 1
  } };
}

test('Support: voorbereiding voltooit via de eigenaar de import bij een al zichtbare kernlijn', () => {
  const w = wereld();
  // Echte kernmontage van een bestaande lijn, nog zonder gastbrug/importmerk.
  const g = w.comm.gesprekMaak({ soort: 'order', deelnemers: ['lid1', 'zaak:ZAAK'], door: 'lid1',
    meta: { sleutel: 'gast:ZAAK|lid1|Receptie', zaak: 'ZAAK', dept: 'Receptie', bron: 'Zaak', codename: 'Stille Reiger' } });
  const bericht = w.comm.bericht({ gesprekId: g.id, van: 'lid1', tekst: 'De huidige vraag.' });
  oudeVoorraad(w);
  assert.equal(g.meta.oudBinnen, undefined);
  const voor = w.stand();
  const lijnen = w.k.gastchats('ZAAK');
  assert.equal(lijnen.length, 1);
  assert.equal(typeof g.meta.oudBinnen, 'string');
  assert.ok(Number.isFinite(Date.parse(g.meta.oudBinnen)));
  assert.equal(lijnen[0].bron.oudBinnen, g.meta.oudBinnen);
  assert.equal(lijnen[0].vraag, 'Historische context: een allergie.\nDe huidige vraag.');
  assert.deepEqual(w.comm.gesprek('zaak:ZAAK', g.id).berichten.map(m => m.tekst),
    ['Historische context: een allergie.', 'De huidige vraag.']);
  assert.deepEqual(w.db.data.commBerichten[g.id].find(m => m.id === bericht.id),
    voor.data.commBerichten[g.id].find(m => m.id === bericht.id));
  // Volledige snapshot: alleen de bestaande importvelden mogen veranderen.
  const verwacht = structuredClone(voor.data);
  verwacht.commGesprekken[0].meta.oudBinnen = g.meta.oudBinnen;
  verwacht.commBerichten[g.id] = structuredClone(w.db.data.commBerichten[g.id]);
  verwacht.commStand = structuredClone(w.db.data.commStand);
  assert.deepEqual(w.db.data, verwacht);
  assert.equal(w.effecten.saves, voor.effecten.saves + 1, 'de communicatie-eigenaar bewaart de import eenmaal');
  assert.deepEqual(w.effecten.seinen, voor.effecten.seinen);
  assert.deepEqual(w.effecten.meldingen, voor.effecten.meldingen);
  const v = w.bereid();
  assert.equal(v.gastlijn.vraag, lijnen[0].vraag);
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).voorstel.uitgevoerd, true);
  assert.deepEqual(w.comm.gesprek('lid1', g.id).berichten.map(m => m.tekst),
    ['Historische context: een allergie.', 'De huidige vraag.', v.concept], 'bij verzending komt geen ongeziene import meer tussenbeide');
});

test('Support: onvoltooide historische import weigert lezing en akkoord zonder bron-, save- of meldwijziging', () => {
  const w = wereld(); const { g } = w.vraag(); const v = w.bereid();
  const lijn = w.db.data.marketingbalie.ZAAK[0].gastlijn;
  delete g.meta.oudBinnen;
  oudeVoorraad(w);
  const voor = w.stand();
  assert.equal(w.balie()[0].geblokkeerd, true);
  assert.equal(w.k.gastControle('ZAAK', lijn, v.concept).status, 409);
  assert.equal(w.k.gastAntwoord('ZAAK', lijn, v.concept).status, 409);
  assert.equal(w.besluit({ id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }).status, 409);
  assert.deepEqual(w.stand(), voor);
  assert.equal(g.meta.oudBinnen, undefined);
  assert.equal(w.comm.gesprek('lid1', g.id).berichten.length, 1, 'de oude voorraad blijft onaangeroerd');
});

for (const wie of ['lid1', 'zaak:ZAAK']) {
  test('Support: voorbereiding importeert nooit over ingetrokken deelname van ' + wie, () => {
    const w = wereld(); const { g } = w.vraag();
    delete g.meta.oudBinnen;
    g.deelnemers = g.deelnemers.filter(x => x !== wie);
    oudeVoorraad(w);
    const voor = w.stand();
    assert.equal(w.m.support.antwoordVoorstellen('ZAAK').gemaakt, 0);
    assert.deepEqual(w.stand(), voor);
    assert.equal(g.meta.oudBinnen, undefined);
  });
}
