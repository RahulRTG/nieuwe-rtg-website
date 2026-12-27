/* Een objectopslag op de loopback, voor test/media-s3-lijst.test.js en
   test/opslagsleutel.test.js.

   Hij rekent de handtekening van elk verzoek zelf na uit wat er binnenkomt: pad,
   vraag, kopregels en de sha-256 van de inhoud. Klopt die niet, dan komt er 403
   terug, dus een verzoek dat hier werkt is precies het verzoek dat is ondertekend.
   Dat een echte S3 (MinIO, R2, AWS) hetzelfde antwoordt, bewijst hij niet.

   `objecten` is een Map van volledige objectnaam naar bytes. De lijst geeft er twee
   per bladzijde. `antwoord` vervangt het antwoord op een lijstverzoek. */
'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const { sigV4 } = require('../../server/media/s3');

const BUCKET = 'proefbucket', REGIO = 'eu-west-1', SLEUTEL = 'AKPROEF', GEHEIM = 'proefgeheim/van+de-toets';
const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function bladzijde(objecten, q) {
  const alle = [...objecten.keys()].filter(n => n.startsWith(q.get('prefix'))).sort();
  const van = q.get('continuation-token') ? Number(Buffer.from(q.get('continuation-token').split('=')[1], 'base64')) : 0;
  const deel = alle.slice(van, van + 2), meer = van + 2 < alle.length;
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><IsTruncated>' + meer + '</IsTruncated>' +
    deel.map(n => '<Contents><Key>' + xml(n) + '</Key><Size>3</Size></Contents>').join('') +
    // een token met tekens die in een vraag gecodeerd moeten worden
    (meer ? '<NextContinuationToken>' + xml('v/1+&=' + Buffer.from(String(van + 2)).toString('base64').replace(/=/g, '')) + '</NextContinuationToken>' : '') +
    '</ListBucketResult>';
}

module.exports = async function nepS3(t, objecten, antwoord) {
  const verzoeken = [];
  const srv = http.createServer((req, res) => {
    const stukken = [];
    req.on('data', d => stukken.push(d));
    req.on('end', () => {
      const lijf = Buffer.concat(stukken), [pad, vraag = ''] = req.url.split('?'), h = req.headers, datum = h['x-amz-date'];
      const som = crypto.createHash('sha256').update(lijf).digest('hex');
      verzoeken.push(req.method + ' ' + req.url);
      const verwacht = sigV4({ secret: GEHEIM, region: REGIO, service: 's3', amzDate: datum,
        canonicalRequest: [req.method, pad, vraag.split('&').sort().join('&'), 'host:' + h.host,
          'x-amz-content-sha256:' + som, 'x-amz-date:' + datum, '', 'host;x-amz-content-sha256;x-amz-date', som].join('\n') });
      if (!String(h.authorization).endsWith('Signature=' + verwacht)) return res.writeHead(403).end('SignatureDoesNotMatch');
      if (vraag) {
        const q = new URLSearchParams(vraag);
        return antwoord ? antwoord(res, q) : res.writeHead(200, { 'Content-Type': 'application/xml' }).end(bladzijde(objecten, q));
      }
      const naam = decodeURIComponent(pad.slice(BUCKET.length + 2));
      if (req.method === 'PUT') { objecten.set(naam, lijf); return res.writeHead(200).end(); }
      if (req.method === 'DELETE') { objecten.delete(naam); return res.writeHead(204).end(); }
      if (!objecten.has(naam)) return res.writeHead(404).end();
      return res.writeHead(200).end(req.method === 'HEAD' ? undefined : objecten.get(naam));
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { srv.closeAllConnections(); srv.close(r); }));
  const endpoint = 'http://127.0.0.1:' + srv.address().port;
  return { verzoeken, objecten,
    cfg: { bucket: BUCKET, region: REGIO, key: SLEUTEL, secret: GEHEIM, endpoint, prefix: 'media/', timeoutMs: 2000 },
    env: { RTG_MEDIA_BACKEND: 's3', RTG_MEDIA_S3_BUCKET: BUCKET, RTG_MEDIA_S3_REGION: REGIO, RTG_MEDIA_S3_KEY: SLEUTEL,
      RTG_MEDIA_S3_SECRET: GEHEIM, RTG_MEDIA_S3_ENDPOINT: endpoint } };
};
