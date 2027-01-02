'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const { keurCommunicatie }=require('../server/config/productie-communicatie');
const turn=require('../server/config/turn');
const iceServers=require('../server/routes/social').iceServers;

const STERK='T9!relay-A7#tijdelijk-B4$geheim-C8%2026';

const basis=() => ({
  APP_URL:'https://app.rahultravelgroup.com',
  SMTP_URL:'smtps://smtp.example.test:465',
  RTG_MAIL_PUBLIEK_BASIS:'rahultravelgroup.com',
  MAIL_PROVIDER_DKIM:'1',
  MAIL_INBOUND_PROVIDER:'aws-ses',
  SES_INBOUND_SECRET:'x'.repeat(40),
  RTG_HERSTEL_SMS_UIT_BEWUST:'1',
  STUN_PUBLIC_HOST:'stun.rahultravelgroup.com',
  STUN_URL:'stun:stun.rahultravelgroup.com:3478',
  TURN_URL:'turns:turn.rahultravelgroup.com:5349?transport=tcp',
  TURN_SECRET:STERK
});
const keur=env => {
  const fouten=[], waarschuwingen=[];
  keurCommunicatie(env, fouten, waarschuwingen, false);
  return { fouten, waarschuwingen };
};

test('publieke mail met provider-DKIM en ondertekende SES-brug is productieklaar', () => {
  const r=keur(basis());
  assert.deepEqual(r.fouten, []);
  assert.equal(r.waarschuwingen.some(x => /ondertekent smarthost-mail niet/.test(x)), false);
});

test('publieke mail faalt dicht zonder inkomende route of sterk SES-geheim', () => {
  const geenRoute=basis(); delete geenRoute.MAIL_INBOUND_PROVIDER;
  assert.equal(keur(geenRoute).fouten.some(x => /inkomende mailroute/.test(x)), true);
  const zwak=basis(); zwak.SES_INBOUND_SECRET='kort';
  assert.equal(keur(zwak).fouten.some(x => /minstens 32/.test(x)), true);
});

test('publieke Connection-calls vereisen een echte TURN-keten', () => {
  const zonder=basis(); delete zonder.TURN_URL; delete zonder.TURN_SECRET;
  const dicht=keur(zonder);
  assert.equal(dicht.fouten.some(x => /TURN_URL ontbreekt/.test(x)), true);
  assert.equal(dicht.fouten.some(x => /TURN-authenticatie/.test(x)), true);

  const zwak=basis(); zwak.TURN_SECRET='kort';
  assert.equal(keur(zwak).fouten.some(x => /TURN-authenticatie/.test(x)), true);

  /* Een vaste TURN_USER/TURN_PASS gaat ongewijzigd naar elke browser en
     verloopt nooit: een permanente frontendcredential. Publieke productie
     weigert hem, ook als hij sterk is; alleen TURN_SECRET (TURN REST) telt. */
  const vast=basis(); delete vast.TURN_SECRET;
  vast.TURN_USER='rtg'; vast.TURN_PASS='V8!vast-A3#wachtwoord-B7$relay-C9%2026';
  assert.equal(keur(vast).fouten.some(x => /vaste TURN_USER\/TURN_PASS is in publieke productie niet toegestaan/.test(x)), true);
  assert.equal(turn.projecteerTurn(vast, { publiekeProductie:true }).server, null);
  assert.ok(turn.projecteerTurn(vast, { publiekeProductie:false }).server, 'lokaal blijft de vaste route bruikbaar');
});

test('publieke TURN-config weigert plaintext, onvolledige, lokale en test-relays', () => {
  for (const url of [
    'turn:turn.rahultravelgroup.com:3478',
    'turns:turn.rahultravelgroup.com',
    'turns:turn.rahultravelgroup.com:0',
    'turns:turn.rahultravelgroup.com:65536',
    'turns:localhost:5349',
    'turns:127.0.0.1:5349',
    'turns:10.0.0.8:5349',
    'turns:[::1]:5349',
    'turns:[::ffff:7f00:1]:5349',
    'turns:[::ffff:a00:1]:5349',
    'turns:[::ffff:c0a8:1]:5349',
    'turns:turn.example.test:5349',
    'turns:turn.voorbeeld.nl:5349',
    'turns:user@turn.rahultravelgroup.com:5349',
    'turns:turn.rahultravelgroup.com:5349?transport=udp',
    'turns:turn.rahultravelgroup.com:5349?transport=tcp&onbekend=1',
    'turns:turn.rahultravelgroup.com:5349,'
  ]) {
    const env=basis(); env.TURN_URL=url;
    assert.equal(keur(env).fouten.some(x => /TURN_URL is niet veilig/.test(x)), true, url);
  }
});

