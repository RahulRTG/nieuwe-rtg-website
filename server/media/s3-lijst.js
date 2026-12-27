/* Mediastore (deelmodule): opsommen wat er in de objectopslag ligt, met
   ListObjectsV2, bladzijde voor bladzijde.

   De app heeft dit niet nodig: die kent haar objecten bij naam. Wie alles moet
   langslopen wel, en dat is het hersleutelen (scripts/opslagsleutel.js). Daar mag
   een halve lijst nooit voor een hele doorgaan: op die lijst rust het besluit dat
   een oude sleutel weg mag. Een antwoord dat geen lijst is, of dat zegt dat er meer
   is zonder te zeggen waar, is hier dus een fout en geen einde.

   Ondertekenen en ophalen blijven in ./s3.js; `haal` krijgt de vraag en geeft de
   tekst van het antwoord terug. */
'use strict';

// De vraag zoals SigV4 hem wil: op naam gesorteerd en volledig gecodeerd.
const codeer = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const vraagVan = velden => Object.keys(velden).sort().map(k => codeer(k) + '=' + codeer(velden[k])).join('&');

const TEKENS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const ontXml = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, naam) =>
  naam ? TEKENS[naam.toLowerCase()] : String.fromCodePoint(parseInt(hex || dec, hex ? 16 : 10)));
const veld = (xml, naam) => { const m = new RegExp('<' + naam + '>([^<]*)</' + naam + '>').exec(xml); return m ? ontXml(m[1]) : ''; };

async function* lijst(prefix, haal) {
  let token = '';
  do {
    const xml = await haal(vraagVan({ 'list-type': '2', prefix, ...(token && { 'continuation-token': token }) }));
    if (!/<ListBucketResult[\s>]/.test(xml)) throw new Error('S3 gaf geen lijst terug.');
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const sleutel = veld(m[1], 'Key');
      if (!sleutel.startsWith(prefix)) throw new Error('S3 gaf een object buiten de prefix terug.');
      if (sleutel !== prefix) yield sleutel.slice(prefix.length); // de prefix zelf is een lege "map"
    }
    const vorige = token;
    token = veld(xml, 'IsTruncated') === 'true' ? veld(xml, 'NextContinuationToken') : '';
    if (veld(xml, 'IsTruncated') === 'true' && (!token || token === vorige))
      throw new Error('S3 zegt dat de lijst langer is en niet waar hij verdergaat.');
  } while (token);
}

module.exports = lijst;
