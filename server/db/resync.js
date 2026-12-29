/* Opslag, deel "resync": hoeveel er opnieuw ingelezen moet worden voordat het
   verkeer weer open mag.

   WAAROM DIT ER IS. De schrijfpoort sluit fail-closed, en dat blijft zo. Maar
   ELKE sluiting deed daarna hetzelfde: `laadAlles()` -- alle rijen uit kv, elke
   collectie ontsleuteld en geparsed. Op 9 september 2026 kostte dat op 100M
   leden 70 keer een volledige herlaadronde, en de dominante oorzaak was niet
   een storing maar de bedoelde sluiting van een achtergrondmutatie. Zolang die
   ronde loopt staat de poort dicht, dus de prijs van een correcte sluiting was
   een platformbrede 503-periode. Dat is de grootste schaalkost die de
   100M-ronde blootlegde, en HERSTEL zakte er als eerste op.

   DE TWEE SOORTEN, en het verschil zit in wat we over onze EIGEN kopie weten:

     ZWAAR   we weten niet meer of ons beeld klopt. Bij het opstarten (we hebben
             nog niets), na een flush- of commitfout, na een verbroken
             verbinding, na een poll- of listen-fout. Dan het volledige
             `laadAlles()`.
     LICHT   we weten dat ons beeld klopte tot vlak voor de sluiting. Dat geldt
             voor de achtergrondmutatie: de poort ging dicht omdat WIJ iets
             muteerden buiten een requestcontext, herstelNu committeert dat eerst
             zelf, en daarna hoeven we alleen op te halen wat een ANDER proces
             intussen schreef. Dat is precies `haalNieuwer()`.

   DAT IS GEEN NIEUWE GARANTIE. `haalNieuwer()` is de weg die LISTEN/NOTIFY en de
   poll van twee seconden al continu gebruiken om andermans schrijfacties op te
   pikken -- inclusief grafstenen, drieweg-merge en de sessie-haak. Hij is hier
   niet zwakker dan daar; hij wordt alleen op een tweede moment ingezet.

   WAT NIET VERANDERT: de poort blijft dicht tot de resync klaar is, licht of
   zwaar. Er gaat hier nooit iets open dat anders dicht stond -- alleen korter. */
'use strict';

const context = require('./verzoekcontext');
/* Een ander legde intussen iets anders vast, of wiste de hele collectie. Een wissing is even goed een
   stand die vaststaat; herhaalde het herstel zich daarop, dan ging deze server nooit meer open. */
const DE_ANDER_GELDT = new Set(['PG_REQUEST_CONFLICT', 'PG_REQUEST_GRAFSTEEN']);

module.exports = function maakResync({ state, extern }) {
  /* Bij het opstarten hebben we per definitie niets toegepast: de eerste ronde
     is altijd zwaar. Twijfel valt hier ook altijd naar zwaar, nooit naar licht. */
  let zwaarNodig = true;
  let licht = 0, zwaar = 0;
  /* Er veranderde iets BUITEN een verzoek, en dat staat nog niet vast. Zolang dit waar is
     leest alleen het herstel bij (../pg/inlezen.js): las LISTEN of de poll eerder, dan ging
     een ander daar al voor, was er hier niets meer te bewaren, en kwam het gevolg toch. */
  let open = false;

  const haak = () => (typeof extern === 'function' ? extern() : null);
  /* Niet vastgelegd: dan gebeurt ook niet wat op die vastlegging wachtte, en het staat in het log. */
  function verlies(wat, waarom) {
    context.annuleerAchtergrond();
    console.error('[opslagpoort] een wijziging buiten een verzoek is NIET vastgelegd (' + wat + '), en wat er op dat ' +
      'moment op een vastlegging wachtte gebeurt niet:', waarom);
  }

  return {
    /* Deze oorzaak zegt niets over de juistheid van onze kopie: de volgende
       resync moet alles opnieuw lezen. */
    eisZwaar() { zwaarNodig = true; },
    stand() { return { zwaarNodig, lichteResyncs: licht, zwareResyncs: zwaar }; },
    meldAchtergrond() { open = true; context.beginAchtergrond(); },
    achtergrondOpen: () => open,

    /* Een beurt van het herstel: eerst vastleggen, dan bijlezen. Kwam er intussen weer iets bij dat
       buiten een verzoek veranderde (`achtergrondOpen`), dan hoort dat er ook bij voor de poort
       opengaat. Daarom herhaalt wie haar opent de beurt, en kijkt hij pas op het moment zelf: wat
       daartussen viel, werd nooit vastgelegd en liet zijn gevolg toch gebeuren. */
    async herstel(p) {
      if (open) {
        open = false;
        try { await this.achtergrond(p); } catch (e) { open = true; throw e; }
      }
      if (!open) await this.voer(p);
    },

    /* WAT BUITEN EEN VERZOEK VERANDERDE, eerst zelf vastleggen: geen HTTP-bevestiging, wel als
       één collectiebundel. BOTST HET met wat een andere server intussen vastlegde, dan geldt
       wat vaststaat, en lezen we alles opnieuw. Zonder die uitweg botste elke volgende poging
       op dezelfde wijziging en bleef deze server dicht. Wat hier samenkomt zijn losse klussen
       van hetzelfde moment, dus na een botsing gaat elke collectie nog eens alleen: wat niet
       botst, blijft bewaard. */
    async achtergrond(p) {
      const botst = [];
      const leg = async w => {
        try { await p.commitVerzoek(state.getRuweData(), w); }
        catch (e) {
          if (!e || !DE_ANDER_GELDT.has(e.code)) throw e;
          if (w.length > 1) for (const x of w) await leg([x]);
          else botst.push([w[0].sleutel, e.message]);
        }
      };
      const w = p.openstaandeWijzigingen(state.getRuweData());
      if (w.length) await leg(w);
      if (!botst.length) return;
      zwaarNodig = true;
      verlies(botst.map(x => x[0]).join(', '), botst.map(x => x[1]).join(' '));
    },

    async voer(p) {
      await p.pool.query('SELECT 1');
      if (zwaarNodig || typeof p.haalNieuwer !== 'function') {
        const alles = await p.laadAlles();
        if (!alles) throw new Error('PostgreSQL bevat geen autoritatieve collecties.');
        /* EN NIETS ERBIJ UIT HET TRANSACTIEGROOTBOEK. Elk verzoek legt zijn lijst vast
           vóór het antwoord, en de rij in het grootboek volgt daarna. Wat daar staat en
           hier niet, is dus nooit achterstand: het is gearchiveerd, voorbij het venster
           gerold, of van een boeking die niet doorging (./tx/topup.js). */
        if (open) { open = false; verlies('tijdens het herladen', 'de stand waar zij op stond is vervangen.'); }
        state.setRuweData(alles);
        zwaar++;
      } else {
        await p.haalNieuwer(state.getRuweData(), haak());
        licht++;
      }
      await p.pool.query('SELECT 1');
      const cb = haak();
      if (cb) cb();
      zwaarNodig = false;
    }
  };
};
