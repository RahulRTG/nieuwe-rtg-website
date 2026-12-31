/* Toestelbinding bewijst bezit van een browsersleutel binnen een bestaande
   sessie; het is geen inlog en geen bewijs van een persoon. De browser bewaart
   de private sleutel niet-exporteerbaar. Scripts op dezelfde origin kunnen
   die sleutel wel gebruiken: dit beschermt niet tegen een gecompromitteerd toestel.

   Binding is een zichtbare gebruikershandeling, geen passieve vingerafdruk.
   Het toestelregister bezit publieke sleutels en toestelnaam; de sessie draagt
   alleen de binding. Een afzonderlijke naam-encryptiesleutel wordt meegetekend.
   Toestel en sessiecontext worden onder dezelfde collectiegrendel bijgewerkt.
   Intrekking sluit verdere toestelbewijzen; de aanroepende route sluit sessies. */
'use strict';

const { createHash } = require('crypto');
const { idVan, schoneJwk, klopt, naamJwkVan, bindingTekst } = require('./toestelsleutels');
const klok = require('../../lib/klok');

/* Een uitdaging leeft kort. Hij hoeft alleen de reis naar de browser en terug te
   overleven; alles daarboven is een venster waarin een onderschepte handtekening
   opnieuw bruikbaar is. */
const UITDAGING_MS = 2 * 60 * 1000;
const grens = require('./toestelgrens');
const MAX_PER_LID = grens.MAX_ACTIEF;

