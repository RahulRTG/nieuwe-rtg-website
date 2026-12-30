/* VAN EEN BETAALDE PAS NAAR GAST -- besluit C5 van de eigenaar (27 september 2026).

   Er was geen weg terug: een pas ontstond bij een menselijk besluit en ging nooit
   meer omlaag, dus churn mat niets (AUTONOMIE.md par. 5, punt 2). Nu drie wegen:

   1. HET LID ZELF, en hij kiest: NU (hij ziet af van de rest van zijn periode) of
      AAN HET EIND van zijn periode (hij zegt op langs de bestaande opzegweg en de
      ronde hieronder voert het op de einddatum uit). Die tweede is ZIJN opdracht,
      geen besluit van RTG, en hangt dus niet aan een schakelaar.
   2. HET KANTOOR, met de hand, op naam en met een reden.
   3. AUTOMATISCH, met drie regels die elk een schakelaar van de eigenaar zijn:
        afgelopen   een opgezegd contract bereikt zijn einddatum. Staat sinds 30
                    december 2026 standaard AAN: "vanzelf naar gratis", met een
                    bericht vooraf en een op de dag zelf (./naargast-bericht.js);
        wacht       hetzelfde, maar pas N dagen later, met een bericht vooraf (standaard uit);
        onbetaald   vervallen legacy-regel; blijft effectief UIT (AFSPRAAK 17).
      Staan `afgelopen` en `wacht` allebei aan, dan wint `wacht`: bij twijfel de
      zachtste. Een lid zonder vastgelegd contract gaat NOOIT automatisch -- "ik
      vind geen afspraak" is geen "er is niets afgesproken" (AFSPRAAK.md).

   WAT ELKE WEG DOET. De pas gaat naar gast (accounts.setTier, zodat de
   pasgeschiedenis het vastlegt) en de lopende sessies vervallen
   (accounts.zetSessiegrens) -- anders houdt een ingelogde telefoon de oude pas.
   Facturen, betaalschema en bewijsstukken blijven staan: rechten hangen per
   capability en niet per account, en een opzegging is geen straf.

   WAT GEEN WEG DOET: geld verplaatsen of een verplichting kwijtschelden. Wie NU
   gast wordt, blijft gebonden aan zijn opzegtermijn; dat staat in het antwoord. */
'use strict';

const NAAM = 'pasNaarGast';
const REGELS = Object.freeze({ __proto__: null,
  afgelopen: { standaard: { aan: true } },
  wacht: { standaard: { aan: false, dagen: 30 } },
  onbetaald: { standaard: { aan: false, termijnen: 2 } }
});
const ONBETAALD_REDEN = 'Geen automatische pasverlaging wegens geplande termijnen. Eerst betaalbewijs, herinnering en aangekondigd herstel; alleen nieuwe betaalde diensten mogen daarna worden beperkt.';

