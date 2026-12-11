/* Aanwezigheid en het gerichte P2P-signaal voor een clip.
   De opname blijft op het toestel; alleen de maker houdt zijn eigen aanwezigheid bij. */
'use strict';
const SIGNALEN = ['vraag', 'offer', 'answer', 'ice', 'klaar', 'stop'];
module.exports = ({ lijsten, clipMet, aanwezigheid, online, sseToCustomer, CLIPS_PER_MAKER, AANWEZIG_TTL_MS }) => {
  /* ---- aanwezigheid en het signaal-doorgeefluik (P2P, buiten RTG om) ---- */
  function aanwezig(key, ids) {
    lijsten();
    const geaccepteerd = [];
    for (const cid of (Array.isArray(ids) ? ids.slice(0, CLIPS_PER_MAKER) : [])) {
      const c = clipMet(cid);
      if (c && c.key === key) { aanwezigheid.set(c.id, Date.now()); geaccepteerd.push(c.id); }
    }
    return { status: 200, ok: true, geaccepteerd, ttlS: AANWEZIG_TTL_MS / 1000 };
  }
  function signaal(key, cid, kind, doelKey, payload) {
    lijsten();
    const c = clipMet(cid); if (!c) return { status: 404, error: 'Clip niet gevonden.' };
    if (!SIGNALEN.includes(kind)) return { status: 400, error: 'Onbekend signaal.' };
    const ikMaker = c.key === key;
    if (ikMaker && !doelKey) return { status: 400, error: 'De maker antwoordt gericht aan een kijker.' };
    if (!ikMaker && !online(c)) return { status: 409, error: 'De maker is nu niet online; deze clip staat alleen op diens eigen toestel.' };
    sseToCustomer(ikMaker ? String(doelKey) : c.key, 'clips', { kind, clipId: c.id, van: key, payload: payload || null });
    return { status: 200, ok: true };
  }

  return { aanwezig, signaal };
};
