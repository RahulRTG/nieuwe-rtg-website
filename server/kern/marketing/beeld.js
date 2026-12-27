/* WELK BEELD EEN ZAAK BIJ EEN SALON-POST MAG ZETTEN (de Graphic Designer,
   MARKETING.md par. 6.6a).

   Een foto in een Salon-post van een zaak is daarmee voor iedereen leesbaar, ook
   zonder inlog (media/openbare-plekken.js, klasse 'salon-zaak'). De manager kiest
   daarom uit een lijst, en de server neemt nooit een pad of een naam uit het
   verzoek over. Tot 22 december 2026 keurde hij alleen de vorm van het pad: wie
   een bestandsnaam kende, kon er andermans privefoto openbaar mee maken, zonder
   naam of met een verzonnen naam eronder.

   DRIE BRONNEN, EN VERDER NIETS:
   - eigen: de foto's op de pagina van de zaak en bij haar eigen Salon-posts;
   - salon: beeld dat een andere zaak voor iedereen op De Salon zette, altijd met
     haar naam eronder (haar Salon-pagina is haar etalage, ../salonpromo.js);
   - campagne: het beeld dat RTG zelf maakte.

   GEEN FOTO'S VAN LEDEN, ook niet als RTG die uitlichtte. Het vinkje dat een lid
   zet zegt: "als beeld op de site en in de campagne" van RTG
   (../onboarding/meebouwen.js). Reclame van een zaak staat daar niet bij. Een foto
   die in een post van een lid staat is van dat lid, ook als een zaak hem eerder
   al plaatste.

   Leent een zaak een foto, dan draagt haar post `photoVan` (../../routes/supplier/
   salon/publiceren.js). Zo houdt een derde zaak de naam van de maker, en niet die
   van wie hem het laatst leende. */
'use strict';
const { KLASSEN } = require('../../media/openbare-plekken');
const { CAMPAGNE } = require('../salonpromo');

const EIGEN_MAX = 12;
const SALON_MAX = 24;
const MEDIA = /^\/media\/[A-Za-z0-9._-]+$/;

module.exports = ({ fotos, posts }) => {
  /* Alles wat deze zaak nu mag gebruiken: elk pad een keer, eigen beeld eerst. */
  function alles(code) {
    const uit = new Map();
    const voeg = (src, naam, bron) => { if (typeof src === 'string' && !uit.has(src)) uit.set(src, { src, naam, bron }); };
    const media = (src) => typeof src === 'string' && MEDIA.test(src);
    const rij = posts() || [];
    const open = new Set();
    KLASSEN['salon-zaak'].vind({ posts: rij }, (ref) => open.add(ref));
    const vanLeden = new Set();
    for (const p of rij) if (p && p.partner !== true) for (const src of [p.photo, ...(p.media || []).map((m) => m && m.src)]) vanLeden.add(src);
    const vanZaken = rij.filter((p) => p && p.partner === true && media(p.photo) && open.has(p.photo) && !vanLeden.has(p.photo));
    for (const src of fotos(code) || []) if (media(src)) voeg(src, null, 'eigen');
    for (const p of vanZaken) if (p.partnerCode === code && !p.photoVan) voeg(p.photo, null, 'eigen');
    for (const p of vanZaken) voeg(p.photo, String(p.photoVan || p.author || 'De Salon').slice(0, 60), 'salon');
    for (const src of CAMPAGNE) voeg(src, null, 'campagne');
    return uit;
  }

  /* De keuzelijst op het scherm. */
  function keuze(code) {
    const rij = [...alles(code).values()];
    const van = (bron, max) => rij.filter((b) => b.bron === bron).slice(0, max);
    return { ok: true, beelden: [...van('eigen', EIGEN_MAX), ...van('salon', SALON_MAX), ...van('campagne', CAMPAGNE.length)],
      grens: 'Uw eigen foto\'s, beeld van andere zaken op De Salon (altijd met hun naam) en het campagnebeeld van RTG. ' +
        'Geen foto\'s van leden: die gaven alleen toestemming voor de site en de campagne van RTG.' };
  }

  /* Een gekozen beeld, met de naam van de bron. Null als deze zaak het nu niet mag gebruiken. */
  function kies(code, src) {
    const b = alles(code).get(String(src || ''));
    return b ? { src: b.src, naam: b.naam } : null;
  }

  return { keuze, kies };
};
