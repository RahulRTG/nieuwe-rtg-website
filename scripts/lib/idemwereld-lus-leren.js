/* Leren met leden: een eigen woordenlijst, een samenwerkproject met een tweede lid en
   een leersessie. Daarnaast de eigen bestandenkluis, want ook die routes vragen een
   bestand dat van de aanvrager zelf is. */
'use strict';
const { randomUUID } = require('node:crypto');
const { keten, eens, moet } = require('./idemlus');
const IK = 'proefklant', ANDER = 'proefander';
const TEKST = (t) => 'data:text/plain;base64,' + Buffer.from(t).toString('base64');

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const L = '/api/member/leren/', B = '/api/bestanden/';
  const zet = (pad, fn, als = IK) => { uit[pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  const naamVan = (c, wie) => eens(c.w, 'codenaam:' + wie, async () =>
    moet((await c.doe(wie, '/api/pay/overzicht')).codenaam, 'de codenaam van ' + wie));

  const PAREN = [{ v: 'huis', a: 'house' }, { v: 'boom', a: 'tree' }, { v: 'zee', a: 'sea' }];
  const lijst = async (c) => {
    const d = await c.doe(IK, L + 'lijst-maak', { naam: 'Proeflijst', paren: PAREN });
    return { id: moet(d.id || (d.lijst && d.lijst.id), 'de woordenlijst') };
  };
  zet(L + 'lijst-maak', async () => ({ naam: 'Proeflijst', paren: PAREN }));
  for (const pad of ['lijst-haal', 'lijst-weg']) zet(L + pad, lijst);
  zet(L + 'overhoor-klaar', async c => ({ ...(await lijst(c)), goed: 2, totaal: 3 }));
  zet(L + 'herhaal-antwoord', async c => ({ lijstId: (await lijst(c)).id, idx: 0, goed: true }));
  zet(L + 'lijst-ai', async () => ({ vast: true, onderwerp: 'tafel van 7', groep: 'kind' }));
  zet(L + 'schrijf-feedback', async () => ({ tekst: 'Vandaag liep ik langs de zee. De golven waren hoog en het was koud.', opdracht: 'Beschrijf een wandeling.', groep: '12-14' }));

  const project = async (c) => {
    const d = await c.doe(IK, L + 'project-maak', { titel: 'Werkstuk vulkanen', wat: 'Met een maquette' });
    return { id: moet(d.id || (d.project && d.project.id), 'het project') };
  };
  const gevraagd = async (c) => { const p = await project(c); await c.doe(IK, L + 'project-uitnodig', { ...p, codenamen: [await naamVan(c, ANDER)] }); return p; };
  for (const pad of ['project-staat', 'project-weg']) zet(L + pad, project);
  zet(L + 'notitie', async c => ({ ...(await project(c)), tekst: 'Ik neem het zuiveringszout mee.' }));
  zet(L + 'project-ai', async c => ({ ...(await project(c)), groep: '12-14' }));
  zet(L + 'project-uitnodig', async c => ({ ...(await project(c)), codenamen: [await naamVan(c, ANDER)] }));
  zet(L + 'project-antwoord', async c => ({ ...(await gevraagd(c)), akkoord: true }), ANDER);
  zet(L + 'taak-maak', async c => ({ ...(await project(c)), tekst: 'Gips kopen' }));
  zet(L + 'taak-zet', async c => {
    const p = await project(c), d = await c.doe(IK, L + 'taak-maak', { ...p, tekst: 'Gips kopen' });
    const s = d.taak || (((await c.doe(IK, L + 'project-staat', p)).project || d.project || d).taken || [])[0];
    return { ...p, taakId: moet(s && s.id, 'de taak'), af: true };
  });
  const sessie = async (c) => {
    const d = await c.doe(IK, L + 'sessie-start', { lijstId: (await lijst(c)).id, codenamen: [await naamVan(c, ANDER)] });
    return { id: moet(d.id || (d.sessie && d.sessie.id), 'de leersessie') };
  };
  zet(L + 'sessie-start', async c => ({ lijstId: (await lijst(c)).id, codenamen: [await naamVan(c, ANDER)] }));
  zet(L + 'sessie-antwoord', async c => ({ ...(await sessie(c)), akkoord: true }), ANDER);
  const bezig = async (c) => { const s = await sessie(c); await c.doe(ANDER, L + 'sessie-antwoord', { ...s, akkoord: true }); return s; };
  zet(L + 'sessie-staat', bezig);
  zet(L + 'sessie-zet', async c => ({ ...(await bezig(c)), antwoord: 'house' }));

  /* ---- de bestandenkluis ---- */
  const bestand = async (c) => {
    const d = await c.doe(IK, B + 'upload', { naam: 'proefnotitie.txt', dataUrl: TEKST('versie een ' + versSleutel('b')) });
    return { id: moet(d.id, 'het bestand') };
  };
  const tweeVersies = async (c) => { const b = await bestand(c); await c.doe(IK, B + 'upload', { ...b, dataUrl: TEKST('versie twee') }); return b; };
  /* De prullenbak kent een eigen handelingsnummer en de versie die u voor u had;
     een los idem-veld hoort daar niet bij. */
  const handeling = async (c, b) => {
    const d = await c.doe(IK, B + 'mijn'), it = (d.items || d.bestanden || []).find(x => x.id === b.id);
    return { ...b, operationId: randomUUID(), expectedVersion: moet(it && it.documentVersion, 'de documentversie') };
  };
  const inPrullenbak = async (c) => {
    const b = await bestand(c), r = await c.post(B + 'weg', await handeling(c, b), c.tokenVoor(IK));
    moet(r && r.status === 200 ? 'ja' : null, 'het bestand in de prullenbak');
    return b;
  };
  zet(B + 'haal', bestand);
  zet(B + 'weg', async c => ({ strikt: true, ...(await handeling(c, await bestand(c))) }));
  zet(B + 'versies', tweeVersies);
  zet(B + 'versieterug', async c => ({ ...(await tweeVersies(c)), n: 0 }));
  zet(B + 'herstel', async c => ({ strikt: true, ...(await handeling(c, await inPrullenbak(c))) }));
  zet(B + 'wis', inPrullenbak);
  zet(B + 'upload', async c => ({ ...(await bestand(c)), dataUrl: TEKST('een nieuwe versie') }));
  zet(B + 'wijzig', async c => ({ ...(await bestand(c)), naam: 'hernoemd.txt', ster: true }));
  zet(B + 'deel', async c => ({ ...(await bestand(c)), codenaam: await naamVan(c, ANDER) }));
  zet(B + 'map', async c => ({ id: moet((await c.doe(IK, B + 'map', { naam: 'Reizen' })).id, 'de map'), naam: 'Reizen 2027' }));
  const start = async (c) => ({ uploadId: moet((await c.doe(IK, B + 'upstart', { naam: 'album.txt', mime: 'text/plain' })).uploadId, 'de upload') });
  const STUK = Buffer.from('een klein album').toString('base64');
  zet(B + 'updeel', async c => ({ ...(await start(c)), stuk: STUK }));
  zet(B + 'upklaar', async c => { const u = await start(c); await c.doe(IK, B + 'updeel', { ...u, stuk: STUK }); return u; });
  return uit;
};
