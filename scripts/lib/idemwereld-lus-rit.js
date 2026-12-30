/* De rit van aanvraag tot geld terug (server/routes/mobiliteit/ritgeld.js): elke
   meting een VERSE rit bij de taxizaak MKKX. De papieren van het voertuig zijn het
   demogegeven dat de vervoerder zelf invult; RTG keurt ze niet en de proef doet
   niet alsof. */
'use strict';
const { keten, eens, moet } = require('./idemlus');
const TAXI = 'zaak:MKKX';
const VAN = { lat: 38.908, lng: 1.432, label: 'Marina Botafoch' };
const STAPPEN = ['onderweg', 'aangekomen', 'ingestapt', 'rijdt', 'voltooid'];
const PAPIEREN = { kenteken: '2099-01-01', verzekering: '2099-01-01', apk: '2099-01-01',
  taxivergunning: '2099-01-01', boordcomputer: '2099-01-01' };

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  // elke rit een eigen wagen: wie nog rijdt, is niet inzetbaar voor de volgende
  const wagen = ({ doe }) => doe(TAXI, '/api/supplier/mob/voertuig',
    { categorie: 'taxi', naam: 'Proefwagen', loc: { lat: 38.909, lng: 1.433 }, papieren: PAPIEREN });
  async function rit(c, wie, extra) {
    await wagen(c);
    const d = await c.doe(wie, '/api/mob/vraag', { ritsoort: 'direct', categorie: 'taxi', van: VAN,
      naar: { zaak: 'HOSHI' }, stad: 'Ibiza', vervoerder: 'MKKX', ...extra });
    moet(d.opdracht && d.opdracht.ref, 'de ref van de rit');
    return d.opdracht;
  }
  const wijsToe = (c, ref) => c.doe(TAXI, '/api/supplier/mob/toewijzen', { ref });
  async function rijd(c, ref, tot = 'voltooid') {
    await wijsToe(c, ref);
    for (const status of STAPPEN) {
      await c.doe(TAXI, '/api/staff/mob/status', { ref, status });
      if (status === tot) break;
    }
  }
  const saldo = ({ doe, w }) => eens(w, 'ritsaldo', () => doe('proefklant', '/api/pay/oplaad', { centen: 90000 }));
  async function gereden(c) {
    const o = await rit(c, 'proefklant');
    await rijd(c, o.ref);
    const na = ((await c.doe('proefklant', '/api/mob/mijn')).ritten || []).find(r => r.ref === o.ref);
    return { ref: o.ref, centen: moet(na && na.prijs, 'de prijs van de gereden rit') };
  }
  // een zakenrit: de medewerker van KIKUNOI rijdt, zijn werkgever betaalt
  async function zakenrit(c) {
    const o = await rit(c, 'proefwerker', { namensOrganisatie: 'KIKUNOI', betaler: 'organisatie' });
    await rijd(c, o.ref);
  }
  return {
    '/api/mob/annuleer': maak(async c => ({ als: 'proefklant', ref: (await rit(c, 'proefklant')).ref })),
    '/api/mob/betaal': maak(async c => { await saldo(c); return { als: 'proefklant', ...(await gereden(c)) }; }),
    '/api/supplier/mob/zegaf': maak(async c => ({ ref: (await rit(c, 'proefklant')).ref, reden: 'Wagen stuk' })),
    '/api/supplier/mob/toewijzen': maak(async c => ({ ref: (await rit(c, 'proefklant')).ref })),
    '/api/supplier/mob/terugbetaal': maak(async c => {
      await saldo(c);
      const g = await gereden(c);
      await c.doe('proefklant', '/api/mob/betaal', g);
      return { ref: g.ref, reden: 'Te laat gekomen' };
    }),
    '/api/supplier/mob/rekening/factuur': maak(async c => {
      await zakenrit(c);
      const open = ((await c.doe(TAXI, '/api/supplier/mob/rekening')).open || []).find(x => x.organisatie === 'KIKUNOI');
      return { organisatie: 'KIKUNOI', maand: moet(open && open.maand, 'een open maand van KIKUNOI') };
    }),
    /* De kosten op nul: met een bedrag vraagt elke volgende rit eerst om een akkoord, en
       dan zou deze meting de ritten na haar veranderen. */
    '/api/supplier/mob/ritkosten': maak(async () => ({ als: TAXI, zet: true, annuleren: '0', noshow: '0', termijnMin: 60 })),
    '/api/staff/mob/status': maak(async c => { const o = await rit(c, 'proefklant'); await wijsToe(c, o.ref); return { ref: o.ref, status: 'onderweg' }; }),
    '/api/staff/mob/positie': maak(async c => { const o = await rit(c, 'proefklant'); await rijd(c, o.ref, 'onderweg'); return { ref: o.ref, lat: 38.907, lng: 1.431 }; }),
    '/api/supplier/mob/voertuig': maak(async () => ({ strikt: true, categorie: 'taxi', naam: 'Proefwagen ' + versSleutel('w').slice(-5), papieren: PAPIEREN }))
  };
};
