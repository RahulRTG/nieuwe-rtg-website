/* DE GEDEELDE VERBINDING MET DE RUST-MOTOR OP HET GELDPAD.

   Hier stonden twee bestanden die op vijf woorden na hetzelfde deden:
   server/kern/pay/motorklant.js en server/kern/bank/motorklant.js. Allebei
   lazen ze dezelfde vlaggen, bouwden ze dezelfde koppen, deden ze dezelfde
   POST met dezelfde time-out, en vertaalden ze dezelfde fouten. Wat verschilde
   waren twee paden en drie zinnen tekst.

   Dat is precies de vorm waar LAT.md regel 4 over gaat: zodra dezelfde waarheid
   op twee plekken staat lopen ze uiteen, en meestal zonder dat iets klaagt. Op
   het GELDPAD is dat geen theoretisch bezwaar. Een time-out die je op een plek
   verhoogt en op de andere vergeet, een poortwacht-token dat de ene client wel
   en de andere niet meestuurt, een fout die de een als 502 en de ander als 503
   teruggeeft: dat zijn drie manieren om een boeking anders te laten aflopen
   afhankelijk van welk van twee bijna-identieke bestanden hem toevallig deed.

   Dit bestand gaat over WAT er naar de motor gaat: welke twee paden, welk
   lichaam, en hoe een antwoord gelezen moet worden. Of er nog iets HEEN mag --
   de zekering, de gelijktijdigheidsgrens en het dak op de antwoordgrootte --
   staat in ./motorzekering.js. Twee vragen die los van elkaar fout kunnen gaan.

   NOOIT THROWEN OP HET GELDPAD. Elke uitkomst komt terug als {error, status},
   ook een open zekering. De aanroeper spiegelt alleen na een bevestiging, dus
   elke fout betekent: er is niets gebeurd. */
'use strict';

const maakZekering = require('./motorzekering');

const { SLEUTEL } = require('../db/economische-identiteit');
const { isProxy } = require('node:util').types;
const PAAR = 'rtg-pay-boekingpaar-v1';
const tekst = v => typeof v === 'string' && v.length > 0;
const genesis = v => typeof v === 'string' && /^g-[a-f0-9]{32}$/.test(v);
const revisie = v => typeof v === 'string' && /^(0|[1-9][0-9]{0,19})$/.test(v) && BigInt(v) <= 18446744073709551615n;

