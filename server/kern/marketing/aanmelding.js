/* POST VAN EEN ZAAK: WIE HEEFT ZICH AANGEMELD (MARKETING.md par. 3.2, besluit
   van de eigenaar van 20 december 2026: alleen na aanmelding).

   Een draaiboekmail van een zaak gaat alleen naar een lid dat zich ZELF voor
   post van die zaak heeft aangemeld. Kopen is geen aanmelding, volgen op De
   Salon ook niet: toestemming is een eigen handeling, per zaak, en het lid
   trekt haar in met dezelfde knop.

   WAT HIER STAAT EN WAT NIET.
   - Per zaak per codenaam: aan of uit, en wanneer. Het moment van aanmelden
     blijft staan na afmelden: dat is het bewijs dat er ooit toestemming was en
     wanneer ze eindigde. Daarnaast `voor`: stond het lid aangemeld aan het begin van
     de dag van zijn laatste wijziging? Er staat geen reden, geen score en geen label.
   - Een zaak ziet hier nooit WIE er aangemeld is, alleen hoeveel; de namen
     gaan pas bij het verzenden mee, en dan alleen naar RTMAIL.
   - Codenaam, nooit een echte naam (privacy by design).

   ELKE WIJZIGING STAAT OOK IN EEN GEKETEND JOURNAAL (`zaakpostjournaal`, per
   codenaam), op de hashketen van het huis (server/lib/keten.js). Toestemming
   is iets wat je achteraf moet kunnen aantonen: wie een aanmelding stil
   terugzet of een afmelding weghaalt, breekt de keten op een aanwijsbaar punt.
   Het journaal is van het lid; een zaak leest het niet. Een herhaling die niets
   verandert, schrijft ook geen regel.

   Dit bestand bezit `zaakpost` en `zaakpostjournaal`; lezen schept niets.
   Bij "verwijder mijn gegevens" gaan beide weg (`vergeet`). */
'use strict';

const MAX_PER_LID = 500;
const MAX_JOURNAAL = 2000;
const keten = require('../../lib/keten');
const tijdzone = require('../tijdzone');

