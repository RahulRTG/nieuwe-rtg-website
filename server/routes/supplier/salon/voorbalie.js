/* Salon (deelmodule): WAT DE MARKETINGBALIE VAN DE SALON NODIG HEEFT
   (../marketing-salon.js), hier omdat dit de deur naar de Salon-posts en de PR-klok
   is. De balie raakt zelf geen van beide aan.

   - `posts` leest de Salon-posts; `geplandVan` leest de campagnes van de zaak;
   - `planPost` zet een goedgekeurde post op de PR-klok (../prplus-klok.js), in
     dezelfde lijst als wat de PR-kamer zelf plant. Er is een klok en een planning;
     `balie` onthoudt bij welk voorstel de post hoort. Staat dezelfde post daar al voor
     dat moment, dan komt hij er niet nog eens bij (../prplus-plan.js);
   - `neemTerug` haalt zo'n post weer van de klok, zolang hij niet geplaatst is;
   - `antwoordOnder` zet het antwoord van de zaak onder een reactie die de aanroeper
     aanwijst (`vind`), als de zaak daar nog niet antwoordde. */
'use strict';
const { momentTekst } = require('../../../kern/marketing/moment');
const { staatAl } = require('../prplus-plan');

const MAX_GEPLAND = 20;
const OP_DE_KLOK = ['gepland', 'tegengehouden'];

module.exports = (kern, { teLang }) => {
  const { db, save, logActivity, crypto } = kern;
  const { planning } = kern.salonZaak, geplandVan = planning.lijst;
  const posts = () => (Array.isArray(db.data.posts) ? db.data.posts : []);

  function planPost(supplier, actor, { text, photo, photoVan, op, balie }) {
    const tekst = String(text || '').trim();
    const nee = teLang(tekst);
    if (nee) return nee;
    const lijst = geplandVan(supplier.code), post = { id: crypto.randomBytes(4).toString('hex'), soort: 'post', tekst,
      titel: null, geldigTot: null, photo: photo || null, photoVan: photoVan || null, publiceerOp: op, status: 'gepland',
      door: (actor && actor.name) || 'manager', at: new Date().toISOString(), balie: balie || null };
    if (staatAl(lijst, post)) return { error: 'deze post staat al op de planning voor ' + momentTekst(op, supplier) + ' (tijd van uw zaak)' };
    if (lijst.filter((c) => c.status === 'gepland').length >= MAX_GEPLAND) return { error: 'er staan al ' + MAX_GEPLAND + ' Salon-posts gepland' };
    planning.zetErbij(supplier.code, post);
    save();
    logActivity(supplier.code, actor, 'plande via de marketingbalie een Salon-post voor ' + momentTekst(op, supplier));
    return { ok: true };
  }

  function neemTerug(supplier, actor, balie) {
    const lijst = geplandVan(supplier.code);
    const i = balie ? lijst.findIndex((c) => c.balie === balie && OP_DE_KLOK.includes(c.status)) : -1;
    if (i < 0) return { error: 'Deze post staat niet meer op de planning.' };
    lijst.splice(i, 1);
    save();
    logActivity(supplier.code, actor, 'nam een geplande Salon-post terug naar de marketingbalie');
    return { ok: true };
  }

  function antwoordOnder(supplier, postId, vind, tekst, sleutel) {
    const p = posts().find((x) => x.partnerCode === supplier.code && String(x.id) === String(postId));
    const lijst = (p && Array.isArray(p.comments)) ? p.comments : [];
    const c = lijst.find((x) => !x.zaak && vind(x));
    if (!c) return { error: 'de reactie staat er niet meer' };
    if (lijst.some((x) => x.zaak === supplier.code && x.antwoordOp === sleutel)) return { error: 'de zaak heeft hier al op geantwoord' };
    let id = Date.now();
    while (lijst.some((x) => x.id === id)) id++;
    // `op` nest het antwoord onder de reactie; een oude reactie zonder id krijgt het eronder als gewone reactie
    lijst.push({ id, who: supplier.name, zaak: supplier.code, tier: 'partner', text: tekst, lang: 'nl',
      at: new Date().toISOString(), op: c.id != null ? c.id : null, antwoordOp: sleutel, noemt: [] });
    save();
    return { ok: true, reactie: c };
  }

  return { posts, geplandVan, planPost, neemTerug, antwoordOnder };
};
