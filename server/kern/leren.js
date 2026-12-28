/* Kern-module "leren": de leerlaag van de RTFoundation, op de vriendenlaag.

   - Overhoorlijsten: vraag-antwoordparen (woordjes, topografie, begrippen),
     zelf gemaakt of door de AI (met een nette demoterugval zonder sleutel).
     Solo overhoren gebeurt op het scherm; de server bewaart de lijsten en
     de beste score per lijst.
   - Samen leren: een overhoorduel over een van je lijsten. Je nodigt een
     leermaatje uit (vriend of codenaam; samen leren maakt je NIET
     automatisch vrienden), allebei krijgen dezelfde vragen in dezelfde
     volgorde en de standen lopen live mee.
   - Schrijven: schrijfopdrachten per leeftijdsgroep, met buddy-feedback
     (compliment plus tips, nooit een herschrijving) en bewaarde concepten.
   - Projecten: samen aan een werkstuk, spreekbeurt of knutsel. Leden
     verdelen taken (claimen, afvinken), verzamelen notities en kunnen de
     AI een projectplan laten voorstellen.

   Alles is server-authoritatief: de client toont, de server beslist. */
module.exports = ({ db, save, crypto, codenaamVan, zijnVrienden, socialZoek, isGeblokkeerd, sociaalRate, sseToCustomer, anthropic, leeftijdInstr }) => {
  const rid = n => crypto.randomBytes(n).toString('hex');
  const nu = () => new Date().toISOString();
  const schoon = (t, n) => String(t == null ? '' : t).replace(/[<>]/g, '').trim().slice(0, n);
  const eigen = require('./eigencollectie')({ db, domein: 'kern/leren', bezit: { leren: 'kaart' } });
  function L() {
    return eigen.bak('leren', (b) => { b.lijsten = {}; b.sessies = {}; b.projecten = {}; b.schrijfsels = {}; });
  }
  const seintje = (naar, wat, id) => { try { sseToCustomer(naar, 'social', { kind: wat, id }); } catch (e) {} };
  function schud(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = crypto.randomInt(0, i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
  // antwoorden vergelijken zonder gedoe over hoofdletters, accenten en leestekens
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  /* ---------- een klaar duel leeft een dag, een wachtend duel zes uur ----------
     Kijken telt het daarna niet meer mee en gooit niets weg: dat doet wie zelf een
     duel begint, want alleen die bewaart (leren/overhoren/duel.js). */
  const leeft = s => {
    const leeftijd = Date.now() - new Date(s.at).getTime();
    return !((s.status === 'klaar' && leeftijd > 86400000) || (s.status === 'wacht' && leeftijd > 6 * 3600000));
  };
  function opruimen() {
    for (const [id, s] of Object.entries(L().sessies)) if (!leeft(s)) delete L().sessies[id];
  }

  /* ================= overhoorlijsten ================= */

  /* De drie leerdomeinen draaien als submodules op een gedeelde context,
     een keer opgebouwd bij het opstarten. Het overhoordeel gaat eerst de
     context in omdat de projectenlaag nodigUit (vrienden uitnodigen)
     hergebruikt. */
  const ctx = { db, save, crypto, codenaamVan, zijnVrienden, socialZoek, isGeblokkeerd, sociaalRate, sseToCustomer, anthropic, leeftijdInstr,
    rid, nu, schoon, L, schud, leeft, opruimen, seintje, norm };
  const deelOverhoren = require('./leren/overhoren')(ctx);
  Object.assign(ctx, deelOverhoren);
  const { lijstenVan, lijstMaak, lijstHaal, lijstWeg, overhoorKlaar, lijstAi,
    sessieStart, sessieAntwoord, sessiesVan, sessieStaat, sessieZet,
    herhaalVandaag, herhaalAntwoord, herhaalStand } = deelOverhoren;
  const { projectenVan, projectMaak, projectUitnodig, projectAntwoord, projectStaat, projectWeg, taakMaak, taakZet, notitie, projectAi } = require('./leren/projecten')(ctx);
  const { schrijfOpdracht, schrijfFeedback, schrijfBewaar, schrijfselsVan } = require('./leren/schrijven')(ctx);

  return { leren: { lijstenVan, lijstMaak, lijstHaal, lijstWeg, overhoorKlaar, lijstAi,
    herhaalVandaag, herhaalAntwoord, herhaalStand,
    sessieStart, sessieAntwoord, sessiesVan, sessieStaat, sessieZet,
    projectenVan, projectMaak, projectUitnodig, projectAntwoord, projectStaat, projectWeg, taakMaak, taakZet, notitie, projectAi,
    schrijfOpdracht, schrijfFeedback, schrijfBewaar, schrijfselsVan } };
};
