/* EEN GEREEDSCHAPSAANROEP VAN DE STUURLUS -- plan, kaart of doe, precies een.

   Afgesplitst uit ./lus.js toen dat door de 10 KB van keuringsregel 13 ging. De
   naad is echt en niet cosmetisch: lus.js houdt de LUS (budget, deeltaken,
   synthese, de klok naar het model), en dit bestand doet EEN aanroep. Dat zijn
   twee dingen die om verschillende redenen schuiven -- de lus als de
   taakverdeling verandert, deze stap als er een gereedschap of een poort bij
   komt. Zelfde naad als ./luscontext.js.

   DE POORT STAAT HIER EN NIET ALLEEN BIJ DE KAART, en dat is de reden dat dit
   bestand bestaat. De kaart wordt bij stap n opgehaald en `doe` gebeurt bij stap
   n+3: het model heeft de bredere lijst dan allang gezien. Alleen de LIJST
   versmallen sluit dus niets -- het model kan een pad noemen dat er bij het
   ophalen nog in stond. De herkomstpoort hangt daarom VOOR de aanroep, en zij
   velt hetzelfde oordeel als de kaart doordat allebei `magMetHerkomst` gebruiken.

   DE VOLGORDE IS DE HELE BEVEILIGING. Het melden van een toolantwoord gebeurt NA
   de aanroep en VOOR het antwoord in `messages` belandt. Zou het erna gebeuren,
   dan is de eerste besmette beurt gratis: het model heeft de onvertrouwde tekst
   dan al gezien terwijl de lijst nog ongewijzigd was. */
'use strict';

const { magDoen } = require('../rahul/twijfel');
const { resolveer } = require('./resolver');
const { woordenUit } = require('./resolver-woorden');
const planStap = require('./lusstap-plan');
const { beleidVoor, NIVEAUS } = require('./beleid');
const { routeUitkomst } = require('./bon');

/* De herkomstpoort en zijn schaduwtelling staan in ./lusstap-herkomst.js: een
   beveiligingspoort met een eigen meting is iets anders dan het uitvoeren van
   een gereedschap, en dit bestand ging door de omvangband. */
const maakHerkomstpoort = require('./lusstap-herkomst');

