/* EEN OIDC-PROVIDER OM MEE TE TOETSEN: echte TLS, echte sleutels, echte tokens.

   Zoals ./saml-idp.js voor SAML. De losse toetsen op server/sso/jwt.js tekenen
   hun token zelf en geven het meteen aan de controle; daarmee is niet te zien of
   de DEUR het token ook zo behandelt. Hier loopt de hele dans: discovery en
   sleutelbos over https, een code, de tokenruil met PKCE en clientgeheim.

   HOE HIJ TE BEREIKEN IS. De server weigert een provider op een intern adres
   (sso/haal.js), en dat blijft hier gewoon aanstaan. De kindserver krijgt alleen
   wat een beheerder doet: de naam wijst in een hosts-bestand naar deze machine en
   staat in RTG_SSO_INTERN_HOSTS.
   Het certificaat wordt niet uitgezet maar vertrouwd, met NODE_EXTRA_CA_CERTS.

   Gebruik:
     const idp = await startOidcIdp({ map, klanten: { goed: { paar, alg: 'RS256' } } });
     startServer({ env: { ...idp.env } });
     const { code, state } = idp.gebruikerZegtJa(location);   // de heenreis van /api/sso/start
     idp.stop(); */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const path = require('path');
const { selfSigned } = require('../server/lib/x509');

const NAAM = 'idp.sterkte.test';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function startOidcIdp({ map, klanten }) {
  const tls = selfSigned({ names: [NAAM], cn: NAAM });
  fs.writeFileSync(path.join(map, 'idp-ca.pem'), tls.certPem);
  fs.writeFileSync(path.join(map, 'hosts.js'), `const dns = require('dns'); const echt = dns.lookup;
dns.lookup = (naam, opties, klaar) => naam === ${JSON.stringify(NAAM)} ? echt('127.0.0.1', opties, klaar) : echt(naam, opties, klaar);\n`);
  const codes = new Map();
  let poort = 0;
  const issuer = (org) => 'https://' + NAAM + ':' + poort + '/' + org;

  const server = https.createServer({ key: tls.keyPem, cert: tls.certPem }, (req, res) => {
    const [, org, ...rest] = req.url.split('?')[0].split('/');
    const k = klanten[org], wat = rest.join('/');
    const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (!k) return json(404, { error: 'onbekend' });
    if (wat === '.well-known/openid-configuration') return json(200, { issuer: issuer(org), authorization_endpoint: issuer(org) + '/inloggen',
      token_endpoint: issuer(org) + '/token', jwks_uri: issuer(org) + '/jwks', id_token_signing_alg_values_supported: [k.alg] });
    if (wat === 'jwks') return json(200, { keys: [Object.assign(k.paar.publicKey.export({ format: 'jwk' }), { kid: org, use: 'sig' })] });
    if (wat !== 'token' || req.method !== 'POST') return json(404, { error: 'onbekend' });
    let body = '';
    req.on('data', d => { body += d; });
    req.on('end', () => {
      const p = new URLSearchParams(body), vraag = codes.get(p.get('code'));
      const pkce = crypto.createHash('sha256').update(String(p.get('code_verifier'))).digest('base64url');
      // een provider die dit niet nakijkt, bewijst niets over onze kant
      if (!vraag || vraag.org !== org || vraag.challenge !== pkce || !String(req.headers.authorization || '').startsWith('Basic '))
        return json(400, { error: 'invalid_grant' });
      codes.delete(p.get('code'));
      const sec = Math.floor(Date.now() / 1000);
      const stuk = b64({ alg: k.alg, typ: 'JWT', kid: org }) + '.' + b64({ iss: issuer(org), aud: vraag.clientId, sub: 'sub-' + org,
        nonce: vraag.nonce, email: 'medewerker@' + org + '.test', email_verified: true, name: 'Medewerker ' + org, ...(k.groepen ? { groups: k.groepen } : {}), iat: sec, exp: sec + 300 });
      const sleutel = k.alg === 'ES256' ? { key: k.paar.privateKey, dsaEncoding: 'ieee-p1363' } : k.paar.privateKey;
      json(200, { access_token: 'x', token_type: 'Bearer', id_token: stuk + '.' + crypto.sign('sha256', Buffer.from(stuk), sleutel).toString('base64url') });
    });
  });
  await new Promise(klaar => server.listen(0, '127.0.0.1', klaar));
  poort = server.address().port;

  /* De bezoeker staat op de inlogpagina van zijn provider en logt daar in. */
  function gebruikerZegtJa(location) {
    const u = new URL(location), p = u.searchParams;
    if (u.origin !== 'https://' + NAAM + ':' + poort) throw new Error('de heenreis gaat ergens anders heen: ' + location);
    const code = crypto.randomBytes(12).toString('hex');
    codes.set(code, { org: u.pathname.split('/')[1], nonce: p.get('nonce'), challenge: p.get('code_challenge'), clientId: p.get('client_id') });
    return { code, state: p.get('state') };
  }
  return { issuer, gebruikerZegtJa,
    env: { RTG_SSO_INTERN_HOSTS: NAAM, NODE_EXTRA_CA_CERTS: path.join(map, 'idp-ca.pem'), NODE_OPTIONS: '-r ' + path.join(map, 'hosts.js') },
    stop: () => { server.closeAllConnections(); server.close(); } };
}

module.exports = { startOidcIdp };
