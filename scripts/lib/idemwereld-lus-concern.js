/* Een bedrijf met een eigenaar, voor /api/concern/. De gedeelde entiteit van
   ./idemwereld.js bleek halverwege de ronde weg: `entiteit/verwijder` gooit haar
   weg en alles wat daarna in het alfabet komt, vond "Deze entiteit staat niet op uw
   naam". Elke route krijgt daarom een eigen bedrijf, langs de gewone weg. */
'use strict';
const { keten, moet, dag } = require('./idemlus');
const IK = 'proefklant';
const BRON = { bronSoort: 'register', bronDetail: 'proefronde, geen echt bedrijf' };

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const o = (c, pad, lijf) => c.doe(IK, '/api/concern/' + pad, lijf);
  async function bedrijf(c) {
    const d = await o(c, 'entiteit/nieuw', { naam: 'Proef ' + versSleutel('bv').slice(-18), land: 'NL', rechtsvorm: 'bv', van: '2026-01-01' });
    return moet(d.entiteit && d.entiteit.id, 'de entiteit');
  }
  const metMens = async (c) => {
    const entiteit = await bedrijf(c), persoon = 'lid_proef' + versSleutel('p').slice(-8);
    const d = await o(c, 'mens/nieuw', { entiteit, persoon, rol: 'medewerker', functie: 'Receptie', van: dag(-30) });
    return { entiteit, persoon, employment: moet(d.employment && d.employment.id, 'het dienstverband') };
  };
  const metVestiging = async (c) => {
    const entiteit = await bedrijf(c);
    const d = await o(c, 'vestiging/nieuw', { entiteit, naam: 'Utrecht', plaats: 'Utrecht' });
    const v = d.vestiging && (d.vestiging.id || d.vestiging);
    return { entiteit, vestiging: moet(v, 'de vestiging') };
  };
  const tweetal = async (c) => ({ entiteit: await bedrijf(c), naar: await bedrijf(c) });
  const FEIT = { soort: 'bestuurder', waarde: 'directeur', sleutel: 'proef', extern: true, van: '2026-01-01', ...BRON };

  const uit = {};
  const zet = (pad, fn) => { uit['/api/concern/' + pad] = maak(async c => ({ als: IK, ...(await fn(c)) })); };
  for (const [pad, extra] of Object.entries({
    'entiteit/verwijder': {}, functiescheiding: {}, launch: {}, organigram: {}, readiness: {}, ubo: {}, uitnodigingen: {},
    mensen: {}, vestigingen: {}, verloopt: { dagen: 60 }, tekenen: { bedrag: 100 }, opdatum: { op: dag(0) },
    geschiedenis: { soort: 'bestuurder' }, 'feit/zet': FEIT, uitnodigen: { rol: 'receptie' },
    'vestiging/nieuw': { naam: 'Zwolle', plaats: 'Zwolle' }
  })) zet(pad, async c => ({ entiteit: await bedrijf(c), ...extra }));
  zet('mens/nieuw', async c => ({ entiteit: await bedrijf(c), persoon: 'lid_proef' + versSleutel('p').slice(-8), rol: 'medewerker', van: dag(-1) }));
  zet('feit/beeindig', async c => {
    const entiteit = await bedrijf(c), d = await o(c, 'feit/zet', { entiteit, ...FEIT });
    return { entiteit, feit: moet(d.feit && d.feit.id, 'het feit'), tot: dag(1), ...BRON };
  });
  zet('mag', async c => ({ ...(await metMens(c)), recht: 'facturen.goedkeuren', wat: 'facturen.goedkeuren' }));
  zet('mens/zet', async c => ({ ...(await metMens(c)), rol: 'medewerker', afdeling: 'Receptie' }));
  zet('mens/uitdienst', async c => ({ ...(await metMens(c)), per: dag(0) }));
  zet('kwalificatie/zet', async c => ({ ...(await metMens(c)), wat: 'bhv', tot: dag(300) }));
  zet('kwalificaties', metMens);
  zet('uitdienst/beeld', metMens);
  zet('uitdienst/doe', async c => ({ ...(await metMens(c)), per: dag(0) }));
  zet('vestiging/sluit', async c => ({ ...(await metVestiging(c)), per: dag(0) }));
  zet('fusie/beeld', tweetal);
  zet('fusie/doe', async c => ({ ...(await tweetal(c)), per: dag(0) }));
  zet('overname', async c => { const t = await tweetal(c); return { entiteit: t.entiteit, kopers: [{ wie: t.naar, percentage: 100 }], per: dag(0) }; });
  return uit;
};
