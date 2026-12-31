/* Een gezin met een kind dat over vier dagen 18 wordt, op een school met een klas; daarna staat de
   klok vijf dagen verder. Alles langs de echte routes. `f.voor` draait nog voor de verjaardag. */
'use strict';
const { keurLidGoed } = require('../helper');
const { gezinAanAccount } = require('../gezinaccount');
const lusFixture = require('./lus-fixture');
const jarig = j => { const d = new Date(Date.now() + 4 * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };

module.exports = async (naam, { voor, kinderen = ['Noor'] } = {}) => {
  const f = await lusFixture(naam, { RTF_GEZIN_ACCOUNTPLICHT: '1' });
  try {
    const [eerste, ...rest] = kinderen;
    const gezin = f.gezin = await gezinAanAccount(f.base, { kind: { naam: eerste, geboortedatum: jarig(18) } });
    f.kind = { [eerste]: { id: gezin.kind.profiel.id, token: gezin.kind.token } };
    for (const n of rest) {
      const p = (await f.ok('/api/rtf/eigen-gezin/kind', { naam: n, geboortedatum: jarig(18) }, gezin.ouder.token)).profiel;
      f.kind[n] = { id: p.id, token: (await f.ok('/api/rtf/eigen-gezin/sessie', { profielId: p.id }, gezin.ouder.token)).token };
    }
    const s = await f.ok('/api/foundation/school/school/maak', { naam: 'Het Baken', plaats: 'Zwolle' });
    await f.ok('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, f.een);
    f.D = { schoolCode: s.schoolCode, beheerToken: s.beheerToken };
    const leraar = await f.ok('/api/foundation/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Meester Bram', rol: 'leraar' });
    await f.ok('/api/foundation/school/personeel/besluit', { ...f.D, personeelId: leraar.personeelId, akkoord: true });
    f.klas = (await f.ok('/api/foundation/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: leraar.personeelToken, naam: 'V6' })).code;
    f.L = { klasCode: f.klas, personeelToken: leraar.personeelToken };
    for (const [n, k] of Object.entries(f.kind)) {
      k.leerlingId = (await f.ok('/api/foundation/school/leerling/aanmeld', { ...f.D, naam: n, gezinCode: gezin.code, profielId: k.id })).leerling.id;
      await f.ok('/api/foundation/school/leerling/besluit', { ...f.D, leerlingId: k.leerlingId, besluit: 'plaatsen', klasCode: f.klas });
    }
    if (voor) await voor(f);
    await f.herstart({ RTG_KLOK: '+5d' });
    gezin.token = (await f.ok('/api/rtf/eigen-gezin/sessie', {}, gezin.ouder.token)).token;
    // een eigen, gecontroleerd account voor de jongere
    f.volwassen = async n => {
      const r = await f.ok('/api/auth/register', { name: n + ' Jansen', email: n.toLowerCase() + '18@voorbeeld.nl', password: 'geheim12345', geboortedatum: jarig(18), tier: 'guest' });
      await keurLidGoed(f.base, r.token, r.state.user.codename, jarig(18));
      const link = (await f.ok('/api/rtf/eigen-ingang/uitnodig', { profielId: f.kind[n].id }, gezin.ouder.token)).uitnodiging;
      return { token: r.token, uitnodiging: link };
    };
    /* De oude sessie van een 18-jarige opent niets meer (foundation/gezinstoken.js). Wie in een toets
       als jongere verder wil, neemt dus eerst zijn eigen ingang. */
    f.eigen = async n => {
      const j = await f.volwassen(n);
      await f.ok('/api/rtf/eigen-ingang/kies', { uitnodiging: j.uitnodiging, wissen: [], akkoord: true }, j.token);
      f.kind[n].token = (await f.ok('/api/rtf/eigen-gezin/sessie', {}, j.token)).token;
      return j;
    };
    return f;
  } catch (e) { await f.klaar(); throw e; }
};
