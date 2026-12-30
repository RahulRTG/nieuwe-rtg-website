'use strict';
const { kanSleutel } = require('../kern/util');

// De gewone ingang bewaart ook bestaande impliciete callerwrites. Alleen een
// caller die zijn domein al heeft bewaard gebruikt de eigen meldingsingang.
// De collectie komt van de leverancierpoort, die haar al bezit: zo blijft er
// een deur naar db.data en niet twee.
// `alleenVoor` op een melding: alleen de managers en die medewerker (kern/leverancier/personeelzicht.js)
const { bewaarMeldingen } = require('../kern/leverancier/personeelzicht');
const { meldingBeperking } = require('../kern/leverancier/beschermdesoorten');
const { metDoelZaak } = require('../lib/meldingsdoel');
const verzoekcontext = require('../db/verzoekcontext');
module.exports = ({ meldingen, save, crypto, rtgKlok, sseToSupplier, bewerkCollectie }) => {
  function maak(note) {
    const n = { id: crypto.randomBytes(4).toString('hex'), read: false, at: rtgKlok.datum().toISOString(), ...metDoelZaak(note) };
    // een beperkte melding zonder ontvanger gaat alleen naar de managers: hier, en niet bij elke schrijver
    if (meldingBeperking(n) && !n.alleenVoor) n.alleenVoor = { staffId: null };
    return n;
  }
  // een code die geen sleutel kan zijn, hoort bij geen zaak: dan valt er niets te bewaren
  const leg = (alle, code, n) => { if (kanSleutel(code)) alle[code] = bewaarMeldingen([n, ...(alle[code] || [])]); };
  function toon(code, n) {
    if (n.alleenVoor) {
      const zicht = Object.assign({}, n); delete zicht.alleenVoor;
      sseToSupplier(code, 'notify', zicht, n.alleenVoor);
    } else sseToSupplier(code, 'notify', n);
  }
  function meld(code, note, bewaar) {
    const n = maak(note);
    leg(meldingen(), code, n);
    bewaar();
    toon(code, n);
    return n;
  }
  const notifySupplier = (code, note) => meld(code, note, save);
  notifySupplier.naOpslag = (code, note) => meld(code, note,
    () => typeof save.sleutels === 'function' ? save.sleutels(['supplierNotifications']) : save());
  /* De handeling ligt al vast: deze berichten hebben hun eigen vastlegging, zodat
     een botsing hier het antwoord niet laat mislukken (zelfde regel als notify.vast
     in ./meldingen.js, ook voor wat er in dit verzoek al klaarlag). */
  notifySupplier.vast = async lijst => {
    const post = lijst.map(([code, note]) => [code, maak(note)]), ctx = verzoekcontext.huidige();
    const allemaal = alle => { for (const [code, n] of post) leg(alle, code, n); }, uit = () => post.forEach(([code, n]) => toon(code, n));
    if (!post.length) return;
    if (ctx && ctx.open && ctx.vakken.has('supplierNotifications')) { allemaal(meldingen()); save(); uit(); return; }
    await bewerkCollectie('supplierNotifications', allemaal);
    verzoekcontext.zonder(uit);
  };
  /* EEN BERICHT AAN EEN MEDEWERKER ZELF (rooster, verlof, uren, contract): in de bel van de
     zaak, en alleen zichtbaar voor hem -- ook zijn manager krijgt "uw verlof is goedgekeurd"
     niet in zijn eigen bel. `lijst` is [[staffId, melding], ...], in een keer bewaard. */
  notifySupplier.medewerkers = (code, lijst, bewaar) => {
    const post = lijst.filter(([staffId]) => staffId != null)
      .map(([staffId, note]) => maak({ ...note, persoonlijk: true, alleenVoor: { staffId, zonderManager: true } }));
    if (!post.length) return 0;
    for (const n of post) leg(meldingen(), code, n);
    (bewaar || save)();
    for (const n of post) toon(code, n);
    return post.length;
  };
  notifySupplier.medewerker = (code, staffId, note) => notifySupplier.medewerkers(code, [[staffId, note]]);
  // voor een werk dat zelf aan het eind alles in een keer vastlegt (kern/vergeten.js)
  notifySupplier.mee = (code, note) => meld(code, note, () => {});
  /* EEN STAPEL [zaak, melding] IN EEN TRANSACTIE, voor een klok: save() buiten een verzoek
     sluit met PostgreSQL de schrijfpoort (zie notify.stapel in ./meldingen.js). */
  notifySupplier.stapel = async (stapel) => {
    const klaar = stapel.map(([code, note]) => [code, maak(note)]);
    if (!klaar.length) return 0;
    await (bewerkCollectie || require('../db').bewerkCollectie)('supplierNotifications',
      (alle) => { for (const [code, n] of klaar) leg(alle, code, n); });
    for (const [code, n] of klaar) toon(code, n);
    return klaar.length;
  };
  return notifySupplier;
};
