/* RTG Link: DE BAK VAN DE CAPABILITY-DRAGER (credential link.capability_aanvaarden,
   besluit B15 van de eigenaar, 29 september 2026).

   Tot die dag: 72 bits, kaal als sleutel in een Map in het procesgeheugen.
   Nu, volgens het releasebeleid in CODECREDENTIALS.json:
   - 128 bits (../bearercode.js), zonder prefix: de dyncode-envelop haalt
     punten weg, en zo past het geheim ongeschonden in het ondertekende token;
   - in de opslag alleen `toegang.code_hash`; zoeken loopt ALLE rijen af met
     timingSafeEqual (bearer.vind);
   - issuer (`rtg.link.<rol van de uitgever>`), doel `link.capability`, scope de
     handeling, onderwerp de uitgever die hem maakte; minuten geldig (de ttl
     van de handeling, nooit boven de vijf minuten van de ondertekenaar);
   - elke overgang in EEN collectietransactie (PostgreSQL: advisory lock plus
     FOR UPDATE): claimen, afronden, teruggeven, intrekken.

   DE OPDRACHT IS VERSLEUTELD MET DE CODE ZELF (./cap-inhoud.js). Leesbaar
   blijft alleen de beschrijving (wat, bedrag, waarom) voor "mijn koppelingen";
   geen geheim.

   BEGINT DE SERVER HET VERZOEK OPNIEUW (../../db/herkans.js), dan is de code al
   op, en door hem: hij kent zijn claim aan het id, ook na het afronden, en gaat
   ermee verder. Elke stap draagt daarvoor een sleutel (../../db/vroegestap.js).

   DE BEZEM: tien minuten na het verval gaat een rij weg bij de volgende
   uitgifte (een lopende claim pas na een dag: die hoort afgemaakt te worden).

   OUDE DRAGERS (72 bits, in het geheugen van een proces dat niet meer draait)
   openen niets: hun verwijzing heeft de vorm niet en staat in geen hash. */
'use strict';

const { eenTel } = require('../../db/terugdraaien');

const COL = 'linkCapToegang';
const DOEL = 'link.capability';
const VORM = /^[0-9A-F]{32}$/;
const LEASE_MS = 60000;
const BEWAAR_MS = 10 * 60000;
const CLAIM_BEWAAR_MS = 86400000;

