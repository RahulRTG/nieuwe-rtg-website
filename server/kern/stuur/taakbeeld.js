/* HET TAAKBEELD -- wat de Edge laat zien van een beurt van Rahul aan het stuur:
   wat hij begreep, wat hij voorstelt, wat geblokkeerd is, wat een mens moet
   bevestigen en wat er WERKELIJK is gebeurd (EDGE.md par. 14.4, stap 2).

   EEN MODEL MAG HIER GEEN STAND VERZINNEN, en dat is de hele reden van dit
   bestand. Elke stand komt uit een van twee serverbronnen:

     het gewogen plan   ./plan.js -- per stap het oordeel van beleidVoor(), LIVE;
                        verboden is GEBLOKKEERD met de reden, voorstel vraagt een
                        mens. Wat het MODEL aanleverde (het doel, de bedoelde
                        uitkomst per stap) staat er met `herkomst: 'model'` bij
                        en draagt nooit een stand.
     de aanroepen       wat stuurRoep werkelijk teruggaf (./lusstap.js), met
                        het servergekozen beleidsniveau. Lezen is GELEZEN;
                        een bekende, verwerkte mutatie is UITGEVOERD. HTTP 202 blijft
                        ONBEVESTIGD: aanvaarding is nog geen voltooiing. Zonder
                        bekende betekenis is de uitkomst ONBEVESTIGD. Een
                        goedkeuring wacht op een mens; fouten zijn geweigerd.
                        Het plan zelf is NOOIT een uitvoering.

   DAT LAATSTE WAS EEN ECHT GEBREK. De route zette `gedaan` op "er is een actie
   met een status onder de 400", en het gewogen plan staat in die lijst met 200.
   Een plan dat niets had aangeraakt, liet de app dus "Rahul heeft het geregeld"
   zeggen. `uitgevoerd` hieronder is de enige bron voor `gedaan`.

   DE STANDEN ZIJN DIE VAN shared/edge/actiestaat.js (GEBLOKKEERD, BESCHIKBAAR)
   plus uitkomsten die alleen na een aanroep bestaan. UITGEVOERD beschrijft
   een verwerkte mutatie, geen bewijs van externe acceptatie of levering.
   Er komt geen standmachine bij: een stap verandert hier niet van stand, het
   beeld wordt per beurt opnieuw uit de bronnen afgeleid. */
'use strict';
/* De trede komt uit de schaal van het beleid en wordt niet overgetypt. */
const { NIVEAUS } = require('./beleid');
const { uitkomsten } = require('./bon');
const { vooruitblikVanPlan, vooruitblikVanStap } = require('./taakbeeld-vooruitblik');

const MAX_TEKST = 200;
const INTREK = '/api/member/voorstel/intrek';

/* WAT EEN MENS LEEST, NAAST WAT HET SYSTEEM BESLOOT. `waarom` blijft de reden
   van het beleid of het plafond, woordelijk -- dat is diagnose, en hij reist in
   het antwoord mee voor wie het nakijkt. `voorMens` is dezelfde grens in de
   woorden van een lid: "staat niet op de expliciete AI-allowlist" zegt een lid
   niets, maar betekent dat Rahul dit niet voor hem doet. Er wordt geen grens
   verzacht: elke vertaling zegt wat er NIET gebeurt. */
const VOOR_MENS = Object.freeze({
  plafond: 'Dit kan ik voor u voorbereiden, maar niet zelf indienen of uitvoeren.',
  beleid: 'Dit kan Rahul niet voor u doen; u kunt het zelf in de app.',
  anders: 'Dit kan nu niet.'
});

function tekst(x) {
  return String(x == null ? '' : x).replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEKST);
}

/* `plafond` is de grendel van DEZE vraag (./plafond.js): wat de vraagbalk met
   `tonen` stelt, mag geen voorstel klaarzetten. Een stap die het beleid kent
   maar die de grendel tegenhoudt, is voor deze vraag geblokkeerd -- anders
   toont de Edge "beschikbaar" waar de server bij `doe` zou weigeren. */
// Een route kan meerdere objecten of planstappen bedienen. Zonder vertrouwde
// stapbinding blijven planstatus en werkelijke aanroepen afzonderlijk.
function planBeeld(plan, plafond) {
  if (!plan) return null;
  const vooruitblik = vooruitblikVanPlan(plan);
  const stappen = (plan.stappen || []).map((s) => {
    const boven = s.niveau !== NIVEAUS.verboden && plafond && typeof plafond.mag === 'function' && !plafond.mag(s.capability);
    if (boven) s = Object.assign({}, s, { bezwaar: 'deze vraag mag alleen ' + (plafond.trede || 'tonen') + '; dit klaarzetten vraagt een ruimer plafond' });
    const geblokkeerd = s.niveau === NIVEAUS.verboden || !!s.bezwaar;
    const soort = boven ? 'plafond' : s.niveau === NIVEAUS.verboden ? 'beleid' : 'anders';
    const stapVooruit = vooruitblik ? vooruitblikVanStap(s, plan) : null;
    return Object.assign({
      id: tekst(s.id), capability: tekst(s.capability),
      uitkomst: { tekst: tekst(s.uitkomst), herkomst: 'model' },
      staat: geblokkeerd ? 'GEBLOKKEERD' : 'BESCHIKBAAR',
      waarom: geblokkeerd ? tekst(s.bezwaar || s.waarom || 'deze capability bestaat niet voor deze rol') : null,
      voorMens: geblokkeerd ? VOOR_MENS[soort] : null,
      bevestiging: !geblokkeerd && s.bevestigingNodig ? 'mens' : null
    }, stapVooruit ? { vooruitblik: stapVooruit } : {});
  });
  return Object.assign({
    doel: { tekst: tekst(plan.doel), herkomst: 'model' },
    uitvoerbaar: !!plan.uitvoerbaar,
    samenvatting: tekst(plan.samenvatting),
    bezwaren: (plan.bezwaren || []).map((b) => tekst(b.reden)).filter(Boolean),
    nietUitvoerbaarVoorMens: plan.uitvoerbaar ? null : 'Zo kan dit plan niet in zijn geheel; de geblokkeerde stappen hieronder zeggen waarom.',
    stappen
  }, vooruitblik ? { vooruitblik } : {});
}

