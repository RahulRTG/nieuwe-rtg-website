/* BERICHTEN OVER IETS DAT AL VASTLIGT: `vast` op notify en notifySupplier
   (server/opzet/meldingen.js en leveranciersmeldingen.js), in een verzoek zoals dat op
   PostgreSQL loopt. Wat hier bewezen wordt:
   - eerst vastleggen, dan sturen, en niet wachten op het antwoord; lukt het vastleggen
     niet, dan gaat er niets de deur uit en hoort de aanroeper dat;
   - lag er in hetzelfde verzoek al een gewoon bericht klaar, dan blijven ze er allebei;
   - ook langs deze weg gaat een ziekmelding zonder ontvanger alleen naar de managers, en
     krijgt een lid niets waar het geen bericht over wil.
   Draai los: node --test test/melding-vast.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const state = require('../server/db/state');
const context = require('../server/db/verzoekcontext');
const kopie = x => JSON.parse(JSON.stringify(x));

/* Een eigen vastlegging ligt er meteen, en wat het verzoek van diezelfde lijst al had
   staan is daarna weg (server/db/verzoekcontext.js, eigenCommit). `na` geeft wat er na
   het antwoord in de opslag staat. */
function verzoek({ stuk = false } = {}) {
  state.setRuweData({ notifications: {}, supplierNotifications: {}, meldingVoorkeur: { stil: { vluchten: false } }, pushSubs: {}, pushSubsUser: {} });
  const ctx = context.nieuw(), gebeurd = [], weg = (wie, bericht, voor) => gebeurd.push([wie, bericht.title, context.huidige() ? 'met het antwoord' : 'meteen'].concat(voor ? [voor] : []));
  const deel = { crypto, save: () => context.noteerSave(), async bewerkCollectie(naam, werk) {
    await null; if (stuk) throw new Error('de opslag is weg');
    context.eigenWerk(() => { const alles = state.getRuweData(), bak = kopie(alles[naam]); werk(bak); alles[naam] = bak; });
    context.eigenCommit([naam]); gebeurd.push('vast');
  } };
  const { notify } = require('../server/opzet/meldingen')({ ...deel, db: state.db, bus: { publish: (_, b) => weg(b.match, b.data) }, accounts: {}, eigenaar: {}, webpush: null, sessions: {}, tokenHash: x => x });
  const notifySupplier = require('../server/opzet/leveranciersmeldingen')({ ...deel, meldingen: () => state.db.data.supplierNotifications, rtgKlok: { datum: () => new Date() }, sseToSupplier: (code, _, bericht, voor) => weg(code, bericht, voor) });
  const na = naam => { const w = context.wijzigingen(ctx).find(x => x.sleutel === naam); return w ? JSON.parse(w.waardeJson) : kopie(state.getRuweData()[naam]); };
  return { gebeurd, notify, notifySupplier, doe: werk => context.voer(ctx, werk), na, titels: (naam, wie) => (na(naam)[wie] || []).map(m => m.title) };
}
const WEGEN = [['notify', 'notifications', 'lid'], ['notifySupplier', 'supplierNotifications', 'ZAAK']];

for (const [weg, naam, wie] of WEGEN) test(weg + '.vast: eerst vastleggen en dan meteen sturen; lukt dat niet, dan gaat er niets uit', async () => {
  const w = verzoek(); await w.doe(() => w[weg].vast([[wie, { title: 'Een' }], [wie, { title: 'Twee' }]]));
  assert.deepEqual(w.gebeurd, ['vast', [wie, 'Een', 'meteen'], [wie, 'Twee', 'meteen']]); assert.deepEqual(w.titels(naam, wie), ['Twee', 'Een'], 'in een keer, het laatste bovenaan');
  const x = verzoek({ stuk: true }); await assert.rejects(x.doe(() => x[weg].vast([[wie, { title: 'Een' }]])), /de opslag is weg/); assert.deepEqual([x.gebeurd, x.na(naam)], [[], {}]);
  const y = verzoek(); await y.doe(() => y[weg].vast([])); assert.deepEqual(y.gebeurd, [], 'niets te melden is ook niets vastleggen');
});

for (const [weg, naam, wie] of WEGEN) test(weg + '.vast: een gewoon bericht dat in hetzelfde verzoek al klaarlag, gaat niet verloren', async () => {
  const w = verzoek(); await w.doe(async () => { w[weg](wie, { title: 'Gewoon' }); await w[weg].vast([[wie, { title: 'Vast' }]]); });
  assert.deepEqual(w.titels(naam, wie), ['Vast', 'Gewoon']); assert.deepEqual(w.gebeurd, [[wie, 'Gewoon', 'met het antwoord'], [wie, 'Vast', 'met het antwoord']], 'samen, met het antwoord mee');
});

test('notifySupplier.vast: een ziekmelding of sollicitatie zonder ontvanger gaat alleen naar de managers', async () => {
  const w = verzoek(), ALLEEN = { staffId: null };
  await w.doe(() => w.notifySupplier.vast([['ZAAK', { title: 'Ziekmelding' }], ['ZAAK', { title: 'Reactie', beperkt: 'werving' }], ['ZAAK', { title: 'Reispolis' }], ['ZAAK', { title: 'Verlofaanvraag', alleenVoor: { staffId: 'p1' } }]]));
  assert.deepEqual(w.na('supplierNotifications').ZAAK.map(m => [m.title, m.alleenVoor]).reverse(), [['Ziekmelding', ALLEEN], ['Reactie', ALLEEN], ['Reispolis', undefined], ['Verlofaanvraag', { staffId: 'p1' }]]);
  assert.deepEqual(w.gebeurd.slice(1), [['ZAAK', 'Ziekmelding', 'meteen', ALLEEN], ['ZAAK', 'Reactie', 'meteen', ALLEEN], ['ZAAK', 'Reispolis', 'meteen'], ['ZAAK', 'Verlofaanvraag', 'meteen', { staffId: 'p1' }]], 'en het open scherm van een collega krijgt hem ook niet');
});

test('notify.vast: wat een lid uitzette komt niet, en een bericht is nooit een losse tekst', async () => {
  const w = verzoek(); await w.doe(() => w.notify.vast([['stil', { title: 'Vertraging', scope: 'vluchten' }], [null, { title: 'Niemand' }]])); assert.deepEqual([w.gebeurd, w.na('notifications')], [[], {}]);
  await assert.rejects(w.doe(() => w.notify.vast([['lid', { title: 'Goed' }], ['lid', 'zomaar tekst']])), /verwacht een melding als object/); assert.deepEqual([w.gebeurd, w.na('notifications')], [[], {}], 'een van de twee is fout: dan geen van beide');
});
