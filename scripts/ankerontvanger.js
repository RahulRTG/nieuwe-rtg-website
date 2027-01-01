#!/usr/bin/env node
/* ============================================================================
   DE ANKERONTVANGER -- een REFERENTIE voor de tweede machine (audit P1-3).

   ankerpost.js brengt blokken hierheen; ankertimer.js vergelijkt ze eerst.
   Productie hoort dit op een andere machine en onveranderlijke opslag te
   draaien. Dit script is de kleine, beproefbare ontvangende kant.

   WAT HIJ AFDWINGT, en wat een ontvanger minimaal moet doen:
     1. ALLEEN BIJSCHRIJVEN. Het bestand wordt in append-modus geopend; er is
        geen route die iets wist of overschrijft.
     2. GEEN TERUGGANG. Een lager nummer of dezelfde nr met een andere hash
        wordt geweigerd (409).
     3. EEN SLEUTEL. Met RTG_ANKERPOST_SLEUTEL moet de afzender die als bearer
        meesturen. Met RTG_ANKER_PUBLIEK (base64, 32 bytes Ed25519) moet het blok
        daarmee getekend zijn; zonder die instelling wordt de sleutel van het
        EERSTE blok vastgepind en daarna geen andere meer aangenomen.
     4. HET LAATSTE TERUG. GET /anker/laatste geeft het laatst aangenomen blok,
        of 404 als er nog niets ligt -- de ankertimer leest 404 als "eerste
        ronde" en niet als storing.
     5. EEN HERZEGELING IS GEEN TERUGGANG -- maar alleen met bewijs. Een AVG-
        wissing herzegelt het API-spoor (server/lib/ankerherzegel.js), zodat
        een volgnummer een andere hash krijgt. Dat wordt alleen aangenomen als
        het blok getekende herzegelingen meebrengt (zelfde sleutel als het
        blok) die precies DIE oude hash naar precies DIE nieuwe voeren. De
        herzegelingen worden mee bewaard, zodat het waarom hier blijft liggen.
     6. EEN NIEUW TIJDVAK BEWAART DE BREUK. Alleen een APARTE herstelsleutel
        mag exact de oude externe kop, een eerder extern gemeenschappelijk punt
        en het lokale beginpunt binden. De oude blokken en de verklaring blijven
        append-only staan; de gewone ankersleutel kan dit niet autoriseren.

   Draai: RTG_ANKER_MAP=/pad/naar/worm PORT=8443 node scripts/ankerontvanger.js
   (achter TLS; de ankerpost weigert http zonder RTG_ANKERPOST_ONVEILIG=1, en
   over https belt hij alleen met TLS 1.3 en een hybride groep. Wat ervoor staat
   moet dus X25519MLKEM768 kennen: OpenSSL 3.5 of nieuwer).
   Met RTG_ANKER_TLS_CERT en RTG_ANKER_TLS_SLEUTEL (paden) doet hij de TLS zelf,
   onder het beleid van het huis; SIGHUP leest een vernieuwd certificaat in. Zo
   draait hij op de kleine server van scripts/turn/vps.js --anker.
   ========================================================================== */
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { herstelGoed, tijdvak } = require('./lib/ankerherstel-ontvanger');

const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');
/* Gelijk aan TEKENDOEL in server/lib/ankerherzegel.js; dit script draait op een
   andere machine en neemt daarom geen code van het huis over. */
const HERZEGEL_DOEL = 'rtg-herzegeling-v1\n';

/* Een gewone vergelijking stopt bij het eerste verschil, en dan zegt de antwoordtijd
   tot waar een poging klopt. Van beide kanten eerst een SHA-256: altijd 32 bytes, dus
   ook de lengte van de sleutel blijft binnen. */
const hash = v => crypto.createHash('sha256').update(String(v)).digest();
const zelfde = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));

