/* ============================================================================
   EIGEN BEZORGING: de post gaat rechtstreeks naar de mailserver van de
   ontvanger, zonder provider ertussen.

   server/smtp.js is de andere helft: die levert AF bij een smarthost die je
   hebt ingehuurd. Dit bestand doet wat die smarthost normaal voor je doet --
   het MX-record van het ontvangende domein opzoeken, verbinden, STARTTLS, en
   het bericht afgeven. Samen met server/dkim.js is dat een eigen postkantoor.

   VIER DINGEN DIE CODE NIET KAN OPLOSSEN, en die hier hardop staan omdat een
   verzendlaag die dat verzwijgt, mail wegstuurt die nergens aankomt:

   1. POORT 25 UIT IS BIJNA OVERAL DICHT. AWS, Google, Azure en Hetzner
      blokkeren uitgaand verkeer op 25 standaard. Zonder open poort werkt
      directe bezorging niet, hoe goed de code ook is. `beschikbaar()`
      hieronder PROBEERT het en zegt eerlijk wat eruit komt.
   2. PTR (omgekeerde DNS) van het verzendende IP moet kloppen met de naam
      waarmee we ons voorstellen. Dat regelt de hostingpartij, niet wij.
   3. SPF EN DMARC zijn DNS-records. server/dkim.js schrijft ze voor u uit;
      publiceren is mensenwerk.
   4. REPUTATIE. Een vers IP mag weinig. Grote ontvangers laten de eerste dagen
      maar een handvol berichten door; dat is geen storing maar beleid.

   WAT DIT WEL GOED DOET: het onderscheid tussen TIJDELIJK (4xx, verbinding
   mislukt -- opnieuw proberen) en PERMANENT (5xx -- niet opnieuw proberen, de
   ontvanger bestaat niet). Een verzendlaag die dat niet scheidt, blijft dagen
   bonzen op een adres dat niet bestaat, en dat is precies hoe je een IP
   verbrandt.
   ========================================================================== */
'use strict';
const net = require('net');
const dns = require('dns').promises;
const ssrf = require('./kern/ssrf');
const { bijServer } = require('./smtp-direct-gesprek');


// de mailservers van een domein, op voorkeur gesorteerd
async function mxVan(domein) {
  try {
    const rijen = await dns.resolveMx(domein);
    if (rijen && rijen.length) return rijen.slice().sort((a, b) => a.priority - b.priority);
  } catch (e) { /* geen MX: dan is de A-record van het domein de mailserver (RFC 5321) */ }
  return [{ exchange: domein, priority: 0, viaA: true }];
}

/* Bezorgen bij een adres: alle MX-servers op voorkeur af, tot er een lukt.
   `mx` en `poort` zijn er voor de toets en voor een vaste route; laat ze weg en
   het DNS bepaalt de weg. */
async function bezorg({ van, naar, bericht, naam, mx, poort }) {
  const adres = String(naar || '');
  const domein = adres.split('@')[1];
  if (!domein) return { ok: false, soort: 'permanent', waarom: 'dat is geen e-mailadres' };
  /* WIE KOOS DIT DOEL? Dat is de hele vraag, en het antwoord verschilt per tak.

     Komt de MX uit DNS, dan koos de ONTVANGER hem: wie een domein beheert, zet
     zijn MX waar hij wil, en dus ook op 10.0.0.5 of 127.0.0.1. Dan spreken wij
     SMTP tegen iets binnen ons eigen netwerk -- een buitenstaander kiest het doel
     en wij openen de deur. Dat is precies waar ./kern/ssrf.js voor is, en deze
     weg liep er nooit langs terwijl de smarthost-kant (server/smtp.js) dat wel
     deed.

     Wordt `mx` MEEGEGEVEN, dan koos onze eigen code hem -- een vaste route, of
     een toets die tegen een lokale mailserver draait. Daar is 127.0.0.1 geen
     aanval maar de bedoeling, en hem daar weigeren zou een uitrol met een interne
     mailserver onmogelijk maken. De eerste versie van deze poort deed dat wel,
     en zes toetsen zakten erop: de meting wees de te brede regel meteen aan. */
  const uitDns = !(mx && mx.length);
  const servers = uitDns ? await mxVan(domein) : mx;
  const pogingen = [];
  for (const s of servers) {
    const doel = String((s && s.exchange) || '');
    if (uitDns && ssrf.onveiligIpLiteral(doel)) {
      pogingen.push({ soort: 'permanent', host: doel,
        waarom: 'deze MX wijst naar een privé- of gereserveerd adres; daar bezorgen wij niet' });
      continue;
    }
    const uit = await bijServer(s.exchange, poort, { van, naar: adres, bericht, naam });
    pogingen.push(uit);
    if (uit.soort === 'bezorgd') return { ok: true, soort: 'bezorgd', via: uit.host, code: uit.code, pogingen };
    if (uit.soort === 'permanent') return { ok: false, soort: 'permanent', waarom: uit.waarom, code: uit.code, pogingen };
  }
  return { ok: false, soort: 'tijdelijk', pogingen,
    waarom: 'geen van de ' + servers.length + ' mailserver(s) van ' + domein + ' nam het bericht aan; later opnieuw proberen' };
}

/* Kan deze machine uberhaupt zelf bezorgen? Dit PROBEERT het in plaats van het
   te beweren: een TCP-verbinding naar een echte mailserver op poort 25. Bij de
   meeste hosters is die dicht, en dan hoort dat te blijken voordat iemand de
   knop omzet -- niet uit een stapel niet-bezorgde mail een week later. */
async function beschikbaar(proefHost) {
  const host = proefHost || 'aspmx.l.google.com';
  return new Promise((res) => {
    const s = net.createConnection({ host, port: 25, timeout: 8000 });
    const klaar = (ok, waarom) => { try { s.destroy(); } catch (e) {} res({ poort25: ok, host, waarom }); };
    s.once('connect', () => klaar(true, null));
    s.once('timeout', () => klaar(false, 'de verbinding liep in een time-out; poort 25 uit is bij deze hoster waarschijnlijk dicht'));
    s.once('error', (e) => klaar(false, e.message + ' -- poort 25 uit is bij deze hoster waarschijnlijk dicht'));
  });
}

module.exports = { bezorg, bijServer, mxVan, beschikbaar };
