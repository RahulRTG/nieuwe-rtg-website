/* De lussen waar iemand een ander nodig heeft om verder te kunnen: een lid dat zijn
   opzegging intrekt (routes/aanmeldingen.js), een factuur van RTG aan een zaak die het
   kantoor afboekt (kantoren/rtgfactuur.js), en een jongere van 17 die pas vrijwilliger
   wordt als een ouder ja zegt (rtfos/vrijwilligerlus.js). */
'use strict';
const { randomUUID } = require('node:crypto');
const { keten, eens, moet } = require('./idemlus');
const KANTOOR = 'kantoor-op-naam', LAND = 'boardroom', LID = 'proefburger', OUDER = 'proefklant';
const ZAAK = 'zaak:MERIDIAAN';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);

  /* ---- opzeggen en zich bedenken: een eigen lid, want zijn pas staat even op ophouden ---- */
  const pas = (c) => eens(c.w, 'opzegpas', async () => {
    const mijn = await c.doe(LID, '/api/mijn/abonnement');
    if (mijn.abonnement) return true;
    const a = await c.doe(LID, '/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'rtg', naam: 'Proeflid Burger', contact: 'proefburger@example.test' });
    await c.doe(KANTOOR, '/api/aanmelding/beslis', { id: moet((a.ontvangst || {}).aanvraagId, 'de aanvraag voor de pas'), besluit: 'geaccepteerd' });
    return true;
  });
  const beeld = (c) => c.doe(LID, '/api/mijn/abonnement/opzegvoorbeeld');
  async function abonnement(c, opgezegd) {
    await pas(c);
    let v = await beeld(c);
    if (!!(v.intrekken && v.intrekken.kan) !== opgezegd) {
      await c.doe(LID, opgezegd ? '/api/mijn/abonnement/opzeggen' : '/api/mijn/abonnement/opzegging/intrekken', v);
      v = await beeld(c);
    }
    return v;
  }

  /* ---- de factuur die RTG aan een zaak stuurt voor het tekenen van een loonrun ---- */
  async function rtgFactuur(c) {
    const n = c.w.lusLoonrun = (c.w.lusLoonrun || 0) + 1;
    // 99 is de enige manager van deze demozaak; zij staat zelf in de run en tekent dus niet zelf
    await eens(c.w, 'looncontract', () => c.doe(KANTOOR, '/api/office/payroll/contract',
      { code: 'MERIDIAAN', staffId: 99, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 2500, urenPerWeek: 32 }));
    const periode = '2026-' + String((n - 1) % 12 + 1).padStart(2, '0');
    const run = (await c.doe(KANTOOR, '/api/office/payroll/run/open', { code: 'MERIDIAAN', periode })).run;
    const runId = moet(run && run.id, 'de loonrun');
    await c.doe(ZAAK, '/api/supplier/payroll/vervanger', { runId, soort: 'rtg', akkoordCenten: 605 });
    const f = (await c.doe(KANTOOR, '/api/office/payroll/run/namens', { runId })).factuur;
    return moet(f && f.id, 'de factuur van RTG');
  }

  /* ---- een jongere van 17 en de ouder die beslist ---- */
  const kinddag = () => { const d = new Date(); return (d.getUTCFullYear() - 17) + '-01-02'; };
  async function vraagAanOuder(c) {
    const basis = await eens(c.w, 'ouderkeuze', async () => {
      const s = (await c.doe(LAND, '/api/rtfos/stad/maak', { naam: 'RTF Jongstad', land: 'Nederland' })).stad;
      const stad = moet(s && s.id, 'de stadsafdeling');
      await c.doe(LAND, '/api/rtfos/stad/status', { id: stad, status: 'actief' });
      await c.doe(LAND, '/api/rtfos/stad/module', { id: stad, vlag: 'volunteer_management', aan: true });
      const g = await c.doe(OUDER, '/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Proefgezin', naam: 'Ouder', bevoegdGezin: true, privacyAkkoord: true });
      return { stad, gezin: moet(g.code, 'de gezinscode') };
    });
    const n = c.w.lusKind = (c.w.lusKind || 0) + 1, voornaam = 'Noor' + 'abcdefghijklmnopqrstuvwxyz'[n % 26];
    await c.doe(OUDER, '/api/rtf/eigen-gezin/kind', { naam: voornaam, geboortedatum: kinddag() });
    const r = await c.post('/api/auth/register', { name: voornaam + ' Echtenaam', email: 'proefkind' + n + versSleutel('k').slice(-6) + '@example.test',
      password: 'proefwachtwoord123', geboortedatum: kinddag(), tier: 'guest' });
    const kind = moet(r && r.data && r.data.token, 'het account van de jongere');
    const d = await c.post('/api/rtfos/vrijwilliger-mijn/aanmelden', { stad: basis.stad, waarom: 'Ik wil helpen bij de voedselronde.', voornaam, gezin: basis.gezin }, kind);
    return moet(d && d.data && d.data.dossier && d.data.dossier.id, 'de aanmelding van de jongere (' + ((d && d.data && d.data.error) || 'geen antwoord') + ')');
  }

  return {
    '/api/mijn/abonnement/opzeggen': maak(async c => ({ als: LID, strikt: true, ...(await abonnement(c, false)) })),
    '/api/mijn/abonnement/opzegging/intrekken': maak(async c => ({ als: LID, strikt: true, ...(await abonnement(c, true)) })),
    '/api/office/pay/rtgfactuur': maak(async c => ({ als: KANTOOR, factuurId: await rtgFactuur(c), wat: 'voldaan', centen: 605,
      datum: '2026-01-05', kenmerk: 'AFS-1', reden: 'Staat op het afschrift' })),
    '/api/rtfos/vrijwilliger-ouder/beslis': maak(async c => ({ als: OUDER, id: await vraagAanOuder(c), akkoord: true }))
  };
};
