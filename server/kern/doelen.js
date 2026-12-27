/* De doelenmotor. Een doel is hier vier dingen: waar je begon, waar je heen
   wilt, wanneer, en waarom. De rest wordt UITGEREKEND en niet opgeslagen.

   Dat laatste is de hele truc. Mijlpalen die als lijstje vastliggen, lopen uit
   de pas zodra het leven anders loopt -- en dan moet er een "programma
   aanpassen"-knop bij, die iemand vergeet in te drukken, waarna het lijstje
   liegt. Hier worden de mijlpalen elke keer opnieuw afgeleid uit waar je NU
   staat en hoeveel tijd er nog is. Een gemiste week is dan geen mislukking en
   ook geen ingreep: het pad dat overblijft is gewoon een ander pad.

   Wat deze motor NIET doet, en dat is met opzet: hij geeft geen trainings- of
   voedingsadvies. Hij rekent een pad uit tussen twee getallen die het lid zelf
   heeft gekozen. Wat je moet DOEN om er te komen is werk voor een mens of voor
   een laag die er nog niet is (zie docs/life.md, de drie niveaus).

   Elke meting draagt haar herkomst; welke er bestaan en welke er beschikbaar
   zijn staat in ./herkomst.js, en daar alleen. Een meting zonder herkomst is
   later niet meer te onderscheiden van een gemeten of afgeleide waarde, en dan
   is het te laat. */

const { magHerkomst, BESCHIKBAAR } = require('./herkomst');
const klok = require('../lib/klok');
const { dagVan, standVan, mijlpalenVoor, planVan } = require('./doelen-plan');

const MAX_DOELEN = 12;                // per lid; een doelenlijst die niet past, wordt genegeerd
const MAX_METINGEN = 400;

module.exports = ({ db, save, crypto, schoon }) => {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/doelen', bezit: { doelen: 'lijst' } });
  const lijst = () => eigen.bak('doelen');
  const mijne = key => lijst().filter(d => d.key === key && d.status !== 'weg');
  const getal = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
  const datum = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null;

  function doelenVan(key, nu = klok.datum()) {
    return { ok: true, doelen: mijne(key).map(d => planVan(d, nu)), bronnen: BESCHIKBAAR };
  }

  function maakPersoonlijkDoel(key, body, nu = klok.datum()) {
    if (mijne(key).length >= MAX_DOELEN) {
      return { status: 409, error: 'U heeft al ' + MAX_DOELEN + ' doelen lopen. Rond er een af of stop er een.' };
    }
    const titel = schoon(body.titel, 90);
    const reden = schoon(body.reden, 300);
    const eenheid = schoon(body.eenheid, 20);
    const van = getal(body.nulmeting), naar = getal(body.streef);
    const op = datum(body.streefOp);
    if (!titel) return { status: 400, error: 'Waar gaat dit doel over?' };
    /* De reden is verplicht, en dat is een keuze. Een doel zonder waarom is
       het eerste dat sneuvelt in een drukke week; het staat er dus voor uzelf,
       niet voor ons. */
    if (!reden) return { status: 400, error: 'Waarom wilt u dit? Dat helpt u meer dan het getal.' };
    if (van === null || naar === null) return { status: 400, error: 'Vul in waar u nu staat en waar u heen wilt.' };
    if (van === naar) return { status: 400, error: 'Uw beginpunt en uw doel zijn hetzelfde; dan valt er niets te lopen.' };
    if (!eenheid) return { status: 400, error: 'Waarin meet u dit? (km, kilo, uur, keer per week...)' };
    if (!op) return { status: 400, error: 'Wanneer wilt u er zijn?' };
    if (op <= dagVan(nu)) return { status: 400, error: 'Kies een streefdatum in de toekomst.' };

    const doel = {
      id: crypto.randomBytes(4).toString('hex'), key, titel, reden, eenheid,
      nulmeting: { waarde: van, op: dagVan(nu) },
      streef: { waarde: naar, op },
      metingen: [], status: 'loopt', gemaakt: new Date(nu).toISOString()
    };
    lijst().push(doel); save();
    return { ok: true, doel: planVan(doel, nu) };
  }

  function doelMeet(key, body, nu = klok.datum()) {
    const doel = mijne(key).find(d => d.id === String(body.id || ''));
    if (!doel) return { status: 404, error: 'Dit doel staat niet op uw naam.' };
    const waarde = getal(body.waarde);
    if (waarde === null) return { status: 400, error: 'Wat is de meting?' };
    /* De herkomst komt uit de DEUR en niet uit het verzoek. Deze route is de
       deur waardoor het lid zelf iets invult, dus staat er 'zelf' -- ook als er
       iets anders wordt meegestuurd. Toen 'apparaat' een beschikbare herkomst
       werd (kern/toestellen.js), zou body.bron lezen betekenen dat een lid zijn
       eigen schatting als apparaatmeting kan boeken. */
    const bron = 'zelf';
    if (!magHerkomst(bron)) return { status: 500, error: 'De eigen invoer is geen geldige herkomst meer.' };
    const op = datum(body.op) || dagVan(nu);
    if (op > dagVan(nu)) return { status: 400, error: 'Een meting van morgen bestaat nog niet.' };
    doel.metingen.push({ waarde, op, bron, at: new Date(nu).toISOString() });
    doel.metingen.sort((a, b) => a.op.localeCompare(b.op));
    if (doel.metingen.length > MAX_METINGEN) doel.metingen = doel.metingen.slice(-MAX_METINGEN);
    save();
    return { ok: true, doel: planVan(doel, nu) };
  }

  /* De streefdatum verzetten. Dit is de nette uitweg als het leven anders liep,
     en er hoort geen oordeel bij: het pad wordt opnieuw uitgerekend vanaf waar
     u nu staat, niet vanaf het begin. */
  function doelVerzet(key, body, nu = klok.datum()) {
    const doel = mijne(key).find(d => d.id === String(body.id || ''));
    if (!doel) return { status: 404, error: 'Dit doel staat niet op uw naam.' };
    const op = datum(body.streefOp);
    if (!op) return { status: 400, error: 'Naar welke datum?' };
    if (op <= dagVan(nu)) return { status: 400, error: 'Kies een datum in de toekomst.' };
    doel.streef.op = op; save();
    return { ok: true, doel: planVan(doel, nu) };
  }

  function doelStop(key, body) {
    const doel = mijne(key).find(d => d.id === String(body.id || ''));
    if (!doel) return { status: 404, error: 'Dit doel staat niet op uw naam.' };
    doel.status = 'weg'; save();
    return { ok: true, gestopt: doel.titel };
  }

  /* Voor "verwijder mijn gegevens" (kern/vergeten/eigenladen.js). Ook wat hij eerder stopte:
     zo'n doel blijft met status 'weg' staan, met de reden die hij opschreef. */
  const doelenVergeet = key => eigen.ruim('doelen', d => d.key === key);

  return { doelenVan, doelMaak: maakPersoonlijkDoel, doelMeet, doelVerzet, doelStop, doelenVergeet };
};

module.exports.planVan = planVan;
module.exports.mijlpalenVoor = mijlpalenVoor;
module.exports.standVan = standVan;