test('UDP-TURN mag naast turns: (besluit 6 oktober 2026), nooit alleen, nooit kaal of via TCP', () => {
  const beide=basis(); beide.TURN_URL='turns:turn.rahultravelgroup.com:5349?transport=tcp,turn:turn.rahultravelgroup.com:3478?transport=udp';
  assert.equal(keur(beide).fouten.some(x => /TURN/.test(x)), false, 'turns: plus turn:?transport=udp is geldig');
  assert.deepEqual(turn.ontleedLijst(beide.TURN_URL, { publiekeProductie:true }).fouten, []);
  for (const url of ['turn:turn.rahultravelgroup.com:3478?transport=udp',
    'turns:turn.rahultravelgroup.com:5349?transport=tcp,turn:turn.rahultravelgroup.com:3478?transport=tcp',
    'turns:turn.rahultravelgroup.com:5349?transport=tcp,turn:turn.rahultravelgroup.com:3478']) {
    const env=basis(); env.TURN_URL=url;
    assert.equal(keur(env).fouten.some(x => /TURN_URL is niet veilig/.test(x)), true, url);
    assert.equal(turn.projecteerTurn(env, { publiekeProductie:true }).server, null, url);
  }
  assert.equal(turn.ontleedLijst('turn:turn.rahultravelgroup.com:3478?transport=udp', { publiekeProductie:true })
    .fouten.some(f => f.reden === 'turns-adres-ontbreekt'), true, 'alleen UDP komt niet door elke firewall');
});

test('een TURN-credential draagt standaard vier uur en nooit langer', () => {
  const env=basis();
  const p=turn.projecteerTurn(env, { publiekeProductie:true, nu:()=>1_000_000_000 });
  assert.equal(Number(p.server.username.split(':')[0]), 1_000_000 + 4*3600);
  assert.equal(turn.ttlVan({ TURN_CREDENTIAL_TTL:'99999' }), 4*3600);
  assert.equal(turn.ttlVan({ TURN_CREDENTIAL_TTL:'600' }), 600);
  assert.equal(turn.ttlVan({ TURN_CREDENTIAL_TTL:'10' }), 300);
});

test('TURN-credentials moeten werkelijk sterk zijn en ICE-projectie bevat geen lege items', () => {
  const herhaald=basis(); herhaald.TURN_SECRET='t'.repeat(48);
  assert.equal(keur(herhaald).fouten.some(x => /TURN-authenticatie/.test(x)), true);
  const placeholder=basis(); delete placeholder.TURN_SECRET;
  placeholder.TURN_USER='rtg'; placeholder.TURN_PASS='CHANGE-ME-PLACEHOLDER-01234567890123456789';
  assert.equal(keur(placeholder).fouten.some(x => /TURN-authenticatie/.test(x)), true);

  const env=basis(); env.TURN_URL=' , ' + env.TURN_URL + ',, ';
  const dev=turn.projecteerTurn(env, { publiekeProductie:false, nu:()=>1_000_000 });
  assert.ok(dev.server);
  assert.deepEqual(dev.server.urls, ['turns:turn.rahultravelgroup.com:5349?transport=tcp']);
  assert.equal(dev.server.urls.some(Boolean), true);
  assert.equal(dev.server.urls.every(Boolean), true);
  const publiek=turn.projecteerTurn(env, { publiekeProductie:true, nu:()=>1_000_000 });
  assert.equal(publiek.server, null, 'publieke runtime projecteert geen gedeeltelijk geldige lijst');
});

