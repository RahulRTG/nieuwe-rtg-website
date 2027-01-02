/* De school waar de schoolwerelden (idemwereld-lus-klas.js en -schoolbureau.js) in
   draaien: een door het kantoor goedgekeurde school, een leraar met een klas, een
   gezin met een kind dat zelf ja zei, en dat kind als ingeschreven leerling.

   De volgorde is die van het echte leven en er wordt geen poort overgeslagen: zonder
   de goedkeuring van een mens op kantoor bestaat er geen klas. */
'use strict';
const { eens, moet, Ketenbreuk } = require('./idemlus');
const F = '/api/foundation/', SCH = F + 'school/';

module.exports = (versSleutel) => {
  /* Zonder sessiekop: deze deuren lezen hun token uit het lijf, en een kop wint. */
  const stap = async (c, pad, lijf) => {
    const r = await c.post(pad, { idem: versSleutel('school'), ...lijf });
    if (!r || r.status !== 200 || !r.data || r.data.error) throw new Ketenbreuk(pad + ' gaf ' + (r && r.status) + ': ' + ((r && r.data && r.data.error) || 'geen antwoord'));
    return r.data;
  };
  const op = (c, pad, lijf) => stap(c, SCH + pad, lijf);

  const stichtSchool = async (c, naam) => {
    const s = await op(c, 'school/maak', { naam, plaats: 'Utrecht' });
    await c.doe('boardroom', '/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' });
    return { schoolCode: moet(s.schoolCode, 'de schoolcode'), beheerToken: moet(s.beheerToken, 'het beheertoken') };
  };
  const collega = async (c, dir, naam, rol) => {
    const p = await op(c, 'personeel/aanmeld', { schoolCode: dir.schoolCode, naam, rol: rol || 'leraar' });
    await op(c, 'personeel/besluit', { ...dir, personeelId: p.personeelId, akkoord: true });
    return { id: p.personeelId, deur: { schoolCode: dir.schoolCode, personeelToken: p.personeelToken } };
  };
  const school = c => eens(c.w, 'proefschool', async () => {
    const dir = await stichtSchool(c, 'De Proefschool');
    // de buurschool meteen mee: scholen stichten heeft een rem per adres
    const buur = await stichtSchool(c, 'De Buurschool');
    const juf = await collega(c, dir, 'Juf Proef');
    const kl = await op(c, 'leraar/klas/maak', { ...juf.deur, naam: 'Groep 7' });
    const klasCode = moet(kl.code, 'de klas');
    const g = await stap(c, F + 'gezin/maak', { gezinsnaam: 'Fam Proef', naam: 'Ouder', pin: '1234' });
    const ouder = { code: g.code, token: g.token };
    const profielId = moet((await stap(c, F + 'gezin/profiel/maak', { ...ouder, naam: 'Kind Proef', rol: 'kind', groep: 'kind' })).profiel, 'het kind').id;
    const kind = { code: g.code, token: (await stap(c, F + 'gezin/profiel/kies', { gezinscode: g.gezinscode, profielId })).token };
    await op(c, 'koppel', { ...ouder, klasCode, profielId });
    await op(c, 'uitnodiging/antwoord', { ...kind, klasCode, akkoord: true });
    const l = await op(c, 'leerling/aanmeld', { ...dir, naam: 'Kind Proef', gezinCode: g.code, profielId });
    const leerlingId = moet((l.leerling || {}).id, 'de leerling');
    await op(c, 'leerling/besluit', { ...dir, leerlingId, besluit: 'plaatsen', klasCode });
    return { dir, buur, juf, klasCode, les: { klasCode, personeelToken: juf.deur.personeelToken, leraarToken: juf.deur.personeelToken },
      ouder: { ...ouder, klasCode }, kind: { ...kind, klasCode }, profielId, leerlingId, sleutel: g.code + ':' + profielId };
  });
  return { op, school, stichtSchool, collega, SCH };
};
