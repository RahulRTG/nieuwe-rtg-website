/* ============================================================================
   DE MARKETINGBALIE VAN EEN ZAAK (MARKETING.md par. 1.2).

   Een wachtrij van voorstellen. Een voorstel is een concept met een soort, een
   uitgang, een bron (welke agent, op welke dossierversie) en een gewenst
   moment. De manager keurt goed, past aan of wijst af. NIETS GAAT VANZELF DE
   DEUR UIT (MARKETING.md par. 2, grens 1).

   Hier staat de wachtrij zelf: wat erop ligt en wat erbij mag. HET BESLUIT staat
   in ./balie-besluit.js: goedkeuren gaat over DEZE versie, een geslaagd besluit is
   een eindpunt, en wat een uitgang weigert komt terug in de rij. Hoe het met een
   geplande post staat, vraagt ./balie-stand.js bij elke lezing aan de PR-klok.

   DE UITGANG. Goedkeuren geeft het voorstel aan de eigenaar van zijn uitgang. Die
   eigenaren worden aangereikt (`uitgangen` hieronder, door injectie, nooit door
   require: dan zou dit domein een onverklaarde rand naar een ander krijgen); de
   routelaag doet dat in routes/supplier/marketing-uitgangen.js. Een `extern`-
   voorstel is per besluit een concept dat de ondernemer zelf plaatst (MARKETING.md
   par. 3.1).

   DE VRAAG ONDER EEN ANTWOORD kan veranderen terwijl het wacht: ./balie-vraag.js.

   De huisregels (./vorm.js toets) en de maat van de uitgang (./uitgangregels.js)
   houden goedkeuren tegen. Opslaan als voorstel mag wel, met de treffers erbij:
   anders kan een agent een fout niet tonen en kan de ondernemer hem niet
   verbeteren. */
'use strict';

const crypto = require('crypto');
const { datum } = require('../../lib/klok');
const V = require('./vorm');
const R = require('./uitgangregels');
const toelating = require('./balie-toelating');
const besluit = require('./balie-besluit');
const { doelenVan } = require('./hergebruik');
const { OP_VERZOEK } = require('./balie-vergeten');

