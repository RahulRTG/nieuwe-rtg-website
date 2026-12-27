'use strict';
// Configuration-only fixture; no real media, mail delivery or audit anchoring.
const fs = require('node:fs'), path = require('node:path');
module.exports = (tmp, url, APP) => {
    const pub = path.join(tmp, 'anker.pub');
    fs.writeFileSync(pub, require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }));
    const ankers = ['anker-a', 'anker-b'].map(n => path.join(tmp, n));
    ankers.forEach(p => fs.mkdirSync(p));
    const env = {
      NODE_ENV: 'production', RTG_DEMO: '0', RTG_DATA_DIR: tmp, DATABASE_URL: url,
      STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
      TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
      APP_URL: APP + '/', SMTP_URL: 'smtp://rtg:test@mail.voorbeeld.test:587',
      RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://alarm.voorbeeld.test/rtg',
      RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
      RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl',
      OFFICE_CODE: 'GEHEIME-CODE-123', OFFICE_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
      RTG_MEDIA_BACKEND: 's3', RTG_MEDIA_S3_ENDPOINT: 'https://media.voorbeeld.test',
      RTG_MEDIA_S3_BUCKET: 'rtg-test', RTG_MEDIA_S3_KEY: 'test-key', RTG_MEDIA_S3_SECRET: 'test-secret',
      RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: pub, RTG_AUDIT_ANKER_DIRS: ankers.join(','),
      RTG_ISOLATIE_AFDWINGEN: '1', RTG_BETALEN_UIT: '1', RTG_AI_UIT: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1'
    };
    return env;
};
