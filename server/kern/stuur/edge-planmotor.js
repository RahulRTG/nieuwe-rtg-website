/* Native topology check over the existing plan compiler, never an authority source.
   No request data or user identity leaves Node. Configured native failure pauses
   preparation; there is no silent fallback to a different execution path. */
'use strict';
module.exports = function maakPlanmotor(options = {}) {
  const env = options.env || process.env, fetcher = options.fetch || require('../../lib/haal').eigenNet;
  const url = String(env.RTG_MOTOR_REKEN_URL || env.RTG_MOTOR_GELD_URL || env.RTG_MOTOR_SHADOW || '').replace(/\/$/, '');
  const enabled = !!url && env.RTG_RUST_ALLES_UIT !== '1' && env.RTG_EDGE_RUST !== 'uit';
  if (enabled) {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash)
      throw new Error('Ongeldige Edge-planmotor-URL');
  }
  let active = 0, failures = 0, openUntil = 0, probing = false;
  return async function controleer(plan) {
    if (!plan.uitvoerbaar) return { bron: 'niet-uitgevoerd', geldig: false };
    if (!enabled) return { bron: 'javascript', geldig: true, reden: 'Native plancontrole staat niet aan.' };
    if (active >= 8 || Date.now() < openUntil || (openUntil && probing))
      return { bron: 'rust', geldig: false, reden: 'Plancontrole tijdelijk niet beschikbaar.' };
    const probe = !!openUntil; if (probe) probing = true;
    active++;
    const ids = plan.stappen.map(s => s.id);
    const input = { versie: 1, afhankelijkheden: plan.stappen.map(s => s.afhankelijkVan.map(id => ids.indexOf(id))) };
    const expected = plan.golven.map(w => w.map(id => ids.indexOf(id)));
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetcher(url + '/api/reken/edge/plan', { method: 'POST', redirect: 'error',
        headers: { 'content-type': 'application/json', 'x-rtg-motor-token': env.RTG_MOTOR_TOKEN || '' },
        body: JSON.stringify(input), signal: controller.signal });
      if (!res.ok) { if(res.body) await res.body.cancel(); throw new Error('Native weigering'); }
      const reader = res.body.getReader(), chunks = []; let size = 0;
      while (true) {
        const p = await reader.read(); if(p.done) break;
        size += p.value.byteLength;
        if (size > 4096) { await reader.cancel(); throw new Error('Antwoord te groot'); }
        chunks.push(Buffer.from(p.value));
      }
      const out = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (out.versie !== 1 || JSON.stringify(out.golven) !== JSON.stringify(expected)) throw new Error('Afwijkende topologie');
      failures = 0; openUntil = 0;
      return { bron: 'rust', geldig: true, versie: 1 };
    } catch (_) {
      if (++failures >= 3) openUntil = Date.now() + 10000;
      return { bron: 'rust', geldig: false, reden: 'Plancontrole kon niet worden bevestigd. Er is niets uitgevoerd.' };
    } finally { clearTimeout(timer); active--; if(probe) probing = false; }
  };
};
