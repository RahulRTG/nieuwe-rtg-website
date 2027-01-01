'use strict';

const { MACHTIGINGEN, DOELEN, NIET_GEBOUWD } = require('./machtigingen');
const { BUDGET } = require('./keuring');

/* Een leesbeeld van het bestaande publicatieproces. Geen nieuwe statusopslag:
   elke vervolgstap volgt uit de uitgever, de versies en de gemeten keuring. */
function uitgeversVervolg(uitgever, app) {
  const stap = (stand, eigenaar, tekst, versieId = null) => ({ stand, eigenaar, tekst, versieId });
  if (!uitgever || uitgever.status !== 'toegelaten') {
    return stap('toelating', 'RTG', 'RTG moet de uitgeversplek toelaten voordat je kunt inzenden.' +
      (uitgever && uitgever.reden ? ' Reden: ' + uitgever.reden : ''));
  }
  const versies = app.versies || [];
  const wacht = versies.find(v => v.status === 'wacht-op-mens');
  if (wacht) {
    const t = wacht.toegankelijk;
    if (!t || t.stand === 'niet-vast-te-stellen') return stap('keuring', 'RTG',
      'RTG moet de toegankelijkheid van deze inzending meten. De versie is nog niet goedgekeurd.', wacht.id);
    if (t.stand === 'blokkeert') return stap('herstellen', 'uitgever',
      'Bekijk de toegankelijkheidsbevindingen, verbeter je bundel en zend opnieuw in. Bespreek een onjuiste bevinding met RTG.', wacht.id);
    return stap('beoordeling', 'RTG',
      'De toegankelijkheidskeuring is in orde. Een andere bevoegde mens beoordeelt nu de inzending.', wacht.id);
  }
  const geweigerd = versies.find(v => v.status === 'geweigerd');
  const live = app.live;
  if (geweigerd && (!live || versies.indexOf(geweigerd) < versies.findIndex(v => v.id === live.id))) return stap('herstellen', 'uitgever',
    'Verwerk de afwijzingsreden en zend je bundel opnieuw in.' +
    (geweigerd.besluit && geweigerd.besluit.reden ? ' Reden: ' + geweigerd.besluit.reden : '') +
    (live ? ' De eerder gepubliceerde versie blijft beschikbaar.' : ''), geweigerd.id);
  if (live) return stap('onderhouden', 'uitgever',
    'Bekijk de gebruikstellingen en weigeringen, test je verbetering en zend een volgende versie in. Een update doorloopt opnieuw de keuring.');
  return stap(app.ingetrokken ? 'opnieuw-inzenden' : 'inzenden', 'uitgever', app.ingetrokken
    ? 'Onderzoek de reden van intrekken en bied je bundel opnieuw ter beoordeling aan. Ook dezelfde bundel krijgt een nieuwe keuring en een nieuw menselijk besluit.'
    : 'Test je bundel met de proefkeuring en zend een versie in.');
}

function maakUitgeverij({ S, norm, uitgever, publiekU, publiekV, versie }) {
  /* Wat de uitgever van zijn eigen kant ziet. Alleen zijn eigen apps: een
     uitgever is geen kantoor. */
  function mijnUitgeverij(org, opties) {
    const o = norm(org);
    if (opties && opties.overzicht === true) return { apps: Object.values(S.kijk().apps)
      .filter(a => a.org === o).map(a => ({ naam: a.naam, categorie: a.categorie })) };
    const u = uitgever(o);
    const apps = Object.values(S().apps).filter(a => a.org === o).map(a => ({
      sleutel: a.sleutel, naam: a.naam, categorie: a.categorie, at: a.at,
      werkRevisie: a.werkRevisie || (a.werk ? a.werk.revisie : 0),
      project: a.werk ? { revisie: a.werk.revisie, at: a.werk.at, publicatie: a.werk.manifest.publicatie } : null,
      live: a.live ? publiekV(versie(a.live)) : null, ingetrokken: a.ingetrokken || null,
      versies: Object.values(S().versies).filter(v => v.sleutel === a.sleutel).reverse()
        .sort((x, y) => y.at.localeCompare(x.at)).map(publiekV)
    }));
    for (const a of apps) a.vervolg = uitgeversVervolg(u, a);
    return { uitgever: u ? publiekU(u) : null, apps, budget: BUDGET,
      /* De doelen gaan mee, want een uitgever moet ze kunnen KIEZEN en niet
         opzoeken. Een gesloten lijst die je pas leert kennen door een afkeuring,
         is een gesloten lijst die vier inzendingen kost. */
      machtigingen: MACHTIGINGEN.map(m => ({ id: m.id, label: m.label, geeft: m.geeft, nooit: m.nooit, risico: m.risico,
        doelen: m.doelen.map(d => ({ id: d, uitleg: DOELEN[d] })) })),
      nietGebouwd: NIET_GEBOUWD };
  }

  return { mijnUitgeverij };
}

module.exports = { uitgeversVervolg, maakUitgeverij };