module.exports = ({ db, crypto, bewerkCollectie, nu }) => {
  const klok = typeof nu === 'function' ? nu : () => Date.now();
  const iso = (ms) => new Date(ms == null ? klok() : ms).toISOString();
  let _b = null;
  const bearer = () => _b || (_b = require('../bearercode')({ crypto, namespace: DOEL, nu: () => iso() }));
  const kaal = (c) => String(c == null ? '' : c).trim().toUpperCase();
  const vormKlopt = (c) => VORM.test(kaal(c));
  const kopie = (v) => JSON.parse(JSON.stringify(v));

  /* Fail-closed: zonder collectietransactie geen drager (pas bij gebruik). */
  function transactie(werk, stap) {
    if (typeof bewerkCollectie !== 'function') throw new Error(COL + ' vraagt een collectietransactie.');
    return bewerkCollectie(COL, (bron) => {
      if (!bron || typeof bron !== 'object' || Array.isArray(bron)) throw new Error(COL + ' hoort een kaart te zijn');
      return werk(bron);
    }, stap ? { stap: 'linkcap-' + stap } : undefined);
  }
  let _e = null;
  const kijk = () => (_e || (_e = require('../eigencollectie')({ db, domein: 'kern/link/cap-bak',
    bezit: { linkCapToegang: 'kaart' } }))).kijk(COL);

  const { sluit, open } = require('./cap-inhoud')({ crypto, kaal });

  const zoek = (bron, code) => vormKlopt(code)
    ? bearer().vind(Object.values(bron), kaal(code), r => r && r.toegang && r.toegang.code_hash) : null;
  const reden = (r) => bearer().reden(r && r.toegang, { doel: DOEL, scope: [r && r.handeling] });
  const leeft = (r) => !!r && r.stand === 'open' && !reden(r);

  function ruim(bron) {
    const t = klok();
    for (const [id, r] of Object.entries(bron)) {
      const tot = Date.parse(r && r.toegang && r.toegang.expires_at);
      const marge = r && r.stand === 'claimend' ? CLAIM_BEWAAR_MS : BEWAAR_MS;
      if (!r || !Number.isFinite(tot) || tot + marge < t) delete bron[id];
    }
  }

  /* Uitgeven. De kale code gaat EEN keer terug, naar de dyncode-envelop van de
     uitgever; hier blijft de hash en de versleutelde opdracht. */
  function uitgeven({ handeling, ttlMs, eenmalig, uitgever, opdracht, beschrijving }) {
    return transactie(bron => {
      ruim(bron);
      const id = crypto.randomBytes(9).toString('base64url');
      const g = bearer().maak({ issuer: 'rtg.link.' + uitgever.soort, doel: DOEL, scope: [handeling],
        onderwerp: { uitgeverId: uitgever.id, soort: uitgever.soort }, geldigMs: ttlMs,
        maxGebruik: eenmalig ? 1 : 10000 });
      bron[id] = { id, handeling, toegang: g.toegang, uitgeverId: uitgever.id, uitgeverKey: uitgever.key || null,
        uitgeverSoort: uitgever.soort, beschrijving: kopie(beschrijving || {}), inhoud: sluit(g.code, id, opdracht),
        stand: 'open', claim: null, bijgewerkt_at: iso() };
      return { code: g.code, id, vervalt: Date.parse(g.toegang.expires_at) };
    });
  }

  /* Opzoeken zonder te consumeren: een smalle rij (geen hash, geen inhoud) en de
     ontsleutelde opdracht. Een lopende claim telt als "weg" voor wie kijkt. */
  const smal = (r, opdracht) => ({ id: r.id, handeling: r.handeling, uitgeverId: r.uitgeverId,
    uitgeverKey: r.uitgeverKey, beschrijving: kopie(r.beschrijving || {}),
    vervalt: Date.parse(r.toegang.expires_at), opdracht });
  function haal(code) {
    return transactie(bron => {
      const r = zoek(bron, code);
      const opdracht = leeft(r) ? open(code, r) : null;
      return opdracht ? smal(r, opdracht) : null;
    });
  }

  /* DE CLAIM: eenmalig en atomair. Dezelfde aanvaarder mag hem hervatten na de
     lease (een crash onderweg), met de invoer die bij de claim BEVROREN werd;
     iemand anders krijgt `weg`. `anders` (./cap-in.js) keurt of het nog om
     hetzelfde gaat. */
  function claim(code, { door, invoer, alleenHervat, anders }) {
    const mijn = eenTel(transactie, kaal(code), () => ({ id: crypto.randomBytes(8).toString('hex') }));
    return transactie(bron => {
      const r = zoek(bron, code);
      const opdracht = r ? open(code, r) : null;
      if (!r || !opdracht) return { fout: 'weg' };
      if (r.claim && r.claim.id === mijn.id) return Object.assign(smal(r, opdracht), { claimId: mijn.id, invoer: kopie(mijn.invoer), hervat: true });
      if (r.stand === 'claimend' && r.claim) {
        if (r.claim.door !== door) return { fout: 'weg' };
        const nee = anders && anders(r.handeling, r.claim.invoer, opdracht);
        if (nee) return { fout: 'anders', nee };
        if (Date.parse(r.claim.lease_tot) > klok()) return { fout: 'bezig' };
        r.claim.lease_tot = iso(klok() + LEASE_MS); r.bijgewerkt_at = iso();
        return Object.assign(smal(r, opdracht), { claimId: r.claim.id, invoer: kopie(r.claim.invoer), hervat: true });
      }
      if (alleenHervat || !leeft(r)) return { fout: 'weg' };
      if (r.uitgeverId === door) return { fout: 'eigen' };
      bearer().gebruik(r.toegang);
      r.stand = 'claimend';
      mijn.invoer = invoer == null ? null : kopie(invoer);
      r.claim = { id: mijn.id, door, invoer: mijn.invoer, at: iso(), lease_tot: iso(klok() + LEASE_MS) };
      r.bijgewerkt_at = iso();
      return Object.assign(smal(r, opdracht), { claimId: r.claim.id, invoer: kopie(r.claim.invoer), hervat: false });
    }, 'claim:' + mijn.id);
  }
  const opClaim = (c, stap, werk) => transactie(bron => {
    const r = bron[c.id];
    if (!r || r.stand !== 'claimend' || !r.claim || r.claim.id !== c.claimId) return false;
    werk(r); r.bijgewerkt_at = iso();
    return true;
  }, stap + ':' + c.claimId);
  /* Gelukt: eenmalig is op (gebruik blijft 1), en van de claim blijft alleen het id; herbruikbaar gaat weer open. */
  const afronden = (c, eenmalig) => opClaim(c, 'klaar', r => { r.stand = eenmalig ? 'gebruikt' : 'open'; r.claim = eenmalig ? { id: r.claim.id } : null; });
  /* Geweigerd door het domein (4xx): de code gaat terug, zoals een kassa met te
     weinig saldo nooit een code verbrandde. */
  const teruggeven = (c) => opClaim(c, 'terug', r => { r.stand = 'open'; r.claim = null; r.toegang.gebruik = Math.max(0, r.toegang.gebruik - 1); });

  /* Intrekken zolang ongebruikt: alleen een OPEN code, alleen door de uitgever. */
  function intrekken({ code, id, door }) {
    return transactie(bron => {
      const r = id ? bron[String(id)] : zoek(bron, code);
      if (!leeft(r)) return { fout: 'weg' };
      if (!door || r.uitgeverId !== door) return { fout: 'niet-van-u' };
      bearer().intrekken(r.toegang, door, 'ingetrokken door de uitgever');
      r.stand = 'ingetrokken'; r.bijgewerkt_at = iso();
      return { ok: true };
    });
  }

  /* Wat er van deze uitgever nog openstaat (voor "mijn koppelingen"): uit de
     lokale werkkopie, zonder inhoud en zonder hash. */
  const openVan = (wie) => Object.values(kijk()).filter(r => r && r.uitgeverId === wie && leeft(r))
    .map(r => ({ id: r.id, handeling: r.handeling, uitgeverKey: r.uitgeverKey, beschrijving: r.beschrijving,
      vervalt: Date.parse(r.toegang.expires_at) }));
  const aantalOpen = () => Object.values(kijk()).filter(leeft).length;

  return { COL, DOEL, LEASE_MS, vormKlopt, uitgeven, haal, claim, afronden, teruggeven, intrekken, openVan, aantalOpen };
};

module.exports.COL = COL;
module.exports.DOEL = DOEL;
module.exports.LEASE_MS = LEASE_MS;