module.exports = function maakLusstap({ stuurRoep, filter, vuil, spoor }) {

  const { herkomstpoort, schaduw, AFDWINGEN } = maakHerkomstpoort({ filter, vuil });

  async function voerUit(req, t, { wereld, kaartVraag, paden, acties, ctxWoorden }) {
    if (!t || !['plan', 'kaart', 'doe'].includes(t.name))
      return { ok: false, reden: 'ONBEKEND_GEREEDSCHAP',
        uitleg: 'Dit gereedschap bestaat niet. Er is niets aangeroepen.' };
    if (t.name === 'plan') {
      /* Wegen, niet doen -- de hele tak woont in ./lusstap-plan.js. */
      return planStap(t, { wereld, acties, spoor, paden });
    }

    if (t.name === 'kaart') {
      const zoek = t.input ? t.input.zoek : undefined;
      if (zoek !== undefined && (typeof zoek !== 'string' || !zoek.trim() || zoek.length > 200 || t.input.alles))
        return { ok: false, reden: 'ONGELDIGE_ZOEKVRAAG', uitleg: 'Gebruik een zoekvraag van 1 tot 200 tekens, zonder alles=true.' };
      const toegestaan = paden();
      const uit = (t.input && t.input.alles)
        ? { paden: toegestaan, versmald: false, reden: 'De volledige lijst voor deze rol, op verzoek.' }
        : resolveer(zoek === undefined ? kaartVraag : zoek, toegestaan);
      /* HEEFT DE CONTEXT ECHT MEEGEWOGEN? CONTEXT_SANITIZED zegt alleen dat er
         iets gesaneerd is; dit zegt of een van die woorden ook werkelijk een
         pad heeft geraakt. `ctxWoorden` draagt al alleen wat de context BOVEN
         de vraag toevoegt (./lus.js), dus een treffer hier komt niet uit de
         zin van de mens zelf. Vraagt hij om de volledige lijst, dan is er
         niets gewogen -- dat is `false` en geen stilte. */
      const ctxw = new Set(woordenUit((ctxWoorden || []).join(' ')));
      const ctxRaak = (uit.raakvlak || []).filter((w) => ctxw.has(w));
      spoor && spoor.mark('INTENT_RESOLVED', 'PASS',
        { versmald: !!uit.versmald, paden: (uit.paden || []).length,
          contextWoorden: ctxw.size, contextGebruikt: ctxRaak.length > 0, contextRaak: ctxRaak });
      /* WAT ER DOOR EEN BEVEILIGINGSSTAND WEGVIEL, ZEGT DE KAART ERBIJ. Zonder
         deze regel denkt het model dat die vermogens niet BESTAAN, en zegt het
         "dat kan ik niet" in plaats van "dat kan nu niet, omdat". EXECUTIE.md
         blok 0. */
      const iso = toegestaan.isolatie;
      if (iso && iso.actief && iso.weggevallen.length) {
        uit.beveiligingsstand = {
          weggevallen: iso.weggevallen.length,
          uitleg: iso.uitleg,
          zegTegenDeGebruiker: 'Er staat een beveiligingsstand aan. Zeg WAT er nu niet kan en ' +
            'WAARDOOR; doe niet alsof die mogelijkheid niet bestaat.'
        };
      }
      /* DE PRIJS VAN DE HERKOMSTPOORT, in de schaduw gemeten. Hij staat op de
         kaart en niet in een logregel: wie besluit of de vlag omgaat, hoort het
         getal te zien op het scherm waar hij kijkt. */
      if (schaduw.gewogen) {
        uit.herkomstSchaduw = { gewogen: schaduw.gewogen, zouSluiten: schaduw.zouSluiten,
          voorbeelden: schaduw.paden.slice(0, 8), afdwingen: AFDWINGEN(wereld),
          wat: 'wat de herkomstpoort zou hebben gesloten; hij telt en houdt niets tegen ' +
            'zolang deze wereld niet in RTG_HERKOMST_AFDWINGEN staat' };
      }
      return uit;
    }

    /* De twijfelpoort staat VOOR de aanroep. Zonder expliciete zekerheid gebeurt
       er niets en krijgt het model te horen dat het eerst moet vragen. Dit is
       bewust een harde poort en geen regel die het model mag afwegen: bij twijfel
       is de neiging om toch maar iets te doen nu juist het probleem. */
    const poort = magDoen(t.input || {});
    if (!poort.ok) {
      acties.push({ pad: (t.input || {}).pad, status: 0, gevraagd: true });
      return poort;
    }
    const pad = String((t.input || {}).pad || '');

    // De kaart versmalt ook op het plafond van deze vraag en de actuele
    // isolatiestand. Een eerdere kaart of modelkeuze is geen blijvend recht.
    if (!paden().includes(pad)) {
      acties.push({ pad, status: 403, geweigerd: 'BUITEN_WERKVELD' });
      return { status: 403, error: 'Deze handeling is nu niet beschikbaar binnen deze opdracht.',
        geweigerd: 'BUITEN_WERKVELD' };
    }

    /* DE HERKOMSTPOORT, voor de aanroep en niet erna. */
    const h = herkomstpoort(pad, wereld);
    if (!h.mag) {
      acties.push({ pad, status: 0, gevraagd: true, geweigerd: 'HERKOMST' });
      return { ok: false, reden: 'HERKOMST', pad,
        uitleg: (h.oordeel && h.oordeel.uitleg) ||
          'onvertrouwde inhoud heeft aan dit gesprek bijgedragen; dit pad raakt een effect dat ' +
          'daarmee dichtgaat',
        zegTegenDeGebruiker: 'Zeg dat dit nu niet kan OMDAT er inhoud van buiten in dit gesprek zit, ' +
          'en niet dat de mogelijkheid niet bestaat.' };
    }

    spoor && spoor.mark('CAPABILITY_SELECTED', 'PASS', { pad });
    // Leg de betekenis vóór de aanroep vast uit het serverbeleid. Modelbody
    // en antwoordinhoud mogen een leesroute nooit tot een mutatie promoveren.
    const niveau = beleidVoor(pad, wereld).niveau;
    const uit = await stuurRoep(req, pad, (t.input || {}).body, { wereld });
    /* EXECUTED: een geslaagd routeantwoord is PASS; een voorstel, een
       lopende verwerking of een fout blijft NOT_RUN. Hier stond `bevestigNodig ? NOT_RUN : PASS`,
       en daarmee las een GEWEIGERDE aanroep -- 403, 409, 503 -- als een
       uitgevoerde. Zonder status is het NOT_RUN: een uitvoering claimen die we
       niet kunnen zien, is de valse nul andersom. Zie MENS.md par. 3e. */
    const st = uit && typeof uit.status === 'number' ? uit.status : null;
    const voorstel = !!(uit && uit.bevestigNodig);
    const resultaat = routeUitkomst(uit || {});
    const gelukt = resultaat.gelukt;
    spoor && spoor.mark('EXECUTED', gelukt ? 'PASS' : 'NOT_RUN',
      { status: st === null ? undefined : st, voorstel: voorstel || undefined,
        geweigerd: (!gelukt && !voorstel && !resultaat.inBehandeling) || undefined,
        inBehandeling: resultaat.inBehandeling || undefined,
        statusOnbekend: st === null || undefined });
    acties.push({ pad, status: st, niveau, mislukt: !gelukt && !voorstel && !resultaat.inBehandeling || undefined,
      inBehandeling: resultaat.inBehandeling || undefined,
      onzeker: uit && uit.onzeker || undefined,
      goedkeuring: uit && uit.goedkeuring ? uit.goedkeuring : undefined });
    /* MELDEN VOOR HET ANTWOORD HET GESPREK IN GAAT. Zie de kop: erna is de
       eerste besmette beurt gratis. */
    vuil.meldToolantwoord(pad);
    // Een ontbrekende bevestiging kan een uitgevoerd effect verbergen.
    // Ook expliciet aanvaarde verwerking is nog geen basis voor vervolgmutaties.
    // Stop de hele opdracht (ook batch en deeltaken) na het vastleggen ervan.
    // De bestaande lusvangst bewaart de uitkomsten; het model mag niet
    // zelfstandig herhalen of verdergaan alsof de voorafgaande stap slaagde.
    if (niveau !== NIVEAUS.lezen && resultaat.inBehandeling)
      throw Object.assign(new Error('Handeling wordt nog verwerkt; controleer de bron.'), { code: 'EFFECT_IN_BEHANDELING' });
    if (uit && uit.onzeker && niveau !== NIVEAUS.lezen)
      throw Object.assign(new Error('Uitkomst van handeling onzeker; controleer de bron.'), { code: 'ONZEKER_EFFECT' });
    return uit;
  }

  return { voerUit, schaduw: () => Object.assign({}, schaduw, { paden: schaduw.paden.slice() }) };
};