module.exports = ({ db, save, A, B, contracten, accounts, zegOpZelf, meldLid, nu, PASSEN, datum = d => String(d).slice(0, 10) }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/aanmeldingen/naargast', bezit: { [NAAM]: 'kaart' } });
  const klok = () => Date.parse(typeof nu === 'function' ? nu() : new Date().toISOString());
  const kaart = () => { const k = eigen.bak(NAAM); if (!k.gepland) k.gepland = {}; if (!k.regels) k.regels = {}; return k; };

  function naarGastRegels() {
    const k = eigen.kijk(NAAM), r = k.regels || {};
    const uit = {};
    for (const [id, d] of Object.entries(REGELS)) uit[id] = Object.assign({}, d.standaard, r[id] || {});
    // Ook een eerder opgeslagen aan=true is geen toestemming voor de oude
    // brede sanctie. Bewaar die instelling als historie, niet als uitvoerrecht.
    uit.onbetaald = Object.assign({}, uit.onbetaald, {
      gevraagdAan: uit.onbetaald.aan === true, aan: false, reden: ONBETAALD_REDEN
    });
    return uit;
  }

  /* De eigenlijke overgang, voor alle drie de wegen. */
  function naarGast(accountId, bron) {
    const u = accounts.getUserById(Number(accountId));
    if (!u) return { status: 404, error: 'Dit account bestaat niet.' };
    if (u.tier === 'guest') return { status: 409, error: 'Dit account is al gast.' };
    if (!accounts.setTier(u.id, 'guest')) return { status: 500, error: 'De pas kon niet worden gewijzigd.' };
    accounts.zetSessiegrens(u.id);
    return { ok: true, van: u.tier, naar: 'guest', bron };
  }

  const lopendContract = (aanmelding, contractId) => {
    const rijen = B().filter(r => r.aanmeldingId === String(aanmelding.id) && (!contractId || r.contractId === contractId));
    const rij = rijen.length === 1 ? rijen[0] : null;
    const c = rij && rij.contractId ? contracten.vind(rij.contractId) : null;
    return { rij, c };
  };
  const mijnAanmelding = (accountId, contractId) => A().find(a => Number(a.accountId) === Number(accountId) && a.status === 'geaccepteerd'
    && (() => { const { c } = lopendContract(a, contractId); return c && (!c.aanbod || c.aanbod.scope.soort === 'persoon') && contracten.LOPEND.has(c.status); })());
  const daarna = (r, werk) => r && typeof r.then === 'function' ? r.then(werk) : werk(r);
  const anderPersoonlijk = (accountId, contractId) => (db.data.contracten || []).some(c => c.id !== contractId &&
    (!c.aanbod || c.aanbod.scope.soort === 'persoon') && contracten.LOPEND.has(c.status) && A().some(a => a.id === c.aanmeldingId && Number(a.accountId) === Number(accountId)));

  /* 1a. Het lid: nu. Een lopend contract wordt opgezegd (de verplichting loopt tot
     de einddatum), en de pas gaat meteen. */
  function lidNu(accountId, bevestiging) {
    const a = mijnAanmelding(accountId, bevestiging?.contractId);
    if (!a && bevestiging && bevestiging.contractId)
      return { status: 409, error: 'Deze afspraak loopt niet meer. Bekijk je huidige lidmaatschap opnieuw.' };
    return daarna(a ? zegOpZelf(accountId, bevestiging) : { eindigtOp: null }, z => {
      if (z.error) return z;
      if (anderPersoonlijk(accountId, bevestiging?.contractId))
        return { status: 409, error: 'Een andere persoonlijke overeenkomst loopt nog. De accountpas wordt niet verlaagd.' };
      const r = naarGast(accountId, 'lid-nu');
      if (r.error) return r;
      delete kaart().gepland[String(accountId)]; save();
      return Object.assign(r, { betalingLooptTot: z.eindigtOp,
        let: z.eindigtOp ? 'Je bent nu gast. Je afspraak loopt tot ' + z.eindigtOp.slice(0, 10) + '; tot dan blijven de termijnen staan.'
          : 'Je bent nu gast.' });
    });
  }

  /* 1b. Het lid: aan het eind van zijn periode. Zonder afspraak is er geen eind. */
  function lidEinde(accountId, bevestiging) {
    const a = mijnAanmelding(accountId, bevestiging?.contractId);
    if (!a) return { status: 409, error: 'Er is geen afspraak met een einddatum. Wil je gast worden, kies dan voor nu.' };
    return daarna(zegOpZelf(accountId, bevestiging), z => {
      if (z.error) return z;
      const { c } = lopendContract(a, bevestiging?.contractId);
      if (!c || c.status !== contracten.STATUS.OPZEGGEND || c.eindigtOp !== z.eindigtOp)
        return { status: 409, error: 'De afspraak is intussen gewijzigd; de gastplanning is niet vastgelegd.' };
      kaart().gepland[String(accountId)] = { op: z.eindigtOp, sinds: new Date(klok()).toISOString(),
        contractId: c.id, aanmeldingId: String(a.id) };
      save();
      return { ok: true, gepland: true, gastOp: z.eindigtOp, let: 'Je blijft lid tot ' + String(z.eindigtOp).slice(0, 10) + ' en wordt daarna gast.' };
    });
  }

  /* Het lid trok zijn opzegging in: de planning vervalt, en een volgende opzegging krijgt
     weer een eigen bericht vooraf. */
  function opzeggingVervalt(accountId, contractId) {
    const k = kaart(), g = k.gepland[String(accountId)];
    if (g && (!g.contractId || g.contractId === contractId)) delete k.gepland[String(accountId)];
    if (k.vooraf) delete k.vooraf[contractId];
    save();
  }

  /* 2. Het kantoor, op naam en met een reden. */
  function kantoor(accountId, door, reden) {
    const tekst = String(reden || '').replace(/[<>]/g, '').trim().slice(0, 300);
    if (tekst.length < 4) return { status: 400, error: 'Een pas naar gast zetten kan alleen met een reden.' };
    if (!door) return { status: 403, error: 'Dit doet een mens op naam, niet de gedeelde kantoorcode.' };
    const r = naarGast(accountId, 'kantoor');
    return r.error ? r : Object.assign(r, { door, reden: tekst });
  }

  /* 3. De schakelaars. Alleen de eigenaar, en elke wijziging draagt wie en wanneer. */
  function regelZet(id, patch, door) {
    if (!REGELS[id]) return { status: 400, error: 'Onbekende regel.' };
    if (id === 'onbetaald' && patch && patch.aan === true)
      return { status: 409, error: ONBETAALD_REDEN };
    const p = patch || {}, nieuw = { aan: p.aan === true, door: String(door || '').slice(0, 80), op: new Date(klok()).toISOString() };
    if (id === 'wacht') { const d = Math.round(Number(p.dagen)); if (!(d >= 1 && d <= 365)) return { status: 400, error: 'Een wachttijd van 1 tot 365 dagen.' }; nieuw.dagen = d; }
    if (id === 'onbetaald') { const t = Math.round(Number(p.termijnen)); if (!(t >= 1 && t <= 12)) return { status: 400, error: 'Van 1 tot 12 open termijnen.' }; nieuw.termijnen = t; }
    kaart().regels[id] = nieuw;
    save();
    return { ok: true, regels: naarGastRegels() };
  }

  const ronde = require('./naargast-ronde')({ A, B, contracten, eigen, kaart, save, klok,
    regels: naarGastRegels, naarGast, bericht: require('./naargast-bericht')({ meldLid, PASSEN, datum }),
    isGast: id => (accounts.getUserById(Number(id)) || {}).tier === 'guest' });
  /* Of een opgezegde pas op de einddatum vanzelf gast wordt: het scherm belooft dit alleen als het zo is. */
  const vanzelfOpEinde = () => { const r = naarGastRegels(); return r.afgelopen.aan && !r.wacht.aan; };

  /* Elk uur: de geplande overgangen van leden, en de regels alleen als ze aan staan.
     NAARGAST_RONDE_MS=0 zet de klok uit (voor toetsen die zelf de ronde draaien). */
  const ms = Number(process.env.NAARGAST_RONDE_MS == null ? 3600000 : process.env.NAARGAST_RONDE_MS);
  if (ms > 0) setInterval(() => require('../../lib/klokbeurt').klokbeurt('naargast', ronde), ms).unref();

  return { naarGast: { vanzelfOpEinde, opzeggingVervalt, lidNu, lidEinde, kantoor, regels: naarGastRegels, regelZet, ronde, REGELS: Object.keys(REGELS) } };
};