/* `acties` is wat de stuurlus teruggaf; het laatste gewogen plan erin wordt
   getoond. `vraag` en `sch` zijn wat Rahul begreep: de vraag van de mens en wat
   kern/stuur/menscontext-opzoek.js van het scherm maakte. Voor de mens telt het
   ONDERWERP (welk object, als de vraag er over gaat); de technische schermregel
   gaat alleen mee als diagnose. `concept` is een voorbereiding die een domein
   herkende (bijvoorbeeld een reiswens) en die nergens is ingediend. */
function aanroepUitkomsten(acties) {
  return (acties || []).filter(a => a && (!a.gevraagd || a.geweigerd))
    .flatMap(a => [...uitkomsten([a]).values()]);
}

function taakBeeld({ vraag, sch, acties, plafond, concept }) {
  const plannen = (acties || []).filter((a) => a && a.pad === 'plan' && a.plan);
  const plan = planBeeld(plannen.length ? plannen[plannen.length - 1].plan : null, plafond);
  const lijst = aanroepUitkomsten(acties);
  const uitgevoerd = lijst.filter((u) => u.uitkomst === 'UITGEVOERD');
  const gelezen = lijst.filter((u) => u.uitkomst === 'GELEZEN');
  const onbevestigd = lijst.filter((u) => u.uitkomst === 'ONBEVESTIGD');
  return {
    begrepen: { vraag: tekst(vraag), onderwerp: sch && sch.onderwerp ? tekst(sch.onderwerp) : null,
      relatie: (sch && sch.relatie) || null },
    diagnose: { scherm: sch && sch.scherm ? tekst(sch.scherm.regel) : null, relatieReden: (sch && sch.reden) || null },
    concept: concept || null,
    plan,
    uitgevoerd,
    gelezen,
    onbevestigd,
    wachtOpBevestiging: lijst.filter((u) => u.uitkomst === 'WACHT').map((u) => u.pad),
    geweigerd: lijst.filter((u) => u.uitkomst === 'GEWEIGERD').map((u) => u.pad),
    grens: uitgevoerd.length
      ? 'De gemarkeerde handelingen zijn verwerkt. Dat bevestigt nog geen boeking, betaling of levering.'
      : onbevestigd.length ? 'Een of meer uitkomsten zijn nog niet bevestigd.'
      : gelezen.length ? 'De informatie is opgehaald. Er is niets gewijzigd, ingediend, geboekt of betaald.'
      : concept ? 'Er is niets ingediend, geboekt of betaald. Dit is een voorbereiding.'
      : 'Er is niets uitgevoerd. Wat hier staat is een voorstel van Rahul, gewogen door RTG.'
  };
}

/* Een modelafsluiting is geen uitvoeringsbewijs. Open uitkomsten uit dezelfde
   projectie als de actiekaarten gaan vóór vrije tekst, ook bij een deels
   geslaagde opdracht. Geen analyse van modeltaal of tweede statusschaal. */
function eindtekst(tekst, acties) {
  // Een vraag om verduidelijking is nog geen domeinaanroep. Behoud daar de
  // concrete vraag; een herkomstweigering blijft wel een blokkade.
  // Hetzelfde pad kan verschillende objecten bedienen. Een latere 200 is
  // geen herstelbewijs voor een eerdere fout: beoordeel iedere aanroep.
  /* Twee voorstellen open en een lid zegt "laat maar": de poort koos niet (409).
     Dat is een vraag en geen mislukking; de vraag komt van de server. */
  const rij = (acties || []).filter(a => a && !(a.pad === INTREK && a.status === 409));
  const kies = rij.length < (acties || []).filter(Boolean).length;
  const uit = aanroepUitkomsten(rij);
  const open = [];
  if (kies) open.push('Er staan meerdere voorstellen open; er is niets vervallen. Welk voorstel moet ik laten vervallen?');
  if (uit.some(u => u.uitkomst === 'ONBEVESTIGD'))
    open.push('Een of meer uitkomsten zijn nog niet bevestigd. Controleer de bron voordat u opnieuw probeert.');
  if (uit.some(u => u.uitkomst === 'WACHT'))
    open.push('Er staan voorstellen klaar die uw bevestiging nodig hebben.');
  if (uit.some(u => u.uitkomst === 'GEWEIGERD'))
    open.push('Een of meer handelingen zijn geweigerd of mislukt.');
  if (kies && open.length === 1) return open[0];
  if (open.length) return 'Niet alles afgerond. ' + open.join(' ') + ' Bekijk de afzonderlijke uitkomsten.';
  if (tekst) return tekst;
  if (uit.some(u => u.uitkomst === 'UITGEVOERD')) return 'De handeling is verwerkt.';
  return uit.some(u => u.uitkomst === 'GELEZEN') ? 'De informatie is opgehaald.' : '';
}

module.exports = { taakBeeld, uitkomsten, eindtekst, VOOR_MENS, zonderPlan: require('./taakbeeld-vooruitblik').zonderPlan };
