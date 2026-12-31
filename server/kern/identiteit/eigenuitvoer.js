/* WAT EEN LID VOOR ZICHZELF BIJHOUDT, VOOR DE UITVOER (./gegevensuitvoer.js).

   Zijn medicijnen, stemming, noodkaart, dieet, maaltijden, oefeningen en metingen; zijn
   notities, gedachten, doelen en gewoonten; zijn boodschappenlijsten, de klussen thuis, zijn
   wekkers en zijn agenda; en wat hij schreef, oefende en leerde. Dat stond tot 22 december
   2026 niet in het bestand, en de lijst met wat ontbreekt noemde het ook niet.

   ZOALS HET BEWAARD IS: een scherm toont er vaak een stuk van ("de laatste dertig dagen").
   LEZEN SCHRIJFT NIET: wie iets nooit bijhield krijgt niets terug, en er ontstaat geen lade.

   EEN ANDER LID STAAT ER NIET BIJ. Een gedeelde lijst zegt met hoeveel anderen, een afspraak
   hoeveel genodigden; wie dat zijn, is van hen. */
'use strict';
// `klachtBeeld` (kern/ledenbalie-klacht.js): de klacht zoals het lid hem ziet, zonder wie besliste
module.exports = ({ opslag, klachtBeeld }) => function eigenAantekeningen(key) {
  const takken = opslag(), lijst = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
  const lade = (tak) => (takken[tak] && takken[tak][key]) || null;
  const rijen = (tak) => lijst(takken[tak]).filter((r) => r.key === key).map(({ key: vanHem, ...r }) => r);
  const bord = (tak) => lijst(takken[tak] && takken[tak]['lid:' + key]);
  const { schrijfsels, lijsten } = takken.leren || {};
  const { dossier, horizon } = takken.connect || {}, mijnHorizon = horizon && horizon[key];
  const les = takken.bijles && takken.bijles['lid:' + key], wekker = takken.klok && takken.klok['lid:' + key];
  return {
    medicijnen: lade('medicatie'), stemming: lade('gemoed'), noodkaart: lade('noodkaarten'),
    allergieenEnDieet: lade('zorgProfielen'), maaltijden: lade('voeding'), oefeningen: lade('training'),
    metingen: lade('dagmetingen'),
    notities: bord('notities').map(({ gedeeldMet, agendaId, ...n }) => ({ ...n, gedeeldMet: lijst(gedeeldMet).length })),
    gedachten: rijen('gedachten'), doelen: rijen('doelen'), gewoonten: rijen('gewoonten'),
    boodschappenlijsten: lade('mallLijsten'), klussenThuis: lade('woningOnderhoud'), wekkers: lijst(wekker && wekker.wekkers),
    geschreven: lijst(schrijfsels && schrijfsels[key]),
    overhoorlijsten: lijst(Object.values(lijsten || {})).filter((l) => l.van === key).map(({ van, ...l }) => l),
    bijles: lijst(les && les.beurten), leerdossier: lijst(dossier && dossier[key]),
    interesses: mijnHorizon ? mijnHorizon.onderwerpen || null : null,
    klachten: lijst(takken.balieKlachten).filter((k) => k.lidId != null && 'user-' + k.lidId === key).map((k) => klachtBeeld(k)),
    zendingen: lijst(Object.values(takken.vracht || {})).flat().filter((z) => z && z.ontvanger && z.ontvanger.key === key)
      .map((z) => ({ zending: z.ref, inhoud: z.inhoud, van: z.van, naar: z.naar, status: z.status, gekoppeld: z.ontvanger.at, weigering: z.weigering || null, schade: z.schade || [] })),
    agenda: bord('agendas').map(({ vanKey, bronId, deelnemers, ...i }) =>
      ({ ...i, doorEenAnderGestuurd: !!vanKey, genodigden: lijst(deelnemers).length }))
  };
};