function maakToestellen({ db, save, bewerkCollectie }) {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/identiteit',
    bezit: { toestelregister: 'kaart', toesteluitdaging: 'kaart' } });
  const kijk = () => eigen.kijk('toestelregister');

  const sleutelVan = (lidKey, toestelId) => String(lidKey) + '|' + String(toestelId);
  const geldigeId = (v) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);

  /* De naam is invoer van een mens en gaat naar een scherm. Stuurtekens eruit,
     lengte begrensd; het ontsnappen zelf doet de laag die toont. */
  const STUURTEKENS = new RegExp('[\\u0000-\\u001f\\u007f]', 'g');
  const schoneNaam = (n) => {
    const s = String(n == null ? '' : n).replace(STUURTEKENS, '').trim().slice(0, 40);
    return s || null;
  };

  const { uitdaging, pakUitdaging } = require("./toesteluitdaging")({ bewerkCollectie, UITDAGING_MS });

  /* ---- binden: de handtekening controleren ---- */
  /* `voor({ toestelId, bindingId })` -- optioneel -- draait NA de controle van
     de handtekening en VOOR het toestel wordt opgeschreven, zonder await
     ertussen. Geeft hij { weiger }, dan wordt er niets opgeschreven en komt
     { geweigerd: true, ... } terug. Zo bindt de route de SESSIE en registreert
     hij het TOESTEL in een stap: twee gelijktijdige eerste bindingen konden
     anders allebei hun toestel op het account zetten terwijl de sessiebinding
     er maar een aannam (test/toestelbinding-race.test.js). */
  async function bind(lidKey, jwkRuw, handtekeningB64, naam, { voor, naamJwk: naamRuw } = {}) {
    if (!lidKey) return { error: 'Geen sessie.' };
    const jwk = schoneJwk(jwkRuw);
    if (!jwk) return { error: 'Die sleutel herkennen wij niet als een P-256 publieke sleutel.' };
    const naamJwk = naamRuw === undefined ? null : await naamJwkVan(naamRuw, jwk);
    if (naamRuw !== undefined && !naamJwk) return { error: 'Ongeldige afzonderlijke encryptiesleutel.' };
    const nonce = await pakUitdaging(lidKey);
    if (!nonce) return { error: 'De uitdaging is verlopen. Probeer het opnieuw.' };
    let handtekening;
    try { handtekening = Buffer.from(String(handtekeningB64 || ''), 'base64url'); }
    catch (e) { return { error: 'Onleesbare handtekening.' }; }
    if (!handtekening.length || handtekening.length > 256) return { error: 'Onleesbare handtekening.' };

    const ok = await klopt(jwk, bindingTekst(nonce, naamJwk), handtekening);
    if (!ok) return { error: 'De handtekening klopt niet bij deze sleutel.' };

    const toestelId = idVan(jwk);
    const k = sleutelVan(lidKey, toestelId);
    const nu = klok.datum().toISOString();
    return bewerkCollectie({ toestelregister: 'kaart', sessiecontext: 'kaart' }, staat => {
    const register = staat.toestelregister;
    const bestaand = register[k];
    if (bestaand && bestaand.naamJwk && naamJwk && idVan(bestaand.naamJwk) !== idVan(naamJwk))
      return { error: 'De encryptiesleutel van dit toestel kan niet stil worden vervangen.' };
    /* Een INGETROKKEN toestel komt niet stilletjes terug. Het lid heeft dit
       toestel bewust weggezet; opnieuw binden zonder dat te zeggen zou die
       handeling ongedaan maken zonder dat iemand het ziet. */
    if (bestaand && bestaand.ingetrokkenOp) {
      return { error: 'Dit toestel heeft u eerder ingetrokken. Neem het bewust opnieuw op als u het weer wilt vertrouwen.',
        ingetrokken: true, toestelId };
    }
    if (!bestaand && grens.intrekkingenVol(register, lidKey))
      return { error: 'Er zijn te veel ingetrokken toestellen om er een bij te nemen. Neem contact op met RTG.', vol: true };
    /* De bindingId hoort bij dit BEWIJS en niet bij het toestel: hij zegt "deze
       handtekening, op dit moment". Zo kan een sessie later laten zien met welk
       bewijs zij gebonden werd, en niet alleen aan welk toestel. */
    const bindingId = createHash('sha256').update(toestelId + '|' + nonce).digest('hex').slice(0, 32);
    if (typeof voor === 'function') {
      const v = voor({ toestelId, bindingId, sessiecontext: staat.sessiecontext }) || {};
      if (v.weiger) return Object.assign({ geweigerd: true, toestelId }, v);
    }
    register[k] = {
      lidKey: String(lidKey), toestelId, jwk,
      naamJwk: naamJwk || (bestaand && bestaand.naamJwk) || null,
      naam: schoneNaam(naam) || (bestaand && bestaand.naam) || null,
      gebondenOp: (bestaand && bestaand.gebondenOp) || nu,
      laatstBewezenOp: nu,
      ingetrokkenOp: null
    };
    grens.ruimActief(register, lidKey, k);
    return { ok: true, toestelId, bindingId, nieuw: !bestaand, naam: register[k].naam };
    });
  }

  function noem(lidKey, toestelId, naam) {
    if (!geldigeId(toestelId)) return { error: 'Onbekend toestel.' };
    return bewerkCollectie('toestelregister', register => {
    const r = register[sleutelVan(lidKey, toestelId)];
    if (!r || r.ingetrokkenOp) return { error: 'Onbekend toestel.' };
    const n = schoneNaam(naam);
    if (!n) return { error: 'Geef het toestel een naam van maximaal 40 tekens.' };
    r.naam = n;
    return { ok: true, naam: n };
    });
  }

  /* HET INTREKKEN VAN EEN TOESTEL SLUIT GEEN SESSIE. Dat is met opzet: de twee
     horen bij elkaar maar zijn niet hetzelfde, en de route die dit aanroept
     sluit de sessies er zelf bij. Zou dit bestand dat doen, dan zat er een
     sessie-intrekking verstopt in een naamloos registerbestand. */
  function trekIn(lidKey, toestelId) {
    if (!geldigeId(toestelId)) return { error: 'Onbekend toestel.' };
    return bewerkCollectie('toestelregister', register => {
    const r = register[sleutelVan(lidKey, toestelId)];
    if (!r || r.ingetrokkenOp) return { error: 'Onbekend toestel.' };
    r.ingetrokkenOp = klok.datum().toISOString();
    return { ok: true, toestelId };
    });
  }

  /* De naam die het scherm toont. Geeft null bij een onbekend of ingetrokken
     toestel -- nooit een gok, want dan staat er "MacBook" bij iets anders. */
  function naamVan(lidKey, toestelId) {
    if (!geldigeId(toestelId)) return null;
    const r = kijk()[sleutelVan(lidKey, toestelId)];
    return r && !r.ingetrokkenOp ? (r.naam || null) : null;
  }

  /* De publieke sleutel van een toestel, voor het controleren van een
     bezitsbewijs. Alleen de PUBLIEKE helft -- er is er ook maar een, want de
     private helft heeft dit huis nooit gezien en kan het toestel niet verlaten.
     Per lid, zodat hetzelfde toestel bij een ander lid niets oplevert, en null
     bij een ingetrokken toestel: dan hoort een bewijs juist te falen. */
  function publiekeSleutelVan(lidKey, toestelId, doel) {
    if (!geldigeId(toestelId)) return null;
    const r = kijk()[sleutelVan(lidKey, toestelId)];
    return r && !r.ingetrokkenOp ? (doel === 'naamdeling' ? r.naamJwk || null : r.jwk) : null;
  }

  function lijst(lidKey) {
    return Object.values(kijk())
      .filter(r => r.lidKey === String(lidKey) && !r.ingetrokkenOp)
      .map(r => ({ toestelId: r.toestelId, naam: r.naam, gebondenOp: r.gebondenOp, laatstBewezenOp: r.laatstBewezenOp }))
      .sort((a, b) => new Date(b.laatstBewezenOp) - new Date(a.laatstBewezenOp));
  }

  const wisLid = (k) => grens.wisToestellen(eigen.kijk('toestelregister'), eigen.kijk('toesteluitdaging'), k);

  return { uitdaging, bind, noem, trekIn, naamVan, publiekeSleutelVan, lijst, wisLid, idVan, UITDAGING_MS, MAX_PER_LID };
}

module.exports = { maakToestellen };