test('/api/ice-projectie laat in publieke productie alleen complete veilige items door', () => {
  const env={ NODE_ENV:'production', APP_URL:'https://app.rahultravelgroup.com',
    STUN_PUBLIC_HOST:'stun.rahultravelgroup.com', STUN_URL:'stun:stun.rahultravelgroup.com:3478',
    TURN_URL:'turns:turn.rahultravelgroup.com:5349?transport=tcp', TURN_SECRET:STERK };
  const lijst=iceServers({ hostname:'app.rahultravelgroup.com' }, env);
  assert.equal(lijst.length, 2);
  assert.equal(lijst.every(s => Array.isArray(s.urls) && s.urls.length && s.urls.every(Boolean)), true);
  const onveilig={ ...env, TURN_URL:'turn:turn.rahultravelgroup.com:3478' };
  assert.equal(iceServers({ hostname:'app.rahultravelgroup.com' }, onveilig)
    .some(s => s.urls.some(x => /^turn:/i.test(x))), false,
  'zelfs buiten de startkeuring projecteert de route geen plaintext relay');
});

test('publieke STUN is syntactisch veilig, openbaar en exact aan de eigen host gebonden', () => {
  for (const url of [
    'stun:127.0.0.1:3478',
    'stun:[::ffff:7f00:1]:3478',
    'stun:[::ffff:a00:1]:3478',
    'stun:stun.l.google.com:19302',
    'https://stun.rahultravelgroup.com:3478',
    'stun:stun.rahultravelgroup.com',
    'stun:stun.rahultravelgroup.com:3478,'
  ]) {
    const env=basis(); env.STUN_URL=url;
    assert.equal(keur(env).fouten.some(x => /STUN-configuratie/.test(x)), true, url);
    assert.equal(iceServers(null, { ...env, NODE_ENV:'production' })
      .some(s => s.urls.includes(url)), false, 'onveilige STUN kwam in /api/ice: ' + url);
  }
  const afgeleid=basis(); delete afgeleid.STUN_URL; delete afgeleid.STUN_PUBLIC_HOST;
  assert.deepEqual(turn.projecteerStun(afgeleid, { publiekeProductie:true }).urls,
    ['stun:app.rahultravelgroup.com:3478'], 'zonder override is uitsluitend APP_URL de bron');
});

test('publieke productie staat geen stille Google-STUN-uitgang toe', () => {
  const env=basis(); env.STUN_FALLBACK_GOOGLE='1';
  assert.equal(keur(env).fouten.some(x => /STUN_FALLBACK_GOOGLE/.test(x)), true);
});

test('bellen uit: zonder relais mag de app starten, en dan gaat er ook echt geen belroute open', () => {
  const uit=basis(); for (const v of ['TURN_URL','TURN_SECRET','STUN_URL','STUN_PUBLIC_HOST']) delete uit[v];
  assert.equal(keur(uit).fouten.length > 0, true, 'zonder de vlag blijft het relais verplicht');
  uit.RTG_RTC_UIT='1';
  assert.deepEqual(keur(uit).fouten, []);
  assert.equal(keur(uit).waarschuwingen.some(x => /RTG_RTC_UIT=1/.test(x)), true, 'en het staat in het opstartlog');
  /* De andere helft: dezelfde omgeving opent niets. Zonder deze regels zou de
     vlag een sluiproute langs de relaiseis zijn. */
  const publiek={ ...uit, NODE_ENV:'production' };
  const stand=require('../server/kern/rtc/relaystand').beoordeel({ env:publiek });
  assert.equal(stand.beschikbaar, false);
  assert.deepEqual(require('../server/kern/rtc/ijs').antwoord('sessie:a', { hostname:'app.rahultravelgroup.com', env:publiek }).body.iceServers, []);
  const { maakRtcPoort, SIGNAALROUTES }=require('../server/kern/rtc/poort');
  for (const pad of SIGNAALROUTES) {
    let status=null, lijf=null, door=false;
    maakRtcPoort({ stand:() => stand })({ method:'POST', path:pad, body:{ kind:'ring' } },
      { set() {}, status(s) { status=s; return this; }, json(b) { lijf=b; } }, () => { door=true; });
    assert.equal(door, false, pad); assert.equal(status, 503); assert.equal(lijf.code, 'KILL_SWITCH');
    assert.match(lijf.error, /staan op dit moment uit/);
  }
  // alleen de waarde die de relaystand als "uit" leest, heft de eis op
  for (const waarde of ['0','true','ja',' 1','']) {
    const half={ ...uit, RTG_RTC_UIT:waarde };
    assert.equal(keur(half).fouten.some(x => /TURN_URL ontbreekt/.test(x)), true, JSON.stringify(waarde));
  }
});
