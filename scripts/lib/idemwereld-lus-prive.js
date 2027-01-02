/* Het Privekantoor van een lid: beveiliging, dieren, reputatie, relaties, collectie,
   het reisdek en de woningtweeling. Net als bij de dossiers geeft een nieuw stuk
   geen nummer terug; de keten leest dat na in het overzicht van dezelfde kamer. */
'use strict';
const { keten, moet, dag, metTekst } = require('./idemlus');
const IK = 'lid-lifestyle', B = '/api/member/bureau/', R = '/api/member/rechterhand/', L = '/api/member/lifestyle/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn) => { uit[B + pad] = maak(async c => ({ als: IK, ...(await fn(c)) })); };
  const naam = () => 'Proef ' + versSleutel('p').slice(-9);
  const nieuw = async (c, pad, lijst, veld, lijf, vraag) => {
    const n = naam();
    await c.doe(IK, pad, { ...lijf, [veld]: n });
    return moet((metTekst(await c.doe(IK, lijst, vraag || {}), n) || {}).id, 'het nieuwe stuk in ' + lijst);
  };

  /* ---- stukken zonder ouder ---- */
  const LOS = {
    'beveiliging/post': ['beveiliging', 'waar', { soort: 'alarm', keuringOp: dag(60) }, 1],
    'beveiliging/risico': ['beveiliging', 'land', { niveau: 'verhoogd', tot: dag(30) }, 1],
    'beveiliging/digitaal': ['beveiliging', 'wat', { soort: 'certificaat', volgende: dag(40) }, 1],
    'beveiliging/incident': ['beveiliging', 'wat', { details: 'Loos alarm.' }, 0],
    'dieren/dier': ['dieren', 'naam', { soort: 'hond', verzekerdTot: dag(40) }, 1],
    'reputatie/optreden': ['reputatie', 'wat', { soort: 'lezing', datum: dag(12), waar: 'Utrecht' }, 1],
    'reputatie/lijn': ['reputatie', 'onderwerp', { lijn: 'Wij spreken over het werk.' }, 1],
    'reputatie/woordvoerder': ['reputatie', 'naam', { rol: 'woordvoerder' }, 1],
    'reputatie/vermelding': ['reputatie', 'waar', { op: dag(0), teneur: 'positief' }, 1]
  };
  for (const [pad, [lijst, veld, lijf, weg]] of Object.entries(LOS)) {
    zet(pad, async () => ({ ...lijf, [veld]: naam() }));
    if (weg) zet(pad + '/weg', async c => ({ id: await nieuw(c, B + pad, B + lijst, veld, lijf) }));
  }

  /* ---- stukken onder een ouder: [pad, ouder, sleutel, vraagveld, lijst, veld, lijf, weg, sleutelnaam van het kind] ---- */
  const dier = c => nieuw(c, B + 'dieren/dier', B + 'dieren', 'naam', { soort: 'hond' });
  const relatie = c => nieuw(c, R + 'attenties/relatie', R + 'attenties', 'naam', { band: 'vriend' });
  const reis = c => nieuw(c, R + 'reis/zet', R + 'reisboek', 'naam', { bestemming: 'Ibiza', van: dag(30), tot: dag(35) });
  const bezit = soort => c => nieuw(c, L + 'bezit/zet', L + 'bezit', 'naam', { soort, waarde: 1000 });
  const stuk = bezit('kunst'), huis = bezit('vastgoed');
  const ONDER = [
    ['dieren/document', dier, 'id', 'dieren', 'notitie', { soort: 'vaccinatie', tot: dag(38) }, 'docId'],
    ['dieren/zorg', dier, 'id', 'dieren', 'wat', { volgende: dag(45) }, 'zorgId'],
    ['relaties/ontmoeting', relatie, 'relatieId', 'relaties', 'wat', { op: dag(0), waar: 'Utrecht' }, 'id'],
    ['collectie/herkomst', stuk, 'bezitId', 'collectie', 'naar', { op: dag(-100), hoe: 'aankoop' }, 'id'],
    ['collectie/taxatie', stuk, 'bezitId', 'collectie', 'door', { op: dag(0), bedrag: 1000 }, 'id'],
    ['collectie/bruikleen', stuk, 'bezitId', 'collectie', 'aan', { tot: dag(90) }, null],
    ['reisdek/verstoring', reis, 'reisId', 'reisdek', 'wat', { soort: 'vertraging', minuten: 90, gevolgen: ['Hotel bellen'] }, 'id'],
    ['reisdek/bon', reis, 'reisId', 'reisdek', 'wat', { bedragCenten: 1250, op: dag(0) }, null],
    ['reisdek/vergeten', reis, 'reisId', 'reisdek', 'wat', { waar: 'hotel' }, null],
    ['reisdek/punten', reis, 'reisId', 'reisdek', 'programma', { aantal: 100 }, null],
    ['twin/ruimte', huis, 'huisId', 'twin', 'naam', { verdieping: 'begane grond' }, 'id']
  ];
  const kind = {};
  for (const [pad, ouderVan, sleutel, lijst, veld, lijf, kindsleutel] of ONDER) {
    zet(pad, async c => ({ ...lijf, [sleutel]: await ouderVan(c), [veld]: naam() }));
    kind[pad] = async (c) => {
      const ouder = await ouderVan(c);
      return { ouder, id: await nieuw(c, B + pad, B + lijst, veld, { ...lijf, [sleutel]: ouder }, { [sleutel]: ouder }) };
    };
    if (kindsleutel) zet(pad + '/weg', async c => { const k = await kind[pad](c); return { [sleutel]: k.ouder, [kindsleutel]: k.id }; });
  }
  zet('collectie/conditie', async c => ({ bezitId: await stuk(c), staat: 'goed', gezienOp: dag(0) }));
  zet('collectie/terug', async c => { const k = await kind['collectie/bruikleen'](c); return { bezitId: k.ouder, id: k.id, op: dag(0) }; });
  zet('relaties/context', async c => ({ relatieId: await relatie(c), werk: 'architect', aanspreek: 'u' }));
  zet('relaties/band', async c => ({ relatieId: await relatie(c), naarId: await relatie(c), wat: 'collega' }));
  zet('relaties/band/weg', async (c) => {
    const band = { relatieId: await relatie(c), naarId: await relatie(c) };
    await c.doe(IK, B + 'relaties/band', { ...band, wat: 'collega' });
    return band;
  });
  zet('reisdek/gevolg', async (c) => {
    const k = await kind['reisdek/verstoring'](c);
    const d = await c.doe(IK, B + 'reisdek', { reisId: k.ouder });
    const v = d.gekozen.verstoringen.find(x => x.id === k.id);
    return { reisId: k.ouder, verstoringId: k.id, id: moet(((v.gevolgen || [])[0] || {}).id, 'het gevolg'), stand: 'geregeld' };
  });

  /* ---- de woning: ruimte, installatie, beurt ---- */
  const AP = { soort: 'klimaat', merk: 'eigen', onderhoudOp: dag(50) };
  const installatie = async (c) => {
    const k = await kind['twin/ruimte'](c);
    return { huisId: k.ouder, id: await nieuw(c, B + 'twin/installatie', B + 'twin', 'naam', { ...AP, huisId: k.ouder, ruimteId: k.id }, { huisId: k.ouder }) };
  };
  zet('twin/installatie', async c => { const k = await kind['twin/ruimte'](c); return { ...AP, huisId: k.ouder, ruimteId: k.id, naam: naam() }; });
  zet('twin/installatie/weg', installatie);
  zet('twin/beurt', async c => ({ ...(await installatie(c)), wat: 'Filters vervangen', op: dag(0), door: 'monteur' }));

  /* ---- mandaat, zaak en levensgraaf ---- */
  zet('delegatie/zet', async () => ({ domein: 'gelegenheden', niveau: 3, grensCenten: 150000 }));
  const zaak = async (c) => {
    const d = await c.doe(IK, B + 'zaak/open', { idem: versSleutel('z'), titel: 'Iets bijzonders', soort: 'bijzonder', domein: 'vervoer', bedragCenten: 100 });
    return moet((d.zaak || {}).id, 'de zaak');
  };
  zet('zaak/beslis', async c => ({ id: await zaak(c), akkoord: true }));
  zet('zaak/intrek', async c => ({ id: await zaak(c) }));
  zet('knoop', async (c) => {
    await stuk(c);
    const g = (await c.doe(IK, B + 'graaf')).graaf || {};
    return { id: moet(((g.knopen || [])[0] || {}).id, 'een knoop in de graaf') };
  });
  return uit;
};
