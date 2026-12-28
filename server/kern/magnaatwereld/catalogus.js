/* Leidt uitsluitend de speelvorm en bestaande OS-ingang af uit het functieregister. */
'use strict';
module.exports = ({ alleFuncties }) => {
  function spelvormVan(f) {
    const bron = [f.id, f.naam, f.categorie, ...(f.paden || [])].join(' ').toLowerCase();
    if (/foundation|school|leren|werk-rtf|fonds/.test(bron)) return 'impact';
    if (/betaal|pay|bank|verific|paspoort|webauthn|finance|factuur|kassa|pos/.test(bron)) return 'controle';
    if (/salon|sociaal|social|dm|chat|contact|meld|bericht/.test(bron)) return 'gesprek';
    if (/ticket|reis|rit|route|ov|onderweg|kamer|hotel|event/.test(bron)) return 'planning';
    if (/supplier|staff|personeel|backoffice|kantoor|contract|verhuur/.test(bron)) return 'operatie';
    return 'puzzel';
  }

  function trainingsrisicoVan(f) {
    const bron = [f.id, f.naam, f.categorie, ...(f.paden || [])].join(' ').toLowerCase();
    if (/betaal|pay|bank|verific|paspoort|webauthn|identiteit|kluis|office|boardroom|techniek|pos|finance/.test(bron)) return 'rood';
    if (/dm|chat|salon|sociaal|social|contact|personeel|staff|sollicit|partner/.test(bron)) return 'geel';
    return 'groen';
  }

  /* De echte plek in het RTG OS waar deze functie wordt bediend. Het doel is
     bewust een OS-sleutel, geen losse verzonnen game-app: de browserlaag kan
     daardoor exact controleren dat de speler het juiste bestaande scherm
     opende. Alles draait in app.html?magnaat=1, waar de API uit staat en de
     bestaande synthetische demo-dossiers worden gebruikt. */
  function softwareVan(f) {
    const bron = [f.id, f.naam, f.categorie, ...(f.paden || [])].join(' ').toLowerCase();
    if (/member-dm|bericht|chat/.test(bron)) return { sleutel: 'link:berichten', naam: 'Berichten' };
    if (/member-snaps|snaps/.test(bron)) return { sleutel: 'os:snaps', naam: 'Snaps' };
    if (/webauthn|passkey/.test(bron)) return { sleutel: 'link:passkeys', naam: 'Passkeys' };
    if (/foundation|werk-rtf|school/.test(bron)) return { sleutel: 'os:rtf', naam: 'RTFoundation' };
    if (/betalen|pay|bank|finance|factuur|wbw/.test(bron)) return { sleutel: 'tab:betalen', naam: 'RTG Pay' };
    if (/salon|sociaal|social|connect|ontmoet|vonk/.test(bron)) return { sleutel: 'tab:salon', naam: 'De Salon' };
    if (/ticket|reis|rit|route|ov|onderweg|charter|kamer|hotel|rooms/.test(bron)) return { sleutel: 'tab:reizen', naam: 'Reizen' };
    if (/bestel|retail|groothandel|pos|verhuur/.test(bron)) return { sleutel: 'tab:bestellen', naam: 'Bestellen' };
    if (/member-werk|supplier|staff|personeel|contract|office|kantoor|stuur/.test(bron)) return { sleutel: 'os:werk', naam: 'Werk' };
    if (/spellen/.test(bron)) return { sleutel: 'link:spelen', naam: 'Spelen' };
    if (/podium/.test(bron)) return { sleutel: 'link:podium', naam: 'Podium' };
    if (/theater/.test(bron)) return { sleutel: 'link:theater', naam: 'Theater' };
    if (/clips/.test(bron)) return { sleutel: 'link:clips', naam: 'Clips' };
    if (/flits/.test(bron)) return { sleutel: 'link:flits', naam: 'Flits' };
    if (/oog/.test(bron)) return { sleutel: 'link:camera', naam: 'Camera' };
    if (/ghost/.test(bron)) return { sleutel: 'tab:reizen', naam: 'Reizen' };
    return { sleutel: 'tab:ai', naam: 'Rahul' };
  }

  function capability(f) {
    const spelvorm = spelvormVan(f);
    const software = softwareVan(f);
    return {
      id: f.id,
      naam: f.naam,
      categorie: f.categorie,
      uitleg: f.uitleg,
      doelgroepen: (f.doelgroepen || []).slice(),
      apparaten: ['computer', 'pda'],
      voorkeur: spelvorm === 'gesprek' || spelvorm === 'planning' ? 'pda' : 'computer',
      spelvorm,
      software: { sleutel: software.sleutel, naam: software.naam, route: '/apps/app.html?pas=business&magnaat=1' },
      veiligheidsniveau: trainingsrisicoVan(f),
      omgeving: 'trainingskopie',
      echteActie: false
    };
  }

  const catalogus = alleFuncties.map(capability);
  const opId = { __proto__: null, ...Object.fromEntries(catalogus.map(c => [c.id, c])) };

  return { catalogus, opId };
};