module.exports = ({ db, save, schoon, dossier, uitgangen, journaal, ontvangers, meelezers, gekoppeldTeam }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/balie', bezit: { marketingbalie: 'kaart', marketinggewist: 'kaart' } });
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));
  const uit = uitgangen || {};
  /* Een voorstel spreekt niet langer dan de werkruimte of het team waar het uit komt (./balie-bron.js). */
  const bron = require('./balie-bron')({ meelezers, gekoppeldTeam });
  const stand = require('./balie-stand')(uit);

  const openVan = (rij) => rij.filter((v) => v.status === 'wacht').length;
  /* Elke stap op de balie een regel in het geketende journaal (./journaal.js). */
  const noteer = (code, v, stap, wie) => journaal && journaal.noteer(code,
    { soort: 'balie', stap, voorstel: v.id, uitgang: v.uitgang, status: v.status, uitgevoerd: !!v.uitgevoerd, concept: journaal.afdruk(v.concept), door: wie });

  function lijst(code) {
    const rij = eigen.kijk('marketingbalie')[code] || [];
    return { ok: true, voorstellen: rij.slice().reverse().map(stand(code)).map(bron(code, rij).zicht), open: openVan(rij), soorten: V.BALIE_SOORTEN, uitgangen: V.MERK_UITGANGEN,
      lengtes: R.LENGTE, planbaar: R.PLANBAAR,
      journaal: journaal ? journaal.stand(code) : null };
  }

  /* VOOR HET SCHERM dezelfde lijst, met wat er NU geldt. Wat goedkeuren tegenhoudt wordt
     bij elke lezing opnieuw nagekeken: het merkdossier kan sinds het voorstel zijn
     veranderd, en dan stond de geraakte regel nergens. `herbruik` is waarheen een
     goedgekeurd stuk nog kan (./hergebruik.js), `terug` of het nog terug kan naar de
     wachtrij (./balie-besluit.js terugnemen). */
  function overzicht(code) {
    const l = lijst(code), rij = l.voorstellen, d = dossier.huidig(code);
    const vers = (v) => (v.bronDicht ? v : v.status === 'wacht' ? { ...v, treffers: treffersVan(code, v) }
      : { ...v, herbruik: doelenVan(v, rij, d), terug: v.status === 'goedgekeurd' && !v.uitgevoerd && v.concept !== OP_VERZOEK });
    return { ...l, voorstellen: rij.map(vers), zelf: V.ZELF_UITGANGEN };
  }

  /* `intern` komt alleen uit de motor, nooit uit een verzoek: van een draaiboek
     (./draaiboeken.js) de regel die bij het verzenden wordt geteld, van de
     Repurposer (./hergebruik.js) het stuk waarvan dit voorstel is afgeleid, van
     Help Docs (./support.js) de voorstellen waarvan het de vragen herhaalt. Het
     zegt ook hoe de tekst ontstond (`werkwijze`): zonder model is het een opzet. */
  function voorstel(code, body, door, intern) {
    const b = body || {};
    const d = dossier.huidig(code);
    /* Van welke afdeling het is, en of soort, uitgang en bron bij elkaar horen. */
    const a = toelating(b, intern, d);
    if (a.error) return a;
    const { fin, sup, klant } = a;
    const concept = scho(b.concept, V.GRENZEN.concept);
    if (!concept) return { error: 'Een voorstel heeft een concepttekst.', status: 400 };
    const lang = R.teLang(b.concept, V.GRENZEN.concept, 'Een voorstel');
    if (lang) return lang;
    const m = R.momentVoor(b.uitgang, b.moment);
    if (m.error) return m;
    const alles = eigen.bak('marketingbalie');
    const rij = (alles[code] = alles[code] || []);
    if (openVan(rij) >= V.GRENZEN.open) {
      return { error: 'De balie is vol: handel eerst open voorstellen af.', status: 409 };
    }
    const v = {
      id: crypto.randomBytes(6).toString('hex'),
      soort: b.soort, uitgang: b.uitgang, concept, versie: 1, moment: m.moment,
      bron: { agent: scho(b.agent, 40) || 'handmatig', dossierversie: d ? d.versie : null },
      status: 'wacht', op: datum().toISOString(), door: scho(door, 80) || 'manager', uitgevoerd: false
    };
    v.treffers = [...V.toets(concept, d, v.soort), ...R.past(v)];
    if (intern) v.bron.werkwijze = scho(intern.werkwijze, 20) || 'opzet';
    if (fin) v.factuur = { id: String(intern.factuur), nummer: scho(intern.nummer, 40), boeking: intern.boeking ? String(intern.boeking) : null, ...(intern.bedrag ? { bedrag: Number(intern.bedrag), sinds: scho(intern.sinds, 10) } : {}) };
    if (sup) v.gastlijn = { key: scho(intern.gastlijn, 200), gast: scho(intern.gast, 60), afdeling: scho(intern.afdeling, 60), ...vraag.gastvraag(intern) };
    if (V.WERKOS_UITGANGEN.includes(v.uitgang)) v.werkruimte = scho(intern.werkruimte, 20) || null;
    /* Waarop een reactie antwoordt staat er heel bij; van een offerte of klus volstaat de titel. */
    if (klant) v[klant.veld] = { id: String(intern[klant.veld]), klant: scho(intern.klant, 60), omschrijving: scho(intern.omschrijving, ['reactie', 'aanvraag'].includes(klant.veld) ? 400 : 80), ...(intern.wanneer ? { wanneer: scho(intern.wanneer, 10) } : {}), ...vraag.laatste(intern) };
    if (intern && intern.regel) v.regel = intern.regel;
    if (intern && intern.afgeleidVan) v.afgeleidVan = String(intern.afgeleidVan);
    if (intern && intern.formaat) v.formaat = scho(intern.formaat, 60);
    if (intern && intern.uitVoorstellen) v.uitVoorstellen = intern.uitVoorstellen.map(String);
    rij.push(v);
    noteer(code, v, 'voorstel', v.door);
    save();
    return { ok: true, voorstel: v };
  }

  const vraag = require('./balie-vraag')({ eigen, save, scho, noteer, treffers: (code, v) => treffersVan(code, v) });
  const { beslis, treffersVan } = besluit({ eigen, save, scho, uit, bron, stand, dossier, noteer, ontvangers, zetNu: vraag.zetNu });

  return { lijst, overzicht, voorstel, beslis, nieuweVraag: vraag.nieuweVraag, ...require('./balie-vergeten')({ eigen, noteer, nu: () => datum().toISOString() }) };
};
