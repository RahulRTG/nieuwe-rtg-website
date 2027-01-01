/* Besloten kringen van leden: een genootschap met twee leden, een prikbord en een
   bijeenkomst, en een gedeeld teampostvak van RTMAIL met een bericht erin. Zonder
   kring antwoordden deze routes allemaal "bestaat niet". */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');
const IK = 'proefklant', ANDER = 'proefander';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const g = (c, pad, lijf, wie = IK) => c.doe(wie, '/api/genootschap/' + pad, lijf);
  const naamVan = (c, wie) => eens(c.w, 'codenaam:' + wie, async () =>
    moet((await c.doe(wie, '/api/pay/overzicht')).codenaam, 'de codenaam van ' + wie));

  /* ---- het genootschap ---- `doe` stuurt zelf een sleutel mee; het veld heet hier
     per route `groep` of `genootschap`, dus dat staat op een plek. */
  const kring = async (c) => {
    const d = await g(c, 'richt-op', { naam: 'Proefkring ' + versSleutel('g').slice(-10), soort: 'besloten', over: 'Samen lezen.' });
    const groep = moet(d.groep && d.groep.id, 'het genootschap');
    return { groep };
  };
  const gevraagd = async (c) => { const k = await kring(c); await g(c, 'nodig-uit', { ...k, wie: await naamVan(c, ANDER) }); return k; };
  const metTwee = async (c) => { const k = await gevraagd(c); await g(c, 'binnen', k, ANDER); return k; };
  const metPrik = async (c) => {
    const k = await metTwee(c), d = await g(c, 'prik', { ...k, tekst: 'Welk boek eerst?', keuzes: ['Deel een', 'Deel twee'] });
    const id = (d.bericht && d.bericht.id) || ((await g(c, 'prikbord', k)).berichten || [{}])[0].id;
    return { ...k, id: moet(id, 'het prikbericht') };
  };
  const BIJEEN = { wat: 'Leesavond', waar: 'De bibliotheek', datum: dag(21), tijd: '20:00' };
  const metAvond = async (c) => {
    const k = await metTwee(c), d = await g(c, 'roep-bijeen', { ...k, ...BIJEEN });
    const id = (d.bijeenkomst && d.bijeenkomst.id) || ((await g(c, 'agenda', k)).komend || [{}])[0].id;
    return { ...k, id: moet(id, 'de bijeenkomst') };
  };

  const uit = {};
  const zet = (pad, fn, als = IK) => { uit['/api/genootschap/' + pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  for (const pad of ['agenda', 'bijgepraat', 'gezien', 'gezondheid', 'mijn-uitvoer', 'uitvoer', 'prikbord', 'ai/prikbord', 'ai/datum']) zet(pad, metTwee);
  zet('ai/aankondiging', async c => ({ ...(await metTwee(c)), steekwoorden: 'leesavond, donderdag, thee' }));
  zet('pas-aan', async c => ({ ...(await kring(c)), over: 'Samen lezen en praten.' }));
  zet('nodig-uit', async c => ({ ...(await kring(c)), wie: await naamVan(c, ANDER) }));
  zet('binnen', gevraagd, ANDER);
  zet('vertrek', metTwee, ANDER);
  zet('rol', async c => ({ ...(await metTwee(c)), wie: await naamVan(c, ANDER), rol: 'beheerder' }));
  zet('eruit', async c => ({ ...(await metTwee(c)), wie: await naamVan(c, ANDER) }));
  zet('prik', async c => ({ ...(await metTwee(c)), tekst: 'Wie neemt koffie mee?' }));
  zet('prik-weg', metPrik);
  zet('stem', async c => ({ ...(await metPrik(c)), keuze: 0 }));
  zet('reageer', async c => ({ ...(await metPrik(c)), tekst: 'Deel een.' }));
  zet('reactie-weg', async c => {
    const p = await metPrik(c), d = await g(c, 'reageer', { ...p, tekst: 'Deel twee.' });
    const b = ((await g(c, 'prikbord', { groep: p.groep })).berichten || []).find(x => x.id === p.id) || {};
    return { ...p, reactieId: moet((d.reactie && d.reactie.id) || ((b.reacties || [])[0] || {}).id, 'de reactie') };
  });
  zet('roep-bijeen', async c => ({ ...(await metTwee(c)), ...BIJEEN }));
  zet('antwoord', async c => ({ ...(await metAvond(c)), antwoord: 'ja' }), ANDER);
  zet('afgelast', async c => ({ ...(await metAvond(c)), reden: 'De zaal is dicht.' }));

  /* ---- het teampostvak ---- */
  const T = '/api/member/rtmail/team/';
  async function team(c) {
    const naam = 'proefteam' + versSleutel('t').replace(/\D/g, '').slice(-9);
    const d = await c.doe(IK, T + 'maak', { naam });
    return { id: moet(d.team && d.team.id, 'het team'), adres: d.team.adres };
  }
  /* Een mens mag tien teams hebben, dus alleen opheffen krijgt elke keer een vers team. */
  const vast = (c) => eens(c.w, 'proefteam', () => team(c));
  const brief = { onderwerp: 'Vraag', tekst: 'Is er nog plek op zaterdag?' };
  async function metBericht(c) {
    const t = await vast(c), af = await eens(c.w, 'afzenderteam', () => team(c));
    const b0 = (await c.doe(IK, T + 'postvak', { id: t.id, alles: true })).berichten || [];
    await c.doe(IK, T + 'stuur', { id: af.id, naar: moet(t.adres, 'het teamadres'), ...brief });
    const b = ((await c.doe(IK, T + 'postvak', { id: t.id, alles: true })).berichten || []).find(x => !b0.some(y => y.id === x.id));
    return { id: t.id, bericht: moet(b && b.id, 'het bericht in het teampostvak') };
  }
  const post = (pad, fn) => { uit[T + pad] = maak(async c => ({ als: IK, ...(await fn(c)) })); };
  post('hef', async c => ({ id: (await team(c)).id }));
  for (const pad of ['postvak', 'overzicht']) post(pad, async c => ({ id: (await vast(c)).id }));
  post('maak', async () => ({ naam: 'proefteam' + versSleutel('t').replace(/\D/g, '').slice(-9) }));
  post('bevestiging', async c => ({ id: (await vast(c)).id, tekst: 'Wij antwoorden binnen een dag.' }));
  post('lid', async c => ({ id: (await vast(c)).id, codenaam: await naamVan(c, ANDER) }));
  post('verlaat', async c => { const t = await vast(c); await c.doe(IK, T + 'lid', { id: t.id, codenaam: await naamVan(c, ANDER) }); return { als: ANDER, id: t.id }; });
  post('stuur', async c => ({ id: (await vast(c)).id, naar: moet((await c.doe(ANDER, '/api/member/rtmail/adres')).adres, 'het adres van de ontvanger'), onderwerp: 'Antwoord', tekst: 'Er is nog plek.' }));
  for (const [pad, extra] of Object.entries({ pak: {}, af: {}, dossier: {}, status: { status: 'in behandeling' }, prioriteit: { prioriteit: 'hoog' },
    notitie: { tekst: 'Morgen terugbellen.' }, koppel: { ticketId: 'T-1' } })) post(pad, async c => ({ ...(await metBericht(c)), ...extra }));
  return uit;
};
