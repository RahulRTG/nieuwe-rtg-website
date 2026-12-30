/* HET GELDMODEL: wie houdt het geld van een lid vast? Een knop, drie standen.

     partner   (A) een vergunninghoudende partner bewaart het saldo; het lid kan
                   het terugvragen.
     direct    (B) geld gaat rechtstreeks van de klant naar de zaak. Er komt geen
                   nieuw saldo bij; wat er al staat, blijft besteedbaar en
                   terugvraagbaar.
     gesloten  (C) saldo is alleen binnen RTG te besteden en komt er niet uit.

   EEN VELD. De terugstortstand waar kern/bevoegdheid naar kijkt, wordt hieruit
   AFGELEID en niet ernaast bewaard. Twee losse schakelaars zouden elkaar kunnen
   tegenspreken, en dan zegt de code iets anders dan de juridische positie.

   De knop kiest een model; hij levert geen contract, vergunning of bewijs. Die
   vragen blijven bij kern/bevoegdheid en kern/vrijgave, die hierna komen en
   alleen kunnen weigeren.

   Krijgt de gedeelde ctx van ./index.js. `tegoed()` geeft wat leden nu hebben
   staan: { centen, rekeningen }. */
'use strict';

const MODELLEN = Object.freeze({ __proto__: null,
  partner: { letter: 'A', naam: 'Partner bewaart het geld', terugstorting: 'open',
    uitleg: 'Leden kunnen hun saldo terugvragen. Daarmee is aangehouden saldo elektronisch geld: over de eigen rails vraagt dat een vergunning als elektronischgeldinstelling, en anders loopt het over een vergunninghoudende partner.' },
  direct: { letter: 'B', naam: 'Direct naar de zaak', terugstorting: 'open',
    uitleg: 'Geld gaat rechtstreeks van de klant naar de zaak. Opladen staat dicht; saldo dat er al is, blijft besteedbaar en terugvraagbaar.' },
  gesloten: { letter: 'C', naam: 'Alleen binnen RTG te besteden', terugstorting: 'gesloten',
    uitleg: 'Saldo blijft binnen RTG en wordt niet terugbetaald aan leden. Daarmee is het een gesloten circuit met plafonds, en RTG rekent dat tot een beperkt netwerk.' }
});
const DIRECT_DICHT = Object.freeze({ status: 409, code: 'geldmodel-direct', reden: 'geldmodel',
  error: 'Opladen staat uit: u betaalt de zaak rechtstreeks. Saldo dat er al staat, kunt u gewoon gebruiken.' });

module.exports = ({ d, kijk, save, tegoed }) => {
  /* Een kast van voor deze knop kent alleen `terugstorting`; die stand telt dan. */
  const geldmodel = () => {
    const b = kijk();
    if (Object.hasOwn(MODELLEN, String(b.geldmodel))) return b.geldmodel;
    return b.terugstorting === 'gesloten' ? 'gesloten' : 'partner';
  };
  const terugstorting = () => MODELLEN[geldmodel()].terugstorting;
  /* Mag er NIEUW saldo bij? null is ja, anders de weigering. */
  const nieuwSaldoDicht = () => (geldmodel() === 'direct' ? { ...DIRECT_DICHT } : null);

  function geldmodelZet({ model, tegoedGezien, wie }) {
    if (typeof model !== 'string' || !Object.hasOwn(MODELLEN, model))
      return { status: 400, error: 'Kies partner, direct of gesloten.' };
    const van = geldmodel();
    const uit = { ok: true, geldmodel: model, van, terugstorting: MODELLEN[model].terugstorting,
      wie: wie || 'boardroom', uitleg: MODELLEN[model].uitleg };
    if (van === model) return { ...uit, ongewijzigd: true };
    /* Een RTG Rekening is geld dat we voor een lid bewaren en teruggeven. Dat
       past alleen bij A; anders zou B of C op het bord staan terwijl het huis
       A doet. */
    if (model !== 'partner' && kijk().ledenAan === true)
      return { status: 409, error: 'De RTG Rekening staat live voor leden en past alleen bij model A. Sluit die eerst.' };
    /* Leden hebben hun saldo opgeladen met de belofte dat het terug kon. C haalt
       die belofte weg, dus dat gebeurt niet zonder dat iemand het bedrag zag. */
    if (model === 'gesloten' && tegoedGezien !== true) {
      const t = tegoed();
      if (t.centen > 0) return { status: 409, code: 'tegoed-open', tegoed: t,
        error: 'Leden hebben samen nog ' + (t.centen / 100).toFixed(2) + ' euro staan. In model C kunnen zij dat niet meer terugvragen. ' +
          'Zet eerst model B aan, zodat zij het kunnen opmaken of terughalen, of bevestig dat u dit bedrag hebt gezien.' };
    }
    const b = d();
    b.geldmodel = model;
    delete b.terugstorting;   // de oude vorm; zie geldmodel() hierboven
    save();
    return uit;
  }

  /* De leden-bank live zetten (zichtbaar in de app): de spiegel van de regel hierboven.
     Geen clearing-opschaling, dus geen vier ogen; wel altijd in het auditlog via de route. */
  function ledenZet({ aan, wie }) {
    if (aan === true && geldmodel() !== 'partner')
      return { status: 409, error: 'De RTG Rekening past alleen bij geldmodel A (een partner bewaart het geld).' };
    d().ledenAan = aan === true; save(); return { ok: true, ledenAan: d().ledenAan, wie: wie || 'boardroom' };
  }

  const geldmodelBeeld = () => ({ stand: geldmodel(), tegoed: tegoed(),
    modellen: Object.keys(MODELLEN).map(id => ({ id, letter: MODELLEN[id].letter, naam: MODELLEN[id].naam, uitleg: MODELLEN[id].uitleg })) });

  return { geldmodel, terugstorting, nieuwSaldoDicht, geldmodelZet, geldmodelBeeld, ledenZet };
};
