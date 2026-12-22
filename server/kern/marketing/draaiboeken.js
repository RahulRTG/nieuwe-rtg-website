/* DRAAIBOEKEN VOOR NURTURE, WIN-BACK EN DE NIEUWSBRIEF (MARKETING.md par. 4, stap 5).

   Een draaiboek is hier een REGEL, geen profiel (besluit par. 3.2a): een vraag
   aan het klantenboek en de aanmeldingen op het moment dat hij gesteld wordt.
   Er wordt geen label, geen score en geen segmentlijst per persoon bewaard. Op
   het voorstel staat alleen de regel zelf (welk draaiboek, hoeveel dagen); wie
   erin valt, wordt bij het verzenden opnieuw geteld.

   DRIE GRENZEN.
   1. ALLEEN WIE ZICH AANMELDDE (./aanmelding.js). Kopen is geen toestemming.
      Een klant die niet aangemeld is, valt in geen enkel draaiboek, hoe lang
      hij ook wegbleef.
   2. OP VERZOEK VAN DE MANAGER, NIETS VANZELF. Er is geen planner: de manager
      start een draaiboek, er komt een voorstel op de balie, en pas zijn
      goedkeuring verstuurt. Daarom staan deze draaiboeken hier en niet in
      kern/automatisering.js: die draaiboeken versturen zonder mens ertussen.
   3. DE ZAAK ZIET EEN AANTAL, NOOIT NAMEN. Een telling vooraf en een telling
      in de uitkomst; de codenamen gaan alleen naar RTMAIL.

   De afmeldregel zet de uitgang onder elke mail bij het verzenden (zie
   AFMELDREGEL); hij staat niet in het concept, zodat aanpassen op de balie hem
   niet kan weghalen. */
'use strict';

const DAGEN = Object.freeze([60, 90, 180]);

const DRAAIBOEKEN = Object.freeze({
  winback: Object.freeze({
    naam: 'Win-back',
    uitleg: 'Aangemelde klanten die al een tijd niets kochten.',
    /* k: de klantregel uit het klantenboek, of null als het lid nooit kocht */
    valt: (k, grens) => !!(k && k.laatste && k.laatste <= grens)
  }),
  nurture: Object.freeze({
    naam: 'Nurture',
    uitleg: 'Aangemelde leden die nog nooit of pas een keer kochten.',
    valt: (k) => !k || (Number(k.aantal) || 0) <= 1
  }),
  /* De Newsletter-agent: dezelfde regel zonder filter -- iedereen die zich
     aanmeldde, en niemand anders. Volgen op De Salon telt ook hier niet. */
  nieuwsbrief: Object.freeze({
    naam: 'Nieuwsbrief',
    uitleg: 'Alle leden die zich aanmeldden voor post van deze zaak.',
    valt: () => true
  })
});

const AFMELDREGEL = 'U krijgt dit bericht omdat u zich aanmeldde voor post van deze zaak. ' +
  'Afmelden kan altijd in Mijn Mall, onder Post van zaken.';

const MAX_ONTVANGERS = 1000;

module.exports = ({ schoon, dossier, balie, aanmelding, klanten, vandaag }) => {
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));
  const tijdzone = require('../tijdzone');
  const klok = require('../../lib/klok');
  const dag = vandaag || (() => tijdzone.datumIn(klok.datum()));

  /* Een regel uit invoer: alleen wat in de vaste lijsten staat. */
  function draaiboekRegel(b) {
    const id = String((b && b.draaiboek) || '');
    if (!Object.prototype.hasOwnProperty.call(DRAAIBOEKEN, id)) return { error: 'Kies een draaiboek: winback, nurture of nieuwsbrief.', status: 400 };
    if (id === 'winback') {
      const d = Number(b.dagen);
      if (!DAGEN.includes(d)) return { error: 'Kies hoe lang iemand wegbleef: ' + DAGEN.join(', ') + ' dagen.', status: 400 };
      return { regel: { draaiboek: id, dagen: d } };
    }
    return { regel: { draaiboek: id } };
  }

  /* Wie valt NU in de regel. De codenamen verlaten deze module alleen naar de
     uitgang (via de balie); elk scherm krijgt `tel`. */
  function ontvangers(code, regel) {
    const r = draaiboekRegel(regel || {});
    if (r.error) return [];
    const db = DRAAIBOEKEN[r.regel.draaiboek];
    const grens = r.regel.dagen ? tijdzone.plusDagen(dag(), -r.regel.dagen) : null;
    const boek = new Map((klanten ? (klanten(code) || []) : []).map((k) => [k.codenaam, k]));
    return aanmelding.aangemeld(code).filter((c) => db.valt(boek.get(c) || null, grens)).slice(0, MAX_ONTVANGERS);
  }

  function tel(code, body) {
    const r = draaiboekRegel(body);
    if (r.error) return r;
    return { ok: true, regel: r.regel, aantal: ontvangers(code, r.regel).length, aangemeld: aanmelding.aangemeld(code).length };
  }

  /* Een draaiboek starten: een voorstel op de balie, met de regel erop. */
  function start(code, body, door) {
    const b = body || {};
    const r = draaiboekRegel(b);
    if (r.error) return r;
    const d = dossier.huidig(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    if (!d.uitgangen.includes('rtmail')) return { error: 'Zet RTMAIL eerst aan als uitgang in het merkdossier.', status: 400 };
    const onderwerp = scho(b.onderwerp, 120);
    const kern = scho(b.kern, 1500);
    if (!onderwerp || !kern) return { error: 'Geef het draaiboek een onderwerp en de kern van de boodschap.', status: 400 };
    const groet = (d.voice && d.voice.aanspreekvorm) === 'je' ? ['Hoi,', 'Tot snel,'] : ['Beste gast,', 'Met vriendelijke groet,'];
    const concept = ['Onderwerp: ' + onderwerp, '', groet[0], '', kern, '', groet[1]].join('\n');
    const v = balie.voorstel(code, { soort: 'mail', uitgang: 'rtmail', concept, agent: 'Draaiboek ' + DRAAIBOEKEN[r.regel.draaiboek].naam }, door, { regel: r.regel });
    if (v.error) return v;
    return { ...v, aantal: ontvangers(code, r.regel).length };
  }

  function lijst(code) {
    return {
      ok: true,
      aangemeld: aanmelding.aangemeld(code).length,
      dagen: DAGEN,
      draaiboeken: Object.entries(DRAAIBOEKEN).map(([id, x]) => ({ id, naam: x.naam, uitleg: x.uitleg }))
    };
  }

  return { lijst, tel, start, ontvangers, draaiboekRegel };
};

module.exports.AFMELDREGEL = AFMELDREGEL;
module.exports.DRAAIBOEKEN = DRAAIBOEKEN;
module.exports.DAGEN = DAGEN;
