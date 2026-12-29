/* DE EERSTE DAG VAN EEN VERSE PRODUCTIE, langs de deuren die er echt zijn.

   Geen zaaiing en geen databasefixture: de eigenaar opent zijn account met de
   startsleutel, zet een passkey, machtigt zichzelf voor het kantoor en opent het
   technische bord; de eerste ondernemer dient een aanvraag in, het kantoor keurt
   die goed en tekent de eerste termijn af, en dan pas bestaat er een zaak.
   Gebruikt door test/verse-database.pg.test.js. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), { randomUUID } = require('node:crypto');
const { maakAuthenticator } = require('../webauthn-authenticator');

const APP = 'https://rtg.voorbeeld.test', EIGENAAR = 'eigenaar@echtdomein.nl', STARTSLEUTEL = 'proefsleutel-eerste-start-2026';
const WACHTWOORD = 'Geheim123!x';

/* Een volledige productieconfiguratie. Alleen configuratie: er gaat geen mail,
   media of anker de deur uit, een proef belt de officiële regelbronnen niet
   (HANDELSREGELS_UIT), en de privésleutel van het anker blijft buiten. */
function productie(tmp) {
  const ankers = ['anker-a', 'anker-b'].map(n => path.join(tmp, n));
  ankers.forEach(p => fs.mkdirSync(p));
  return { NODE_ENV: 'production', RTG_DEMO: '0', RTG_DATA_DIR: tmp,
    STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
    TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
    APP_URL: APP + '/', SMTP_URL: 'smtp://rtg:test@mail.voorbeeld.test:587',
    RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://alarm.voorbeeld.test/rtg',
    RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
    RTG_OWNER_EMAIL: EIGENAAR, RTG_OWNER_BOOTSTRAP: STARTSLEUTEL,
    OFFICE_CODE: 'GEHEIME-CODE-123', OFFICE_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
    RTG_MEDIA_BACKEND: 's3', RTG_MEDIA_S3_ENDPOINT: 'https://media.voorbeeld.test',
    RTG_MEDIA_S3_BUCKET: 'rtg-test', RTG_MEDIA_S3_KEY: 'test-key', RTG_MEDIA_S3_SECRET: 'test-secret',
    ...require('./auditanker-sleutels').publiekeEnv(tmp), RTG_AUDIT_ANKER_DIRS: ankers.join(','),
    HANDELSREGELS_UIT: '1', RTG_ISOLATIE_AFDWINGEN: '1', RTG_BETALEN_UIT: '1', RTG_AI_UIT: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1' };
}

/* `vraag(pad, body, token)` geeft { status, body }. Elke stap moet lukken. */
module.exports = vraag => {
  const stap = async (pad, body, token, hoort = 200) => {
    const r = await vraag(pad, body, token);
    if (r.status !== hoort) throw new Error('eerste dag: ' + pad + ' gaf ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 300));
    return r.body;
  };
  const lid = async (naam, email, extra) => (await stap('/api/auth/register', { name: naam, email, phone: '0612000111',
    password: WACHTWOORD, geboortedatum: '1980-01-01', tier: 'rtg', pasApp: 'rtg', ...extra })).token;

  async function eigenaar() {
    const sleutel = maakAuthenticator(new URL(APP).hostname);
    const eigen = await lid('Eigenaar Proef', EIGENAAR, { eigenaarSleutel: STARTSLEUTEL });
    const op = await stap('/api/webauthn/registreer/opties', { huidig: WACHTWOORD }, eigen);
    await stap('/api/webauthn/registreer', { antwoord: sleutel.registratieAntwoord(op.opties.challenge, APP), naam: 'Toestel' }, eigen);
    const { bevestiging } = await stap('/api/account/start', { rol: 'kantoor' }, eigen, 401);
    const { token: kantoor } = await stap('/api/account/start', { rol: 'kantoor', ceremonie: bevestiging.ceremonie,
      antwoord: sleutel.loginAntwoord(bevestiging.opties.challenge, APP, 1) }, eigen);
    const { token: techniek } = await stap('/api/techniek/inloggen', { login: EIGENAAR, wachtwoord: WACHTWOORD });
    return { eigen, kantoor, techniek };
  }

  async function eersteZaak(kantoor, soort = 'hotel') {
    const email = 'ondernemer-' + randomUUID().slice(0, 8) + '@voorbeeld.test';
    const ondernemer = await lid('Eerste Ondernemer', email);
    const { ontvangst } = await stap('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'business', naam: 'Eerste Ondernemer',
      contact: email, viaUitnodiging: true, bedrijf: { naam: 'Eerste Zaak', type: soort, plaats: 'Amsterdam' } }, ondernemer);
    const id = ontvangst.aanvraagId;
    await stap('/api/aanmelding/beslis', { id, besluit: 'geaccepteerd', contractEuro: 5000, notitie: 'proef' }, kantoor);
    const { zaak } = await stap('/api/aanmelding/termijn-voldaan', { id, maand: 1 }, kantoor);
    return { ondernemer, zaak: (await stap('/api/account/start', { rol: 'personeel', code: zaak.code, staffId: zaak.staffId }, ondernemer)).token };
  }
  return { stap, lid, eigenaar, eersteZaak };
};
Object.assign(module.exports, { productie, WACHTWOORD });
