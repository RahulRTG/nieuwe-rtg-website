'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {harness, deferred, mediaStream} = require('./lib/call-owner');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('audio en video vragen de juiste media; knoppen en ophangen bedienen dezelfde tracks', async () => {
  for (const video of [false, true]) {
    const h = harness();
    assert.equal(await h.owner.begin(video), true);
    assert.deepEqual(h.mediaRequests, [{audio: true, video: video ? {facingMode: 'user'} : false}]);
    assert.equal(h.requests.find(r => r.body?.kind === 'ring').body.video, video);
    h.node('#csMute').click();
    assert.equal(h.streams[0].getAudioTracks()[0].enabled, false);
    assert.equal(h.node('#csMute').attrs['aria-pressed'], 'true');
    if (video) { h.node('#csCam').click(); assert.equal(h.streams[0].getVideoTracks()[0].enabled, false); }
    await h.owner.signal({kind: 'accept', from: 'first'});
    h.node('#csWeg').click();
    assert.equal(h.owner.state(), null);
    assert.equal(h.pcs[0].closed, 1, 'pc.close mag de beëindiging niet opnieuw binnenlopen');
    assert.ok(h.streams[0].getTracks().every(t => t.stopped === 1));
    assert.equal(h.node('#csLocal').srcObject, null);
    assert.equal(h.node('#csRemote').srcObject, null);
    assert.equal(h.requests.filter(r => r.body?.kind === 'hangup').length, 1);
    assert.equal(await h.owner.begin(video), true);
    assert.equal(h.node('#csMute').attrs['aria-pressed'], 'false');
  }
});

test('mediafouten tonen de mediapoortmelding en versturen geen belsignaal', async () => {
  for (const kort of ['Microfoon geweigerd', 'Camera ontbreekt', 'Microfoon is al in gebruik']) {
    const h = harness({media: async () => { const e = new Error('media'); e.rtg = {kort}; throw e; }});
    assert.equal(await h.owner.begin(true), false);
    assert.equal(h.owner.state(), null);
    assert.ok(h.messages.includes(kort));
    assert.equal(h.requests.filter(r => r.url === '/api/member/call').length, 0);
    assert.equal(h.node('#callScreen').classList.contains('open'), false);
  }
});

test('dubbel tikken opent één mediaverzoek en behoudt de oorspronkelijke gesprekspartner', async () => {
  const pending = deferred(), stream = mediaStream();
  const h = harness({media: () => pending.promise});
  const first = h.owner.begin(true);
  await tick();
  h.owner.setTarget('other', 'Andere');
  const second = h.owner.begin(false);
  pending.resolve(stream);
  await first; await second;
  assert.equal(h.mediaRequests.length, 1);
  assert.equal(h.owner.state().withKey, 'first');
  assert.equal(h.requests.find(r => r.body?.kind === 'ring').body.toKey, 'first');
});

test('ophangen of pagehide tijdens toestemming stopt ook een later ontvangen stream', async () => {
  for (const exit of ['hangup', 'pagehide']) {
    const pending = deferred(), stream = mediaStream();
    const h = harness({media: () => pending.promise});
    const started = h.owner.begin(true); await tick();
    if (exit === 'pagehide') h.events.pagehide({}); else h.owner.end(true);
    pending.resolve(stream);
    assert.equal(await started, false);
    assert.equal(h.owner.state(), null);
    assert.ok(stream.getTracks().every(t => t.stopped === 1));
    assert.equal(h.requests.filter(r => r.body?.kind === 'ring').length, 0);
  }
});

test('inkomende annulering tijdens opnemen kan geen spookgesprek of gelekte camera maken', async () => {
  const pending = deferred(), stream = mediaStream();
  const h = harness({media: () => pending.promise});
  await h.owner.signal({kind: 'ring', from: 'peer', codename: 'Peer', video: true});
  const accepted = h.owner.accept(); await tick();
  await h.owner.signal({kind: 'hangup', from: 'peer'});
  pending.resolve(stream);
  const result = await accepted;
  assert.equal(h.owner.incoming(), null);
  assert.equal(h.owner.state(), null);
  assert.ok(stream.getTracks().every(t => t.stopped === 1));
  assert.equal(h.requests.filter(r => r.body?.kind === 'accept').length, 0);
  assert.equal(result, false);
});

test('afgewezen accept/ring en mislukte WebRTC-onderhandeling sluiten media met feedback', async () => {
  for (const kind of ['ring', 'accept', 'offer', 'answer', 'ice']) {
    const h = harness({api: (url, body) => body?.kind === kind ? Promise.reject(new Error(kind + ' geweigerd')) : undefined});
    if (kind === 'accept' || kind === 'answer') {
      await h.owner.signal({kind: 'ring', from: 'first', codename: 'Eerste', video: true});
      await h.owner.accept();
      if (kind === 'answer') await h.owner.signal({kind: 'offer', from: 'first', payload: {type: 'offer'}});
    } else {
      await h.owner.begin(true);
      if (kind === 'offer' || kind === 'ice') await h.owner.signal({kind: 'accept', from: 'first'});
      if (kind === 'ice') { h.pcs[0].onicecandidate({candidate: {candidate: 'test'}}); await tick(); }
    }
    assert.equal(h.owner.state(), null, kind);
    assert.ok(h.streams[0].getTracks().every(t => t.stopped === 1), kind);
    assert.ok(h.messages.includes(kind + ' geweigerd'), kind);
  }
  const h = harness({offerError: true});
  await h.owner.begin(false);
  await assert.doesNotReject(h.owner.signal({kind: 'accept', from: 'first'}));
  assert.equal(h.owner.state(), null);
  assert.ok(h.messages.includes('Aanbod mislukt'));
});

