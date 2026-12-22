/* OPSOMMEN WAT ER IN DE OBJECTOPSLAG LIGT (server/media/s3-lijst.js).

   Het hersleutelen loopt alle objecten langs, en op die lijst rust het besluit dat
   een oude sleutel weg mag. Wat hier dus telt: een lijst van meer bladzijden komt
   helemaal terug, het verzoek dat over de lijn gaat is precies het verzoek dat is
   ondertekend, en een half of vreemd antwoord is een fout en geen lege lijst.

   De nep-S3 hieronder rekent de handtekening zelf na uit wat er binnenkomt: pad,
   vraag en kopregels. Dat een echte S3 (MinIO, R2, AWS) hetzelfde antwoordt, bewijst
   deze toets niet; de rekenwijze zelf ligt vast op de voorbeeldvector van AWS.

   MUTATIES die zijn gedraaid (LAT.md regel 2), en die elk een toets laten zakken:
   na een bladzijde stoppen, de vraag buiten de handtekening laten, een foutstatus of
   een vreemd antwoord als lege lijst lezen, "er is meer" zonder vervolg als einde
   nemen, en een object van buiten de prefix doorlaten. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { sigV4, maakS3Backend } = require('../server/media/s3');

const LEEG = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const GEHEIM = 'proefgeheim/van+de-toets';

test('de handtekening onder een lijstverzoek klopt met de voorbeeldvector van AWS', () => {
  // AWS SigV4-documentatie: GET Bucket (List Objects), 20130524T000000Z
  const canonicalRequest = ['GET', '/', 'max-keys=2&prefix=J', 'host:examplebucket.s3.amazonaws.com',
    'x-amz-content-sha256:' + LEEG, 'x-amz-date:20130524T000000Z', '',
    'host;x-amz-content-sha256;x-amz-date', LEEG].join('\n');
  assert.equal(sigV4({ secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1', service: 's3',
    amzDate: '20130524T000000Z', canonicalRequest }), '34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7');
});

const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* Een server die alleen antwoordt op een verzoek waarvan de handtekening klopt met
   wat er werkelijk is verstuurd. `perBladzijde` objecten per keer. */
async function nepS3(t, namen, antwoord) {
  const verzoeken = [];
  const srv = http.createServer((req, res) => {
    const [pad, vraag = ''] = req.url.split('?');
    verzoeken.push(req.url);
    const h = req.headers, datum = h['x-amz-date'];
    const verwacht = sigV4({ secret: GEHEIM, region: 'eu-west-1', service: 's3', amzDate: datum,
      canonicalRequest: [req.method, pad, vraag.split('&').sort().join('&'), 'host:' + h.host,
        'x-amz-content-sha256:' + h['x-amz-content-sha256'], 'x-amz-date:' + datum, '',
        'host;x-amz-content-sha256;x-amz-date', h['x-amz-content-sha256']].join('\n') });
    if (!String(h.authorization).endsWith('Signature=' + verwacht)) return res.writeHead(403).end('SignatureDoesNotMatch');
    const q = new URLSearchParams(vraag);
    if (antwoord) return antwoord(res, q);
    const alle = namen.filter(n => n.startsWith(q.get('prefix'))).sort();
    const van = q.get('continuation-token') ? Number(Buffer.from(q.get('continuation-token').split('=')[1], 'base64')) : 0;
    const deel = alle.slice(van, van + 2), meer = van + 2 < alle.length;
    res.writeHead(200, { 'Content-Type': 'application/xml' }).end('<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><IsTruncated>' + meer + '</IsTruncated>' +
      deel.map(n => '<Contents><Key>' + xml(n) + '</Key><Size>3</Size></Contents>').join('') +
      // een token met tekens die in een vraag gecodeerd moeten worden
      (meer ? '<NextContinuationToken>' + xml('v/1+&=' + Buffer.from(String(van + 2)).toString('base64').replace(/=/g, '')) + '</NextContinuationToken>' : '') +
      '</ListBucketResult>');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { srv.closeAllConnections(); srv.close(r); }));
  const backend = maakS3Backend({ bucket: 'proefbucket', region: 'eu-west-1', key: 'AKPROEF', secret: GEHEIM,
    endpoint: 'http://127.0.0.1:' + srv.address().port, prefix: 'media/', timeoutMs: 2000 });
  return { backend, verzoeken };
}
const alles = async it => { const uit = []; for await (const n of it) uit.push(n); return uit; };

test('alle bladzijden komen terug, zonder de prefix en zonder wat ernaast ligt', async t => {
  const { backend, verzoeken } = await nepS3(t, ['media/', 'media/a.jpg', 'media/b&c.png', 'media/d.webp',
    'media/e/f.jpg', 'media/g.mp4', 'mediabank/h.jpg', 'ander.txt']);
  assert.deepEqual(await alles(backend.lijst()), ['a.jpg', 'b&c.png', 'd.webp', 'e/f.jpg', 'g.mp4']);
  assert.equal(verzoeken.length, 3, 'zes objecten met twee per bladzijde');
  assert.ok(verzoeken.every(v => v.startsWith('/proefbucket/?')), 'de vraag gaat over de bucket: ' + verzoeken[0]);
});

test('een lege bucket is een lege lijst', async t => {
  const { backend } = await nepS3(t, []);
  assert.deepEqual(await alles(backend.lijst()), []);
});

test('een antwoord dat geen hele lijst is, is een fout en geen einde', async t => {
  const lijst = binnen => '<ListBucketResult>' + binnen + '</ListBucketResult>';
  const gevallen = [
    ['een storing', res => res.writeHead(503).end('dicht'), /S3 lijst 503/],
    ['een inlogpagina', res => res.writeHead(200).end('<html>inloggen</html>'), /geen lijst/],
    ['meer, maar niet waar', res => res.writeHead(200).end(lijst('<IsTruncated>true</IsTruncated>')), /niet waar hij verdergaat/],
    ['steeds dezelfde bladzijde', res => res.writeHead(200).end(lijst('<IsTruncated>true</IsTruncated>' +
      '<NextContinuationToken>x</NextContinuationToken>')), /niet waar hij verdergaat/],
    ['een vreemde map', res => res.writeHead(200).end(lijst('<Contents><Key>elders/a.jpg</Key></Contents>')), /buiten de prefix/]
  ];
  for (const [wat, antwoord, reden] of gevallen) {
    const { backend } = await nepS3(t, [], antwoord);
    await assert.rejects(alles(backend.lijst()), reden, wat);
  }
});
