/* DE SALON-UITGANGEN VAN DE MARKETINGBALIE (deelmodule van ./marketing.js; de
   andere uitgangen staan in ./marketing-uitgangen.js).

   `salon` plaatst een goedgekeurde post via dezelfde functies als
   /api/supplier/salon/post (./salon/publiceren.js): zelfde voorwaarden, zelfde
   lengte, zelfde melding aan de volgers. Staat de Salon uit of is het profiel niet
   compleet, dan weigert hij met die reden.
   - Met een moment in de toekomst gaat de post naar de PR-klok (./prplus-klok.js), in
     de lijst van de PR-kamer. Hij is dan GEPLAND en nog niet geplaatst. `stand`
     zegt later hoe het ermee staat en `terug` haalt hem er weer af; de balie
     bewaart daar zelf geen tweede waarheid over (kern/marketing/balie-stand.js).
   - Met beeld gaat die foto mee, en "Beeld: Uit De Salon · naam" als het beeld van
     een andere zaak komt. Welk beeld mag, zegt kern/marketing/beeld.js; de balie
     vraagt het via `uitgangen.salon.beeld`.

   `salonreacties` zet het antwoord van de zaak onder de reactie van het lid, als die
   er nog staat en de zaak nog niet antwoordde. `op` is het id van de reactie (zo nest
   De Salon het antwoord); een oude reactie zonder id krijgt een gewone reactie eronder.
   `antwoordOp` onthoudt welke het was. */
'use strict';
const klok = require('../../lib/klok');
const tijdzone = require('../../kern/tijdzone');
const { metNaam, LENGTE } = require('../../kern/marketing/uitgangregels');
const { reactieSleutel } = require('../../kern/marketing/studio');
const { keur } = require('../../kern/veilig');

/* Een moment zoals het bij de zaak op de klok staat, niet in UTC. */
function momentTekst(iso, zaak) {
  const zone = tijdzone.zaakZoneOfHuis(zaak);
  const [j, m, d] = tijdzone.datumIn(iso, zone).split('-').map(Number);
  return d + '-' + m + '-' + j + ' om ' + tijdzone.hhmmIn(iso, zone) + ' uur';
}

module.exports = (kern, uitgangen, deuren) => {
  const { findSupplier } = kern;
  const salonPost = (deuren && deuren.salon) || null;
  const posts = () => (salonPost ? salonPost.posts() : []);
  const zaak = (code) => findSupplier(code) || null;
  const beeld = require('../../kern/marketing/beeld')({ posts,
    fotos: (code) => { const s = zaak(code); return (s && Array.isArray(s.photos)) ? s.photos : []; } });
  const campagnes = (code) => (salonPost ? salonPost.geplandVan(code) : []);
  const ONBEKEND = { error: 'de zaak van dit voorstel is niet bekend' };

  uitgangen.salon = (code, v, aanroep) => {
    const z = aanroep && aanroep.supplier;
    if (!z || z.code !== code) return ONBEKEND;
    if (!salonPost) return { error: 'De Salon is niet aangereikt aan de balie' };
    const nee = salonPost.klaar(z);
    if (nee) return { error: nee.error };
    const post = { text: metNaam(v.concept, v.beeld), photo: v.beeld ? v.beeld.src : null, photoVan: v.beeld ? v.beeld.naam : null };
    const t = v.moment ? Date.parse(v.moment) : NaN;
    if (Number.isFinite(t) && t > klok.nu() + 60000) {
      const op = new Date(t).toISOString();
      const r = salonPost.planPost(z, aanroep.actor, { ...post, op, balie: v.id });
      return r.error ? { error: r.error } : { ok: true, gepland: op, uitkomst: 'ingepland op De Salon voor ' + momentTekst(op, z) };
    }
    const r = salonPost.plaats(z, aanroep.actor, post);
    return r.error ? { error: r.error } : { ok: true, uitkomst: 'geplaatst op De Salon' + (v.beeld ? ', met beeld' : ''), verwijzing: { soort: 'salon', id: r.postId } };
  };
  uitgangen.salon.beeld = beeld.kies;
  uitgangen.salon.stand = (code, v) => {
    const c = campagnes(code).find((x) => x.balie === v.id);
    return c ? { stand: c.status, op: c.publiceerOp, reden: c.reden, id: c.postId, geplaatstOp: c.geplaatstOp } : null;
  };
  uitgangen.salon.terug = (code, v, aanroep) => {
    const z = aanroep && aanroep.supplier;
    return !z || z.code !== code || !salonPost ? ONBEKEND : salonPost.neemTerug(z, aanroep.actor, v.id);
  };

  uitgangen.salonreacties = (code, v, aanroep) => {
    const [postId, sleutel] = String((v.reactie || {}).id || '').split(':');
    const z = (aanroep && aanroep.supplier) || zaak(code);
    if (!z || z.code !== code || !salonPost) return ONBEKEND;
    const tekst = String(v.concept || '').trim();
    if (tekst.length > LENGTE.salonreacties) return { error: 'een antwoord op De Salon is hooguit ' + LENGTE.salonreacties + ' tekens' };
    const k = keur(tekst);
    if (!k.ok) return { error: k.reden };
    const r = salonPost.antwoordOnder(z, postId, (x) => reactieSleutel(x) === sleutel, tekst, sleutel);
    if (r.error) return { error: r.error };
    const c = r.reactie;
    try { if (c.key && typeof kern.notify === 'function') kern.notify(c.key, { title: 'De Salon', body: z.name + ' antwoordde op je reactie.' }); } catch (e) {}
    return { ok: true, uitkomst: 'als antwoord onder de reactie gezet' };
  };

  return { posts, zaak, beeld, campagnes, moment: (code, iso) => momentTekst(iso, zaak(code)) };
};
