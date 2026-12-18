/* Salon (deelmodule): EEN POST PLAATSEN NAMENS DE ZAAK, op een plek.

   Twee deuren komen hier uit: /api/supplier/salon/post (de manager schrijft
   zelf) en de marketingbalie (de manager keurt een voorstel goed,
   routes/supplier/marketing.js). Beide moeten precies hetzelfde doen -- dezelfde
   lengte, hetzelfde venster, dezelfde melding aan de volgers -- en daarom staat
   het hier en niet twee keer.

   `klaar(supplier)` is de vraag of de zaak mag publiceren (Salon-marketing aan
   in de boardroom, profiel compleet); de HTTP-vorm daarvan staat in ../salon.js.
   Wie er publiceert (de manager) bewaakt de aanroeper. */
'use strict';

const LENGTE = 600;

module.exports = (kern) => {
  const { broadcastSync, db, talen, logActivity, salonNaarVolgers, save, sseToOffice, zaakFunctieAan } = kern;
  const { salon } = kern.salonZaak;
  const { salonProfielCompleet } = kern.salonZaak;

  function klaar(supplier) {
    if (!zaakFunctieAan(supplier, 'salon')) {
      return { error: 'Salon-marketing staat uit in uw boardroom. Zet het aan om te publiceren.', status: 409 };
    }
    if (!salonProfielCompleet(supplier)) {
      return { error: 'Vul eerst uw Salon-profiel in (een bio en een profielfoto). De Salon is de plek voor uw marketing, producten en folders.', status: 409 };
    }
    return null;
  }

  function plaats(supplier, actor, { text, photo, lang } = {}) {
    const tekst = String(text || '').trim().slice(0, LENGTE);
    if (!tekst) return { error: 'Schrijf eerst een tekst.', status: 400 };
    const post = {
      id: Date.now(),
      author: supplier.name, tier: 'partner', partner: true, partnerCode: supplier.code,
      place: supplier.city, visual: null, photo: photo || null,
      text: tekst, lang: talen.taalVan(lang), momentType: 'moment', publiek: 'iedereen',
      at: new Date().toISOString(),
      baseLikes: 0, likedBy: {}, comments: []
    };
    db.data.posts.unshift(post);
    salon.kap();   // het venster: een grens, op een plek (kern/salon)
    save();
    logActivity(supplier.code, actor, 'publiceerde op De Salon');
    salonNaarVolgers(supplier, tekst);
    broadcastSync(['rtg', 'lifestyle', 'business'], 'salon');
    sseToOffice('sync', { scope: 'salon' });
    return { ok: true, postId: post.id };
  }

  return { klaar, plaats, LENGTE };
};
