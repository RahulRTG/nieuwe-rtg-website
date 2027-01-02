/* Rechterhand: de eigen dossiers van een lid (reisboek, tafel, huishouden, kelder,
   garderobe, nalatenschap ...). Elk dossier antwoordt met een kaal "ok"; het nummer
   van een nieuw stuk staat alleen in het overzicht. Daarom krijgt elk stuk een eigen
   naam en zoekt de keten het daaraan terug. */
'use strict';
const { keten, moet, dag, metTekst } = require('./idemlus');
// De Rechterhand hoort bij de Lifestyle Pass; een gewoon lid krijgt hier terecht 403.
const IK = 'lid-lifestyle', R = '/api/member/rechterhand/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn) => { uit[R + pad] = maak(async c => ({ als: IK, ...(await fn(c)) })); };
  const naam = () => 'Proef ' + versSleutel('d').slice(-9);
  /* Zet iets neer en geef zijn nummer: [deur, overzicht, veld met de naam, de rest]. */
  const nieuw = (pad, lijst, veld, lijf) => async (c, extra) => {
    const n = naam();
    await c.doe(IK, R + pad, { ...lijf, ...extra, [veld]: n });
    return moet((metTekst(await c.doe(IK, R + lijst), n) || {}).id, 'het nieuwe stuk in ' + lijst);
  };
  const SOORTEN = {
    'cellier/zet': ['cellier', 'naam', { kleur: 'rood', jaargang: 2019, aantal: 6 }],
    'garderobe/stuk': ['garderobe', 'naam', { categorie: 'jas', kleur: 'blauw' }],
    'garderobe/vakman': ['garderobe', 'naam', { vak: 'kleermaker', plaats: 'Utrecht' }],
    'maison/staf': ['maison', 'naam', { rol: 'tuinman', telefoon: '0612345678' }],
    'maison/taak': ['maison', 'wat', { voor: 'tuinman', dag: 'maandag' }],
    'mecenaat/gift': ['mecenaat', 'doel', { bedrag: 100, datum: dag(0) }],
    'nalatenschap/doc': ['nalatenschap', 'titel', { soort: 'testament', waar: 'kluis' }],
    'nalatenschap/contact': ['nalatenschap', 'naam', { rol: 'notaris' }],
    'nalatenschap/wens': ['nalatenschap', 'titel', { tekst: 'Muziek van Bach.' }],
    'logboek/object': ['logboek', 'naam', { soort: 'boot' }],
    'cercle/club': ['cercle', 'naam', { stad: 'Amsterdam', gastpassen: 4 }],
    'hangar/toestel': ['hangar', 'naam', { type: 'helikopter', registratie: 'PH-PRF' }],
    'entourage/persoon': ['entourage', 'naam', { band: 'zus' }],
    'attenties/relatie': ['attenties', 'naam', { band: 'vriend', verjaardag: '1990-05-01' }],
    'table/zet': ['table', 'naam', { datum: dag(20), tijd: '19:30', locatie: 'thuis' }],
    'reis/zet': ['reisboek', 'naam', { bestemming: 'Ibiza', van: dag(30), tot: dag(35) }]
  };
  const stuk = {};
  for (const [pad, [lijst, veld, lijf]] of Object.entries(SOORTEN)) {
    stuk[pad] = nieuw(pad, lijst, veld, lijf);
    zet(pad, async () => ({ ...lijf, [veld]: naam() }));
  }
  for (const [weg, bron] of Object.entries({ 'cellier/weg': 'cellier/zet', 'cellier/schenk': 'cellier/zet', 'garderobe/stuk/weg': 'garderobe/stuk',
    'garderobe/vakman/weg': 'garderobe/vakman', 'maison/staf/weg': 'maison/staf', 'maison/taak/klaar': 'maison/taak', 'maison/taak/weg': 'maison/taak',
    'mecenaat/gift/weg': 'mecenaat/gift', 'nalatenschap/doc/weg': 'nalatenschap/doc', 'nalatenschap/contact/weg': 'nalatenschap/contact',
    'nalatenschap/wens/weg': 'nalatenschap/wens', 'logboek/object/weg': 'logboek/object', 'cercle/club/weg': 'cercle/club',
    'hangar/toestel/weg': 'hangar/toestel', 'entourage/persoon/weg': 'entourage/persoon', 'attenties/relatie/weg': 'attenties/relatie',
    'table/weg': 'table/zet', 'reis/weg': 'reis/zet' })) zet(weg, async c => ({ id: await stuk[bron](c) }));
  zet('mecenaat/betaald', async c => ({ id: await stuk['mecenaat/gift'](c), betaald: true }));

  const onder = (pad, lijst, bron, sleutel, veld, lijf) => {
    zet(pad, async c => ({ ...lijf, [sleutel]: await stuk[bron](c), [veld]: naam() }));
    return async (c) => { const ouder = await stuk[bron](c); return { ouder, id: await nieuw(pad, lijst, veld, lijf)(c, { [sleutel]: ouder }) }; };
  };
  const gast = onder('table/gast', 'table', 'table/zet', 'eventId', 'naam', { tafel: 1 });
  zet('table/gast/zet', async c => { const g = await gast(c); return { eventId: g.ouder, gastId: g.id, dieet: 'notenallergie' }; });
  zet('table/gast/weg', async c => { const g = await gast(c); return { eventId: g.ouder, gastId: g.id }; });
  const gerecht = onder('table/menu', 'table', 'table/zet', 'eventId', 'gerecht', { gang: 'hoofd' });
  zet('table/menu/weg', async c => { const g = await gerecht(c); return { eventId: g.ouder, itemId: g.id }; });
  const verblijf = onder('reis/item', 'reisboek', 'reis/zet', 'reisId', 'naam', { lijst: 'verblijven', plaats: 'Ibiza', in: dag(30), uit: dag(35) });
  zet('reis/item/weg', async c => { const v = await verblijf(c); return { reisId: v.ouder, lijst: 'verblijven', itemId: v.id }; });
  const introducee = onder('cercle/gast', 'cercle', 'cercle/club', 'id', 'wie', {});
  zet('cercle/gast/terug', async c => { const g = await introducee(c); return { id: g.ouder, gastId: g.id }; });
  const paspoort = onder('entourage/doc', 'entourage', 'entourage/persoon', 'id', 'notitie', { soort: 'paspoort', nummer: 'PROEF', tot: dag(400) });
  zet('entourage/doc/weg', async c => { const d = await paspoort(c); return { id: d.ouder, docId: d.id }; });
  onder('logboek/regel', 'logboek', 'logboek/object', 'objectId', 'wat', { soort: 'onderhoud', datum: dag(0) });
  onder('attenties/gift', 'attenties', 'attenties/relatie', 'relatieId', 'wat', { datum: dag(0) });
  onder('hangar/vlucht', 'hangar', 'hangar/toestel', 'toestelId', 'notitie', { van: 'AMS', naar: 'IBZ', datum: dag(10) });
  zet('entourage/gezelschap', async c => ({ ids: [await stuk['entourage/persoon'](c)], datum: dag(30), tot: dag(35) }));
  return uit;
};