// Alleen eigen gegevensvelden: geen getters, prototypes, coercie of laat gelezen
// callerobjecten. De nieuwe lezer heeft een exact contract; de enkele API blijft.
function velden(o, vereist, extra = []) {
  if (!o || typeof o !== 'object' || isProxy(o) || Array.isArray(o) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(o))) throw Error('vorm');
  const d = Object.getOwnPropertyDescriptors(o), uit = {};
  if (Reflect.ownKeys(d).some(k => typeof k !== 'string' || ![...vereist, ...extra].includes(k)) ||
      vereist.some(k => !Object.hasOwn(d, k))) throw Error('velden');
  for (const k of Object.keys(d)) {
    if (!d[k].enumerable || !Object.hasOwn(d[k], 'value')) throw Error('gegevens');
    uit[k] = d[k].value;
  }
  return uit;
}
function twee(a) {
  if (!Array.isArray(a) || isProxy(a) || a.length !== 2 ||
      Reflect.ownKeys(a).join(',') !== '0,1,length') throw Error('paar');
  return [0, 1].map(i => {
    const d = Object.getOwnPropertyDescriptor(a, i);
    if (!d || !Object.hasOwn(d, 'value')) throw Error('paar');
    return d.value;
  });
}
function beweging(o, antwoord = false) {
  const b = velden(o, [antwoord ? 'id' : 'economischeSleutel', 'van', 'naar', 'centen', 'soort', 'ref'],
    antwoord ? [] : ['boekingId']);
  if (![b.van, b.naar, b.soort].every(tekst) || b.van === b.naar ||
      !(b.ref === null || tekst(b.ref)) || !Number.isSafeInteger(b.centen) || b.centen < 1 || b.centen > 500000 ||
      (antwoord ? !tekst(b.id) : typeof b.economischeSleutel !== 'string' || !SLEUTEL.test(b.economischeSleutel)) ||
      (Object.hasOwn(b, 'boekingId') && !tekst(b.boekingId))) throw Error('beweging');
  return b;
}
function paarInvoer(invoer) {
  const p = velden(invoer, ['genesisId', 'boekingen'], ['minRevisie']);
  if (!genesis(p.genesisId) || (Object.hasOwn(p, 'minRevisie') && !revisie(p.minRevisie))) throw Error('bron');
  p.boekingen = twee(p.boekingen).map(b => beweging(b));
  if (p.boekingen[0].economischeSleutel === p.boekingen[1].economischeSleutel) throw Error('sleutels');
  if (Buffer.byteLength(JSON.stringify({ paar: p })) > 262144) throw Error('omvang');
  return p;
}
function paarAntwoord(body, p) {
  const b = velden(body, ['ok', 'schema', 'bron', 'boekingen']);
  const bron = velden(b.bron, ['genesisId', 'revisie']);
  if (b.ok !== true || b.schema !== PAAR || !genesis(bron.genesisId) || bron.genesisId !== p.genesisId ||
      !revisie(bron.revisie) || (p.minRevisie !== undefined && BigInt(bron.revisie) < BigInt(p.minRevisie))) throw Error('bron');
  const rijen = twee(b.boekingen).map(r => {
    const v = velden(r, ['economischeSleutel', 'boeking']);
    return { economischeSleutel: v.economischeSleutel, boeking: beweging(v.boeking, true) };
  });
  if (rijen[0].economischeSleutel === rijen[1].economischeSleutel || rijen[0].boeking.id === rijen[1].boeking.id) throw Error('dubbel');
  const boekingen = p.boekingen.map(v => {
    const r = rijen.find(x => x.economischeSleutel === v.economischeSleutel);
    if (!r || ['van', 'naar', 'centen', 'soort', 'ref'].some(k => r.boeking[k] !== v[k]) ||
        (v.boekingId !== undefined && v.boekingId !== r.boeking.id)) throw Error('afwijking');
    return r;
  });
  return { ok: true, schema: PAAR, bron, boekingen };
}

