/* Alleen experience-state: resume, acknowledgement, korte previews en het
   append-only action evidence-log. Nooit domeinobjecten of projections. */
'use strict';
const klok = require('../../lib/klok');

const { hash, kopie } = require('./canon');
const { veiligGelijk } = require('../util');

module.exports = function maakOpslag({ db, save, crypto, nu }) {
  const tijd = () => (nu ? nu() : klok.datum().toISOString());
  const eigen = require('../eigencollectie')({ db, domein: 'kern/experience',
    bezit: { experiencePlatform: 'kaart' } });
  const werkkopie = new (require('node:async_hooks').AsyncLocalStorage)();
  function huidigeWortel() {
    const ctx = werkkopie.getStore();
    if (ctx && !ctx.open) throw new Error('De Experience-werkkopie is gesloten.');
    return ctx && ctx.wortel;
  }
  function metWortel(wortel, werk) {
    if (werkkopie.getStore()) throw new Error('Geen geneste Experience-werkkopie.');
    const ctx = { wortel, open: true };
    return werkkopie.run(ctx, () => {
      try {
        const uit = werk();
        if (uit && typeof uit.then === 'function') {
          Promise.resolve(uit).catch(() => {});
          throw new Error('Experience-werkkopie vereist synchrone uitvoering.');
        }
        return uit;
      } finally { ctx.open = false; }
    });
  }
  function experienceWortel(schrijven = false) {
    const r = huidigeWortel() || (schrijven ? eigen.bak('experiencePlatform', bak => Object.assign(bak, {
      version: 2, resume: {}, attention: {}, previews: {}, idempotency: {},
      evidence: [], lastEvidenceHashByActor: {}, evidenceCheckpointByActor: {}
    })) : { ...eigen.kijk('experiencePlatform') });
    for (const n of ['resume', 'attention', 'previews', 'idempotency'])
      if (!r[n] || typeof r[n] !== 'object') r[n] = {};
    if (!Array.isArray(r.evidence)) r.evidence = [];
    /* v1 had one platform-wide chain. That made a member's proof depend on
       hidden records belonging to other actors. New evidence starts an
       independently verifiable v2 chain per opaque actor. The v1 records stay
       immutable and remain hash-verifiable as legacy evidence. */
    if (!r.lastEvidenceHashByActor || typeof r.lastEvidenceHashByActor !== 'object')
      r.lastEvidenceHashByActor = {};
    const nieuweCheckpoints = !r.evidenceCheckpointByActor ||
      typeof r.evidenceCheckpointByActor !== 'object';
    if (nieuweCheckpoints) r.evidenceCheckpointByActor = {};
    /* A v2 log may already have been trimmed before checkpoints existed. Trust
       only that one migration boundary. De huidige laag kapt nooit stil af, dus
       ieder later gat blijft een harde CHAIN_MISMATCH. */
    if (nieuweCheckpoints) for (const e of r.evidence) {
      if (e && e.version === 2 && e.previousHash && !(e.actor in r.evidenceCheckpointByActor))
        r.evidenceCheckpointByActor[e.actor] = e.previousHash;
    }
    r.version = Math.max(2, Number(r.version) || 1);
    return r;
  }
  const actor = key => 'actor_' + hash(crypto, String(key || '')).slice(0, 20);
  const bewaar = () => { if (!huidigeWortel()) save(); };
  const bereidAfronding = require('./afronding')({ crypto, tijd });

  function resumeLees(key) { return kopie(experienceWortel().resume[actor(key)] || null); }
  function resumeZet(key, waarde) {
    const v = { ...kopie(waarde), updatedAt: tijd() };
    experienceWortel(true).resume[actor(key)] = v; bewaar(); return kopie(v);
  }
  function attentionLees(key, id) {
    const a = experienceWortel().attention[actor(key)] || {};
    return kopie(a[id] || null);
  }
  function previewZet(key, waarde) {
    const r = experienceWortel(true); r.previews[waarde.id] = { ...kopie(waarde), actor: actor(key) };
    ruimPreviews(r); bewaar(); return kopie(r.previews[waarde.id]);
  }
  function previewLees(key, id) {
    const p = experienceWortel().previews[id];
    return p && p.actor === actor(key) ? kopie(p) : null;
  }
  function ruimPreviews(r) {
    const nuMs = Date.parse(tijd());
    const grens = (Number.isFinite(nuMs) ? nuMs : klok.nu()) - 86400000;
    Object.keys(r.previews).forEach(k => {
      const p = r.previews[k], t = Date.parse(p.expiresAt || p.createdAt || 0);
      if (!Number.isFinite(t) || t < grens) delete r.previews[k];
    });
  }
  function idemLees(key, idemKey) {
    return kopie(experienceWortel().idempotency[actor(key) + ':' + String(idemKey || '')] || null);
  }
  // RAM kan de afronding bevatten terwijl de duurzame buitencommit faalde.
  // Een replay is daarom pas bevestigd na dezelfde opslaggrens. Geen nieuwe
  // domeinuitvoering of tweede bewijsregel; save neemt de bestaande stand mee.
  function idemBevestig(key, idemKey, fingerprint) {
    const r = idemLees(key, idemKey);
    if (!r || r.fingerprint !== fingerprint) return null;
    bewaar();
    return { ...r.result, replay: true };
  }
  /* Preview, evidence en idem-resultaat zijn één Experience-mutatie. Alle
     willekeur en hashing gebeurt vóór de toestand verandert; daarna volgt één
     save binnen de duurzame bundel van de broker. */
  function actieAfronden(key, previewId, idemKey, fingerprint, inhoud, basisResultaat) {
    const r = experienceWortel(true), p = r.previews[previewId], wie = actor(key);
    if (!p || p.actor !== wie) return null;
    // bijeen bundelt writes, maar is geen mutex. Na de async runtime mag
    // uitsluitend deze synchrone finalizer het ontvangstbewijs toekennen.
    const eerder = idemLees(key, idemKey);
    if (eerder) return veiligGelijk(eerder.fingerprint, fingerprint)
      ? { ...eerder.result, replay: true }
      : { error: 'Deze sleutel hoort bij een andere actie.', status: 409, code: 'IDEMPOTENCY_CONFLICT' };
    if (p.executedAt) return { error: 'Deze preview is al uitgevoerd.', status: 409, code: 'PREVIEW_USED' };
    const attention = p.intent === 'attention.acknowledge' ? kopie(basisResultaat && basisResultaat.attention) : null;
    if (p.intent === 'attention.acknowledge' && (!attention || attention.id !== p.parameters.attentionId ||
      !attention.revision || attention.revision !== p.parameters.attentionRevision || attention.lifecycle !== 'ACKNOWLEDGED'))
      throw new Error('De attention-afronding past niet bij haar preview en revisie.');
    const gezien = attention && attentionLees(key, attention.id);
    if (gezien && gezien.revision === attention.revision && gezien.lifecycle === 'ACKNOWLEDGED')
      return { error: 'Dit aandachtspunt is al gezien.', status: 409, code: 'ATTENTION_ALREADY_ACKNOWLEDGED' };
    const klaar = bereidAfronding(r, { actor: wie, previewId, idemKey, fingerprint, inhoud, basisResultaat });
    if (!klaar) return null;
    /* Nooit stil afkappen: retentie of archivering moet een expliciete,
       bewezen overdracht zijn; een drukke actor mag andermans bewijs niet uit
       een globale ringbuffer duwen. */
    if (attention) {
      const a = r.attention[wie] || (r.attention[wie] = {});
      a[attention.id] = { lifecycle: 'ACKNOWLEDGED', revision: attention.revision,
        acknowledgedAt: attention.acknowledgedAt, world: p.world,
        objectRef: kopie(attention.objectRef), updatedAt: klaar.bewijs.recordedAt };
    }
    r.evidence.push(klaar.bewijs);
    r.lastEvidenceHashByActor[wie] = klaar.bewijs.hash;
    p.executedAt = klaar.bewijs.recordedAt;
    r.idempotency[klaar.sleutel] = klaar.ontvangst;
    bewaar();
    return klaar.resultaat;
  }
  function bewijsVoor(key, limiet) {
    return bewijsSelectieVoor(key, limiet, () => true).evidence;
  }
  function bewijsSelectieVoor(key, limiet, toegestaan) {
    const n = Math.min(100, Math.max(1, Number(limiet) || 25));
    const eigenBewijs = experienceWortel().evidence.filter(e => e.actor === actor(key));
    const zichtbaar = eigenBewijs.filter(toegestaan);
    return { evidence: zichtbaar.slice(-n).map(kopie), count: zichtbaar.length,
      filtered: zichtbaar.length !== eigenBewijs.length };
  }

  function bewijsIntegriteitVoor(key) {
    const wie = actor(key), r = experienceWortel(), actorBewijs = r.evidence.filter(e => e.actor === wie);
    let vorigV2 = r.evidenceCheckpointByActor[wie] || null, gezienV2 = false;
    const checkpoint = !!vorigV2;
    for (const e of actorBewijs) {
      const body = kopie(e), ontvangen = body.hash;
      delete body.hash;
      if (!ontvangen || hash(crypto, body) !== ontvangen)
        return { status: 'INVALID', valid: false, actor: wie, count: actorBewijs.length,
          failedEvidenceId: e.id || null, reason: 'HASH_MISMATCH' };
      if (e.version === 2) {
        if (e.previousHash !== vorigV2)
          return { status: 'INVALID', valid: false, actor: wie, count: actorBewijs.length,
            failedEvidenceId: e.id || null, reason: 'CHAIN_MISMATCH' };
        gezienV2 = true; vorigV2 = ontvangen;
      }
    }
    if (r.lastEvidenceHashByActor[wie] && r.lastEvidenceHashByActor[wie] !== vorigV2)
      return { status: 'INVALID', valid: false, actor: wie, count: actorBewijs.length,
        failedEvidenceId: null, reason: 'HEAD_MISMATCH' };
    return { status: actorBewijs.length ? (checkpoint ? 'VERIFIED_FROM_CHECKPOINT' : 'VERIFIED')
      : (checkpoint ? 'VERIFIED_FROM_CHECKPOINT' : 'EMPTY'),
      valid: true, actor: wie, count: actorBewijs.length,
      chainVersion: gezienV2 ? 2 : (actorBewijs.length ? 1 : null), headHash: vorigV2,
      checkpointed: checkpoint, verifiedAt: tijd() };
  }

  return { tijd, actor, metWortel, resumeLees, resumeZet, attentionLees,
    previewZet, previewLees, idemLees, idemBevestig, bewijsVoor,
    bewijsSelectieVoor, bewijsIntegriteitVoor, actieAfronden };
};