function kanoniek(v) {
  if (Array.isArray(v)) return '[' + v.map(kanoniek).join(',') + ']';
  if (v && typeof v === 'object')
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + kanoniek(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}

function maakOntvanger({ map, sleutel, publiek, herstelPubliek, tls } = {}) {
  if (!map) throw new Error('ankerontvanger: RTG_ANKER_MAP ontbreekt');
  fs.mkdirSync(map, { recursive: true });
  const bestand = path.join(map, 'ankers.jsonl');

  function alles() {
    let tekst = '';
    try { tekst = fs.readFileSync(bestand, 'utf8'); } catch (e) { return []; }
    return tekst.split('\n').filter(Boolean).map(r => JSON.parse(r));
  }
  const laatste = () => { const a = alles(); return a.length ? a[a.length - 1] : null; };

  function handtekeningGoed(blok, pin) {
    const h = blok && blok.handtekening;
    if (!h || h.alg !== 'ed25519') return 'het blok is niet getekend';
    const sleutelB64 = publiek || pin || h.publiek;
    if (pin && h.publiek !== pin) return 'het blok is getekend met een andere sleutel dan de vastgepinde';
    if (publiek && h.publiek !== publiek) return 'het blok is getekend met een andere sleutel dan RTG_ANKER_PUBLIEK';
    try {
      const pub = crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(sleutelB64, 'base64')]), format: 'der', type: 'spki' });
      const ok = crypto.verify(null, Buffer.from(kanoniek({ at: blok.at, punten: blok.punten, zegel: blok.zegel }), 'utf8'),
        pub, Buffer.from(h.waarde, 'base64'));
      return ok ? null : 'de handtekening klopt niet';
    } catch (e) { return 'de handtekening is onleesbaar'; }
  }

  /* Punt 5: voeren getekende herzegelingen de oude hash op dit volgnummer naar
     de nieuwe? Zelfde sleutel als het blok; een record met een andere sleutel
     of een andere journaalnaam telt niet. */
  function herzegeldGoed(naam, p, n, herzegelingen, sleutelB64) {
    const geldig = (herzegelingen || []).filter(r => r && r.journaal === naam && r.handtekening &&
      r.handtekening.alg === 'ed25519' && r.handtekening.publiek === sleutelB64 && (() => {
        try {
          const { handtekening, ...kaal } = r;
          const pub = crypto.createPublicKey({ key: Buffer.concat([SPKI_ED25519, Buffer.from(sleutelB64, 'base64')]), format: 'der', type: 'spki' });
          return crypto.verify(null, Buffer.from(HERZEGEL_DOEL + kanoniek(kaal), 'utf8'), pub, Buffer.from(handtekening.waarde, 'base64'));
        } catch (e) { return false; }
      })());
    let hash = p.hash; const gebruikt = new Set();
    for (;;) {
      const r = geldig.find(x => !gebruikt.has(x) && (x.regels || []).some(g => Number(g.nr) === Number(p.nr) && g.oud === hash));
      if (!r) break;
      gebruikt.add(r);
      hash = r.regels.find(g => Number(g.nr) === Number(p.nr) && g.oud === hash).nieuw;
    }
    return gebruikt.size > 0 && hash === n.hash;
  }

  function terugGang(oud, nieuw, herzegelingen, herstelverklaringen, sleutelB64, geschiedenis) {
    for (const [naam, p] of Object.entries((oud && oud.punten) || {})) {
      if (!p) continue;
      const n = nieuw.punten[naam];
      if (!n) return naam + ' ontbreekt in het nieuwe blok';
      if (tijdvak(n) !== tijdvak(p)) {
        if (tijdvak(n) !== tijdvak(p) + 1 || !herstelGoed({ naam, oud: p, nieuw: n,
          verklaringen: herstelverklaringen, geschiedenis, publiek: herstelPubliek }))
          return naam + ' wisselt van tijdvak ' + tijdvak(p) + ' naar ' + tijdvak(n) + ' zonder geldige aparte herstelverklaring';
        continue;
      }
      if ((p.herstelId || null) !== (n.herstelId || null)) return naam + ' draagt binnen hetzelfde tijdvak een ander herstel-id';
      if (Number(n.nr) < Number(p.nr)) return naam + ' gaat terug van ' + p.nr + ' naar ' + n.nr;
      if (Number(n.nr) === Number(p.nr) && n.hash !== p.hash && !herzegeldGoed(naam, p, n, herzegelingen, sleutelB64))
        return naam + ' heeft op ' + p.nr + ' een andere hash, en geen getekende herzegeling verklaart dat';
    }
    return null;
  }

  function neemAan(lijf) {
    const blok = lijf && lijf.blok;
    if (!blok || !blok.punten || typeof blok.punten !== 'object') return { status: 400, error: 'geen ankerblok' };
    const vorige = laatste();
    const pin = vorige && vorige.blok && vorige.blok.handtekening ? vorige.blok.handtekening.publiek : null;
    const fout = handtekeningGoed(blok, pin);
    if (fout) return { status: 400, error: fout };
    const herzegelingen = Array.isArray(lijf.herzegelingen) ? lijf.herzegelingen : [];
    const herstelverklaringen = Array.isArray(lijf.herstelverklaringen) ? lijf.herstelverklaringen : [];
    if (!vorige && Object.values(blok.punten).some(p => p && tijdvak(p) !== 1))
      return { status: 409, error: 'geweigerd: een lege ontvanger kan niet in een later tijdvak beginnen' };
    const terug = vorige ? terugGang(vorige.blok, blok, herzegelingen, herstelverklaringen,
      blok.handtekening.publiek, alles()) : null;
    if (terug) return { status: 409, error: 'geweigerd, geen teruggang: ' + terug };
    const regel = { ontvangen: new Date().toISOString(), blok };
    if (herzegelingen.length) regel.herzegelingen = herzegelingen;
    if (herstelverklaringen.length) regel.herstelverklaringen = herstelverklaringen;
    const fd = fs.openSync(bestand, 'a', 0o600);           // ALLEEN bijschrijven
    try { fs.writeSync(fd, JSON.stringify(regel) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    return { status: 200, ok: true, nr: alles().length };
  }

  const afhandelen = (req, res) => {
    const stuur = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (sleutel && !zelfde(req.headers.authorization || '', 'Bearer ' + sleutel)) return stuur(401, { error: 'sleutel ontbreekt of klopt niet' });
    const pad = new URL(req.url, 'http://x').pathname.replace(/\/+$/, '');
    if (req.method === 'GET' && pad.endsWith('/anker/laatste')) {
      const l = laatste();
      return l ? stuur(200, { blok: l.blok, ontvangen: l.ontvangen }) : stuur(404, { error: 'er ligt nog geen anker' });
    }
    if (req.method === 'POST' && pad.endsWith('/anker')) {
      let ruw = '';
      req.on('data', d => { ruw += d; if (ruw.length > 1e6) req.destroy(); });
      req.on('end', () => {
        let lijf; try { lijf = JSON.parse(ruw); } catch (e) { return stuur(400, { error: 'geen json' }); }
        const uit = neemAan(lijf);
        stuur(uit.status, uit);
      });
      return;
    }
    stuur(404, { error: 'onbekend' });
  };
  if (!tls) return { server: http.createServer(afhandelen), neemAan, laatste, bestand };
  /* Met eigen TLS staat hij op het open internet: dan nooit zonder sleutel, want
     wie als eerste een blok brengt, pint zijn handtekening vast (punt 3). */
  if (!/^\S{32,}$/.test(String(sleutel || ''))) throw new Error('ankerontvanger: met eigen TLS is RTG_ANKERPOST_SLEUTEL (32+ tekens) verplicht');
  // Alleen de app belt hier, en die belt zelf ook alleen hybride: dus 'eis'.
  const paar = () => ({ ...require('../server/lib/tls-beleid').inkomend({ ...process.env, RTG_TLS_BELEID: 'eis', RTG_TLS_MIN: '1.3' }), cert: fs.readFileSync(tls.cert), key: fs.readFileSync(tls.sleutel) });
  const server = https.createServer(paar(), afhandelen);
  return { server, neemAan, laatste, bestand, herlaad: () => server.setSecureContext(paar()) };
}

if (require.main === module) {
  const o = maakOntvanger({ map: process.env.RTG_ANKER_MAP, sleutel: process.env.RTG_ANKERPOST_SLEUTEL || null,
    publiek: process.env.RTG_ANKER_PUBLIEK || null,
    herstelPubliek: process.env.RTG_ANKER_HERSTEL_PUBLIEK || null,
    tls: process.env.RTG_ANKER_TLS_CERT || process.env.RTG_ANKER_TLS_SLEUTEL
      ? { cert: process.env.RTG_ANKER_TLS_CERT, sleutel: process.env.RTG_ANKER_TLS_SLEUTEL } : null });
  // Een onleesbaar nieuw certificaat laat het oude staan; de post gaat door.
  if (o.herlaad) process.on('SIGHUP', () => {
    try { o.herlaad(); console.log('[ankerontvanger] certificaat opnieuw gelezen'); }
    catch (e) { console.error('[ankerontvanger] certificaat niet gelezen: ' + e.message); }
  });
  const poort = Number(process.env.PORT || 8443);
  o.server.listen(poort, () => console.log('[ankerontvanger] luistert op ' + poort + ', bewaart in ' + o.bestand));
}

module.exports = { maakOntvanger };
