/* Wat een lid maakt en deelt: clips, Pulse-berichten, muziek, en de eigen doelen en
   gewoonten. De maker is het ene lid, de lezer of reageerder het andere; wat alleen
   de maker mag, vraagt ook echt de maker. */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');
const IK = 'proefklant', ANDER = 'proefander';
const POSTER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn, als = IK) => { uit[pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  const naamVan = (c, wie) => eens(c.w, 'codenaam:' + wie, async () =>
    moet((await c.doe(wie, '/api/pay/overzicht')).codenaam, 'de codenaam van ' + wie));

  const C = '/api/clips/';
  const CLIP = { titel: 'Haven bij avond', duurS: 30, mbGeschat: 5, poster: POSTER };
  const clip = async (c) => ({ id: moet((await c.doe(IK, C + 'maak', CLIP)).id, 'de clip') });
  zet(C + 'maak', async () => CLIP);
  zet(C + 'weg', clip);
  zet(C + 'knip', async c => ({ ...(await clip(c)), van: 2, tot: 8 }));
  zet(C + 'ondertitels', async c => ({ ...(await clip(c)), regels: [{ van: 0, tot: 2, tekst: 'Welkom in de haven.' }] }));
  zet(C + 'reactie', async c => ({ ...(await clip(c)), tekst: 'Prachtig licht!' }), ANDER);
  zet(C + 'meld', async c => ({ ...(await clip(c)), reden: 'proefmelding' }), ANDER);
  zet(C + 'volg', async c => ({ ...(await clip(c)), aan: true }), ANDER);
  zet(C + 'signaal', async c => ({ ...(await clip(c)), kind: 'vraag' }), ANDER);

  /* Pulse vraagt tien seconden tussen twee berichten van hetzelfde lid. Alleen
     weggooien verbruikt een bericht; de andere schakels delen er een. */
  const P = '/api/member/pulse/', PAUZE = 10500;
  const post = async (c) => {
    const vorige = (c.w.lusKast || (c.w.lusKast = {})).pulseOp || 0;
    await new Promise(klaar => setTimeout(klaar, Math.max(0, vorige + PAUZE - Date.now())));
    const d = await c.doe(IK, P + 'post', { tekst: 'Wie gaat er mee zeilen? ' + versSleutel('p').slice(-8) });
    c.w.lusKast.pulseOp = Date.now();
    return { id: moet(d.post && d.post.id, 'het bericht') };
  };
  const gedeeld = (c) => eens(c.w, 'pulsebericht', () => post(c));
  zet(P + 'weg', post);
  zet(P + 'bewerk', async c => ({ ...(await gedeeld(c)), tekst: 'We varen om vier uur uit.' }));
  for (const pad of ['bewaar', 'like', 'versies']) zet(P + pad, gedeeld, ANDER);
  zet(P + 'reactie', async c => ({ ...(await gedeeld(c)), tekst: 'Ik! Hoe laat?' }), ANDER);
  zet(P + 'meld', async c => ({ ...(await gedeeld(c)), reden: 'proefmelding' }), ANDER);

  const M = '/api/muziek/';
  const nieuw = async (c) => {
    const d = await c.doe(IK, M + 'maak', { naam: 'Proeflied' });
    return { id: moet(d.track && d.track.id, 'het stuk') };
  };
  const klaar = async (c) => { const t = await nieuw(c); await c.doe(IK, M + 'bewaar', { ...t, klaar: true }); return t; };
  const samen = async (c) => { const t = await nieuw(c); await c.doe(IK, M + 'samen/nodig', { ...t, codenaam: await naamVan(c, ANDER), rol: 'zang' }); return t; };
  const uitgave = async (c) => {
    const d = await c.doe(IK, M + 'uitgeven', { ...(await klaar(c)), onder: 'codenaam' });
    return { id: moet(d.uitgave && d.uitgave.id, 'de uitgave') };
  };
  for (const pad of ['open', 'samen', 'weg']) zet(M + pad, nieuw);
  zet(C + 'geluid', async c => ({ ...(await clip(c)), soort: 'muziek', muziek: (await klaar(c)).id }));
  zet(M + 'bewaar', async c => ({ ...(await nieuw(c)), naam: 'Proeflied met zang' }));
  zet(M + 'samen/nodig', async c => ({ ...(await nieuw(c)), codenaam: await naamVan(c, ANDER), rol: 'zang' }));
  zet(M + 'samen/eruit', async c => ({ ...(await samen(c)), codenaam: await naamVan(c, ANDER) }));
  zet(M + 'samen/rol', async c => ({ ...(await samen(c)), codenaam: await naamVan(c, ANDER), rol: 'bas' }));
  zet(M + 'samen/verlaat', samen, ANDER);
  zet(M + 'uitgeven', async c => ({ ...(await klaar(c)), onder: 'codenaam' }));
  for (const pad of ['uitgave', 'uitgave/in', 'uitgave/rtg']) zet(M + pad, uitgave);
  zet(M + 'uitgave/mooi', uitgave, ANDER);
  zet(M + 'uitgave/reageer', async c => ({ ...(await uitgave(c)), tekst: 'Dat refrein blijft hangen.' }), ANDER);

  const D = '/api/doelen/', G = '/api/gewoonten/';
  const DOEL = { titel: 'Meer lezen', reden: 'Ik kom er tot rust van.', nulmeting: 0, streef: 12, eenheid: 'boeken', streefOp: dag(120) };
  const doel = async (c) => { const d = await c.doe(IK, D + 'maak', DOEL); return { id: moet(d.id || (d.doel && d.doel.id), 'het doel') }; };
  zet(D + 'maak', async () => DOEL);
  zet(D + 'stop', doel);
  zet(D + 'meet', async c => ({ ...(await doel(c)), waarde: 3 }));
  zet(D + 'verzet', async c => ({ ...(await doel(c)), streefOp: dag(150), reden: 'Het was te veel tegelijk.' }));
  const gewoonte = async (c) => {
    const d = await c.doe(IK, G + 'maak', { naam: 'Wandelen ' + versSleutel('g').slice(-6) });
    return { id: moet(d.id || (d.gewoonte && d.gewoonte.id), 'de gewoonte') };
  };
  for (const pad of ['reeks', 'stop', 'tik']) zet(G + pad, gewoonte);
  return uit;
};