module.exports = function maakMotorverbinding({ boekPad, saldiPad, bekendPad, watBoeking, watSaldi }, opties = {}) {
  const globaleNoodstop = process.env.RTG_RUST_ALLES_UIT === '1';
  const modus = globaleNoodstop ? 'uit' : String(process.env.RTG_MOTOR_GELD || 'schaduw').toLowerCase();
  const aan = modus === 'motor';
  const URL = (process.env.RTG_MOTOR_GELD_URL || process.env.RTG_MOTOR_SHADOW || '').replace(/\/$/, '');
  const TIMEOUT_MS = Number(process.env.RTG_MOTOR_GELD_TIMEOUT || 5000);
  /* Het gedeelde geheim van de motor-poortwacht. Staat het daar gezet, dan
     weigert de motor elk verzoek zonder geldig token -- dus moet de client hem
     meesturen. Leeg laten is prima zolang de motor op loopback staat. */
  const TOKEN = process.env.RTG_MOTOR_TOKEN || '';
  const koppen = () => {
    const h = { 'content-type': 'application/json' };
    if (TOKEN) h['x-rtg-motor-token'] = TOKEN;
    return h;
  };

  if (aan && !URL) {
    // Fail-closed: motor-modus zonder motor-URL is een misconfiguratie. Beter nu
    // luid dan stil geld verliezen.
    throw new Error('RTG_MOTOR_GELD=motor maar geen RTG_MOTOR_GELD_URL / RTG_MOTOR_SHADOW gezet.');
  }

  const zekering = maakZekering({ url: URL, koppen, timeoutMs: TIMEOUT_MS }, opties);

  return {
    aan, modus, globaleNoodstop, url: URL,

    /* Boeken op de motor (autoriteit). NOOIT throwen op het geld-pad: de caller
       vertaalt dit naar een nette fout en past NIETS toe op de spiegel bij een
       fout. */
    async boek({ van, naar, centen, soort, oms, ref, economischeSleutel }) {
      if (!aan) return { error: 'Rust-motor staat uit; JavaScript blijft autoritatief.', status: 503 };
      const r = await zekering.verstuur(boekPad, { van, naar, centen: Math.round(Number(centen)), soort, oms, ref,
        idem: economischeSleutel || undefined });
      if (r.fout) return r.fout;
      const { http, body } = r;
      if (http >= 300 || !body || body.ok !== true || !body.boeking) {
        return { error: (body && body.error) || ('Motor weigerde ' + watBoeking + '.'), status: http || 502 };
      }
      return { ok: true, boeking: body.boeking, herhaald: !!body.herhaald,
        saldoVan: body.saldoVan, saldoNaar: body.saldoNaar };
    },

    /* Kent de motor deze boeking al (alleen lezen, nooit boeken)? `ok` alleen
       bij een bekende sleutel met dezelfde beweging; onbekend of een storing
       is GEEN herhaling, en dan blijft de weigering van de aanroeper staan. */
    async bekend({ van, naar, centen, soort, ref, economischeSleutel }) {
      if (!aan || !bekendPad || !economischeSleutel) return { onbekend: true };
      const r = await zekering.verstuur(bekendPad, { van, naar, centen: Math.round(Number(centen)), soort, ref,
        idem: economischeSleutel });
      if (r.fout) return r.fout;
      const { http, body } = r;
      if (http !== 200 || !body || !body.boeking) return { onbekend: true, status: http };
      return { ok: true, boeking: body.boeking, herhaald: true, saldoVan: body.saldoVan, saldoNaar: body.saldoNaar };
    },

    /* Alleen huidige aanwezigheid in één gereed bevonden bron. Geen bewijs van
       restorecontinuïteit of toestemming om een ontbrekende geldstap te boeken. */
    async bekendPaar(invoer) {
      let paar;
      try { paar = paarInvoer(invoer); }
      catch (_) { return { onbekend: true, status: 400, error: 'Ongeldige paarleesbinding.' }; }
      if (!aan || !bekendPad) return { onbekend: true, status: 503 };
      const r = await zekering.verstuur(bekendPad, { paar });
      if (r.fout) return { ...r.fout, onbekend: true };
      if (r.http !== 200) return { onbekend: true, status: r.http };
      try { return paarAntwoord(r.body, paar); }
      catch (_) { return { onbekend: true, status: 502, error: 'Motorpaar niet bevestigd.' }; }
    },

    /* De volledige saldi-stand van de motor (autoriteit), voor de herstart-
       reconcile van de JS-spiegel. Vereist RTG_MOTOR_SALDI=1 (of _DEBUG=1) op
       de motor. */
    async saldi() {
      if (!aan) return { error: 'Rust-motor staat uit; geen ' + watSaldi + ' opgevraagd.', status: 503 };
      const r = await zekering.verstuur(saldiPad, {});
      if (r.fout) return r.fout;
      const { http, body } = r;
      if (http >= 300) return { error: 'Motor gaf ' + http + ' op ' + saldiPad + ' (staat RTG_MOTOR_SALDI=1 aan?).', status: http };
      if (!body || typeof body !== 'object') return { error: 'Motor gaf geen saldi terug.', status: 502 };
      return { ok: true, saldi: body };
    },

    /* Voor het techniekbord: de stand van de zekering plus wie hij bewaakt. */
    stand: () => Object.assign({ aan, modus, globaleNoodstop }, zekering.stand()),
  };
};