module.exports = ({ db, save }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/aanmelding', bezit: { zaakpost: 'kaart', zaakpostjournaal: 'kaart' } });
  const { datum } = require('../../lib/klok');
  const nu = () => datum().toISOString();
  const schoon = (t) => String(t == null ? '' : t).trim().slice(0, 80);

  /* Was dit lid gisteravond aangemeld? Wijzigde er vandaag niets, dan is dat de stand van
     nu. Anders zegt `voor` hoe de dag begon, hoe vaak de knop daarna ook ging. Een rij van
     voor 27 december 2026 heeft geen `voor`; dan beslist het moment van aanmelden. */
  function gisteravondAan(rij, dag) {
    const eerder = (t) => !t || tijdzone.datumIn(new Date(t)) < dag;
    if (eerder(rij.aan ? rij.op : rij.af)) return !!rij.aan;
    return rij.voor === undefined ? eerder(rij.op) : rij.voor;
  }
  const vandaag = () => tijdzone.datumIn(datum());

  /* Zet de aanmelding van een lid voor een zaak aan of uit. */
  function zet(zaakCode, codenaam, aan) {
    const z = schoon(zaakCode), c = schoon(codenaam);
    if (!z || !c) return { error: 'Voor welke zaak en welk lid?', status: 400 };
    const huidig = (eigen.kijk('zaakpost')[z] || {})[c];
    if (aan && !(huidig && huidig.aan)) {
      const telling = Object.values(eigen.kijk('zaakpost')).filter((per) => per[c] && per[c].aan).length;
      if (telling >= MAX_PER_LID) return { error: 'U bent al voor ' + MAX_PER_LID + ' zaken aangemeld.', status: 409 };
    }
    if (!aan && !(huidig && huidig.aan)) return { ok: true, aan: false };
    if (aan && huidig && huidig.aan) return { ok: true, aan: true, sinds: huidig.op };
    const alles = eigen.bak('zaakpost');
    const per = (alles[z] = alles[z] || {});
    const voor = !!huidig && gisteravondAan(huidig, vandaag());
    per[c] = aan ? { aan: true, op: nu(), af: null, voor } : { ...per[c], aan: false, af: nu(), voor };
    const jr = eigen.bak('zaakpostjournaal');
    keten.noteerIn((jr[c] = jr[c] || []), { zaak: z, aan: !!aan, op: aan ? per[c].op : per[c].af }, MAX_JOURNAAL);
    save();
    return { ok: true, aan: !!aan, sinds: aan ? per[c].op : null };
  }

  /* De zaken waarvoor dit lid aangemeld is, voor zijn eigen overzicht. */
  function aanmeldingenVan(codenaam) {
    const c = schoon(codenaam);
    if (!c) return [];
    const uit = [];
    for (const [zaak, per] of Object.entries(eigen.kijk('zaakpost'))) {
      if (per[c] && per[c].aan) uit.push({ zaak, sinds: per[c].op });
    }
    return uit.sort((a, b) => a.zaak.localeCompare(b.zaak));
  }

  /* De codenamen die NU aangemeld zijn voor deze zaak. Alleen voor de uitgang
     bij het verzenden; nooit naar een scherm van de zaak. */
  function aangemeld(zaakCode) {
    const per = eigen.kijk('zaakpost')[schoon(zaakCode)] || {};
    return Object.keys(per).filter((c) => per[c] && per[c].aan).sort();
  }

  /* HOEVEEL HET ER ZIJN, voor een scherm van de zaak: de stand aan het eind van
     GISTEREN (MARKETING.md par. 3.3). Het totaal van nu verspringt als iemand zich
     in de zaak aanmeldt, en dan weet zij wie dat was. Wie zich vandaag aanmeldde
     staat er dus nog niet in, en wie zich vandaag afmeldde nog wel, ook als hij de knop
     meteen weer terugzette; de post zelf volgt `aangemeld`. Ook hier geldt: alleen het
     aantal gaat naar een scherm. */
  function stand(zaakCode) {
    const per = eigen.kijk('zaakpost')[schoon(zaakCode)] || {}, dag = vandaag();
    return Object.keys(per).filter((c) => per[c] && gisteravondAan(per[c], dag)).sort();
  }

  /* De stand van het toestemmingsjournaal van een lid: hoeveel regels en of de keten klopt. */
  function journaalVan(codenaam) {
    const rij = eigen.kijk('zaakpostjournaal')[schoon(codenaam)] || [];
    const v = keten.verifieer(rij);
    return { regels: rij.length, klopt: !!(v && v.ok) };
  }

  /* RECHT OP INZAGE (AVG art. 15): alles wat hier over dit lid staat, voor de
     uitvoer van zijn gegevens (kern/identiteit/gegevensuitvoer.js). Ook een zaak
     waar hij zich weer voor afmeldde, met beide data, en of hij al aangemeld was toen de
     dag van zijn laatste wijziging begon (`wasAlAan`). Het journaal gaat mee met zijn
     hashes, zodat hij de keten zelf kan narekenen. */
  function inzageVan(codenaam) {
    const c = schoon(codenaam), per = eigen.kijk('zaakpost'), boek = eigen.kijk('zaakpostjournaal');
    const journaal = c && Object.hasOwn(boek, c) ? [...boek[c]] : [];
    return {
      aanmeldingen: Object.keys(per).filter((z) => c && Object.hasOwn(per[z] || {}, c)).sort()
        .map((zaak) => { const { aan, op, af, voor } = per[zaak][c];
          return { zaak, aan: !!aan, op: op || null, af: af || null, wasAlAan: voor === undefined ? null : voor }; }),
      journaal, journaalKeten: { top: keten.top(journaal), ...keten.verifieer(journaal) }
    };
  }

  /* RECHT OP VERGETELHEID (AVG art. 17). De aanmeldingen gaan weg EN het
     journaal: het bewijs van toestemming is van het lid en heeft zonder lid geen
     doel. Bleef het staan, dan telde een zaak een verwijderd lid mee, en kreeg
     een later lid dat dezelfde codenaam trekt aanmeldingen die het nooit gaf.
     Geen save(): kern/vergeten.js legt een wissing in een keer vast. */
  function vergeet(codenaam) {
    const c = schoon(codenaam);
    if (!c) return 0;
    let weg = 0;
    for (const zaak of Object.keys(eigen.kijk('zaakpost'))) {
      const per = eigen.bak('zaakpost')[zaak];
      if (!per || !Object.hasOwn(per, c)) continue;
      delete per[c]; weg++;
      if (!Object.keys(per).length) delete eigen.bak('zaakpost')[zaak];
    }
    if (Object.hasOwn(eigen.kijk('zaakpostjournaal'), c)) { delete eigen.bak('zaakpostjournaal')[c]; weg++; }
    return weg;
  }

  return { zet, aanmeldingenVan, aangemeld, stand, journaalVan, inzageVan, vergeet };
};
