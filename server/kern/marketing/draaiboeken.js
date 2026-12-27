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
      in de uitkomst; de codenamen gaan alleen naar RTMAIL. Onder de vijf staat
      er "minder dan 5" (../kleinaantal.js): een klein getal wijst een mens aan.
      Vallen er maar een paar klanten binnen de regel of juist erbuiten, dan staat
      er helemaal geen aantal: zie `aantalDicht` in ./draaiboekregels.js.
   4. DE STAND VAN GISTEREN. De zaak ziet elke bon met codenaam binnenkomen. Telde de
      regel met de aankopen van nu, dan versprong het aantal bij Nurture op het moment
      dat Anna haar tweede bon kreeg, en zei het of zij zich aanmeldde. Een regel kijkt
      daarom naar de aankopen tot en met gisteren, ook bij het versturen: anders zegt het
      verschil tussen de telling vooraf en het aantal in de uitkomst het alsnog. De
      toestemming telt wel van nu: wie zich net afmeldde, krijgt niets.

   De afmeldregel zet de uitgang onder elke mail bij het verzenden (zie
   AFMELDREGEL); hij staat niet in het concept, zodat aanpassen op de balie hem
   niet kan weghalen. */
'use strict';
const klein = require('../kleinaantal');
const tijdzone = require('../tijdzone');
const { DAGEN, DRAAIBOEKEN, vandaagHuis, valtIn, aantalDicht, maat } = require('./draaiboekregels');

const AFMELDREGEL = 'U krijgt dit bericht omdat u zich aanmeldde voor post van deze zaak. ' +
  'Afmelden kan altijd in Mijn Mall, onder Post van zaken.';

module.exports = ({ schoon, dossier, balie, aanmelding, klanten, vandaag, brief }) => {
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));
  const { teLang } = require('./uitgangregels');
  const dag = vandaag || vandaagHuis;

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

  const boekVan = (code) => (klanten ? klanten(code, tijdzone.plusDagen(dag(), -1)) : null);
  function vallen(regel, aangemeld, klantenboek) {
    const d = dag(), boek = new Map((klantenboek || []).map((k) => [k.codenaam, k]));
    return aangemeld.filter((c) => valtIn(regel, boek.get(c) || null, d));
  }

  /* Wie krijgt de mail: wie NU aangemeld is en met de aankopen tot en met gisteren in
     de regel valt. Allemaal; hoeveel er in een keer passen, regelt de uitgang (`max`). De
     codenamen verlaten deze module alleen naar die uitgang (via de balie); elk scherm
     krijgt een telling. */
  function ontvangers(code, regel) {
    const r = draaiboekRegel(regel || {});
    return r.error ? [] : vallen(r.regel, aanmelding.aangemeld(code), boekVan(code));
  }

  /* Wat een scherm van de zaak over deze regel mag weten, in cijfers en in een zin. */
  function telling(code, regel) {
    const aangemeld = aanmelding.stand(code), klantenboek = boekVan(code), van = aangemeld.length;
    const n = vallen(regel, aangemeld, klantenboek).length, dicht = aantalDicht(regel, klantenboek, dag());
    const vol = maat(regel, { n, dicht, totaal: van, klanten: klantenboek, dag: dag() });
    const totaal = klein.woorden(van, 'aangemeld') + ' in totaal.' + (vol && ' E' + vol.slice(1) + '.');
    return { aantal: dicht ? null : klein.getal(n), aangemeld: klein.getal(van),
      tekst: !van ? 'Er was gisteren nog niemand aangemeld voor post van uw zaak.'
        : dicht ? 'Wij noemen geen aantal, want ' + klein.TE_WEINIG + '. De mail gaat naar wie zich aanmeldde en in de regel valt. Stand van gisteren: ' + totaal
          : 'Stand van gisteren: ' + klein.woorden(n, 'aangemelde klanten') + ' in deze regel; ' + totaal };
  }

  /* De rem op de nieuwsbrief, samen met de PR-kamer (./nieuwsbrief.js); null als hij niet geldt. */
  const remVan = (code, regel) => (brief && regel.draaiboek === 'nieuwsbrief' ? brief.rem(code) : null);

  function tel(code, body) {
    const r = draaiboekRegel(body);
    if (r.error) return r;
    const t = telling(code, r.regel), rem = t.aangemeld !== 0 && remVan(code, r.regel);
    return { ok: true, regel: r.regel, ...t, ...(rem ? { tekst: t.tekst + ' ' + rem.error } : {}) };
  }

  /* Een draaiboek starten: een voorstel op de balie, met de regel erop. */
  function start(code, body, door) {
    const b = body || {};
    const r = draaiboekRegel(b);
    if (r.error) return r;
    const d = dossier.huidig(code);
    if (!d) return { error: 'Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', status: 409 };
    if (!d.uitgangen.includes('rtmail')) return { error: 'Zet RTMAIL eerst aan als uitgang in het merkdossier.', status: 400 };
    const rem = remVan(code, r.regel);
    if (rem) return rem;
    const lang = teLang(b.onderwerp, 120, 'Het onderwerp') || teLang(b.kern, 1500, 'De kern van de boodschap');
    if (lang) return lang;
    const onderwerp = scho(b.onderwerp, 120);
    const kern = scho(b.kern, 1500);
    if (!onderwerp || !kern) return { error: 'Geef het draaiboek een onderwerp en de kern van de boodschap.', status: 400 };
    const groet = (d.voice && d.voice.aanspreekvorm) === 'je' ? ['Hoi,', 'Tot snel,'] : ['Beste gast,', 'Met vriendelijke groet,'];
    const concept = ['Onderwerp: ' + onderwerp, '', groet[0], '', kern, '', groet[1]].join('\n');
    const v = balie.voorstel(code, { soort: 'mail', uitgang: 'rtmail', concept, agent: 'Draaiboek ' + DRAAIBOEKEN[r.regel.draaiboek].naam }, door, { regel: r.regel });
    if (v.error) return v;
    const { aantal, tekst } = telling(code, r.regel);
    return { ...v, aantal, tekst };
  }

  function lijst(code) {
    return {
      ok: true,
      aangemeld: klein.getal(aanmelding.stand(code).length),
      dagen: DAGEN,
      draaiboeken: Object.entries(DRAAIBOEKEN).map(([id, x]) => ({ id, naam: x.naam, uitleg: x.uitleg }))
    };
  }

  return { lijst, tel, start, ontvangers, draaiboekRegel };
};

module.exports.AFMELDREGEL = AFMELDREGEL;
module.exports.aantalDicht = aantalDicht;