test('late fouten en track-events van een oud gesprek raken een nieuw gesprek niet', async () => {
  const late = deferred();
  const h = harness({api: (url, body) => body?.kind === 'offer' ? late.promise : undefined});
  await h.owner.begin(false);
  const negotiation = h.owner.signal({kind: 'accept', from: 'first'}); await tick();
  const old = h.pcs[0];
  h.owner.end(true);
  await h.owner.begin(true);
  const current = h.owner.state();
  old.ontrack({streams: [mediaStream()]});
  old.connectionState = 'failed'; old.onconnectionstatechange();
  late.reject(new Error('oude fout')); await negotiation;
  assert.equal(h.owner.state(), current);
  assert.equal(h.node('#csRemote').srcObject, null);
  assert.ok(h.streams[1].getTracks().every(t => t.stopped === 0));
  assert.ok(!h.messages.includes('oude fout'));
});

test('onderhandelingsfout meldt ophangen ook aan de wachtende peer zonder PeerConnection', async () => {
  let caller, receiver;
  const relay = target => (url, body) => {
    if (url === '/api/member/call') return target().owner.signal({...body, from: 'first', codename: 'Eerste'}).then(() => ({}));
  };
  caller = harness({offerError: true, api: relay(() => receiver)});
  receiver = harness({api: relay(() => caller)});
  await caller.owner.begin(true);
  assert.equal(receiver.owner.incoming().from, 'first');
  await receiver.owner.accept();
  await tick();
  assert.equal(caller.owner.state(), null);
  assert.equal(receiver.owner.state(), null);
  assert.equal(receiver.pcs.length, 0, 'de peer heeft nog geen offer ontvangen');
  assert.ok(receiver.streams[0].getTracks().every(t => t.stopped === 1));
  assert.equal(caller.requests.filter(r => r.body?.kind === 'hangup').length, 1);
});

test('twee owners doorlopen ring, accept, offer, answer en hangup zonder een tweede call-owner', async () => {
  let caller, receiver;
  const relay = target => (url, body) => url === '/api/member/call'
    ? target().owner.signal({...body, from: 'first', codename: 'Eerste'}).then(() => ({})) : undefined;
  caller = harness({api: relay(() => receiver)});
  receiver = harness({api: relay(() => caller)});
  await caller.owner.begin(false);
  await receiver.owner.accept();
  assert.equal(caller.pcs.length, 1); assert.equal(receiver.pcs.length, 1);
  assert.equal(caller.pcs[0].remoteDescription.type, 'answer');
  assert.equal(receiver.pcs[0].remoteDescription.type, 'offer');
  assert.equal(receiver.mediaRequests[0].video, false);
  caller.owner.end(true); await tick();
  assert.equal(receiver.owner.state(), null);
  assert.ok(receiver.streams[0].getTracks().every(t => t.stopped === 1));
});

test('Comm-seam gebruikt alleen actuele connecties en verwerkt de bel-query eenmaal', async () => {
  const h = harness({href: 'https://rtg.test/apps/app.html?bel=Eerste&video=1&pas=rtg'});
  assert.equal(typeof h.social.belNaam, 'function');
  await assert.rejects(h.social.belNaam('Geen connectie', true), /bestaande connectie/);
  assert.equal(h.mediaRequests.length, 0);
  h.context.sessionStorage.setItem('rtg.comm.call-intent', JSON.stringify({naam: 'Eerste', video: true, at: Date.now()}));
  h.owner.query(); h.owner.query(); await tick();
  assert.equal(h.mediaRequests.length, 1);
  assert.equal(h.mediaRequests[0].video.facingMode, 'user');
  assert.equal(h.context.location.href, 'https://rtg.test/apps/app.html?pas=rtg');
});

test('de Edge ontvangt direct belstaat; verkleinen behoudt media, tonen herstelt uitsluitend het scherm', async () => {
  const h = harness(), states = [];
  let captionStops = 0;
  h.context.RTGMeelezen = {maak: () => ({el: {style: {cssText: ''}}, stop() { captionStops++; }, leeg() {}})};
  h.context.addEventListener('rtg-call-state', e => states.push(e.detail));
  await h.owner.begin(true);
  const active = h.owner.state();
  assert.ok(states.some(s => s.kind === 'starting'));
  assert.equal(states.at(-1).kind, 'active');
  assert.equal(h.pcs.length, 0, 'belstaat bestaat al vóór de peer opneemt');
  h.events['rtg-call-action']({detail: {action: 'minimize'}});
  assert.equal(h.owner.state(), active);
  assert.equal(h.node('#callScreen').classList.contains('open'), false);
  assert.equal(states.at(-1).minimized, true);
  assert.ok(h.streams[0].getTracks().every(t => t.stopped === 0));
  assert.equal(captionStops, 0);
  h.events['rtg-call-action']({detail: {action: 'show'}});
  assert.equal(h.node('#callScreen').classList.contains('open'), true);
  assert.equal(states.at(-1).minimized, false);
  assert.deepEqual(Object.keys(states.at(-1)).sort(), ['cameraOff','duration','kind','minimized','muted','name','pending','video']);
  h.owner.end(true);
  assert.equal(states.at(-1).kind, 'idle');
  assert.equal(captionStops, 1, 'ophangen stopt ook de ondertitelaar');
});
