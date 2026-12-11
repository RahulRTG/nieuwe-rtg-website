/* ============================================================================
   TERUGTREKKEN -- wat er verdwijnt, wat er blijft, en wat dat met de conclusies
   doet.

   EEN KNOP "VERWIJDER MIJN GEGEVENS" IS EEN HALVE BELOFTE. Wie zich terugtrekt
   uit een onderzoek hoort te weten wat dat werkelijk betekent: welk deel echt
   weg kan, welk deel al is opgegaan in iets dat niet meer uit elkaar te halen
   is, en -- het belangrijkste -- wat er verandert aan wat het onderzoek beweert.

   DAT LAATSTE IS HIER GEEN STATISTIEK MAAR DE BEWIJSLADDER VAN DIT LAB. Een
   conclusie draagt bewijs (./bewijs.js), en dat bewijs kan een observatie van
   deze deelnemer zijn. Valt die weg, dan zakt het plafond van die conclusie
   (./graden.js) -- en dat is exact narekenbaar, vooraf, zonder iets te wissen.
   Wat hier NIET gebeurt is een steekproefomvang, een effectgrootte of een
   p-waarde herrekenen: die analyse gebeurt buiten dit systeem, en een getal
   verzinnen dat wetenschappelijk klinkt is erger dan geen getal (BESTUUR.md).

   DE VOLGORDE IS HET ONTWERP. Eerst `gevolg()` -- kijken zonder iets te
   veranderen. Dan pas `voerUit()`. Een deelnemer die pas ná het wissen hoort wat
   er is gebeurd, heeft geen keuze gehad maar een mededeling gekregen.

   DRIE DINGEN DIE BLIJVEN, EN WAAROM:

     de auditregel   dát er is teruggetrokken, met aantallen -- nooit met inhoud.
                     Een intrekking zonder spoor is niet te controleren; een spoor
                     mét inhoud maakt de intrekking ongedaan.
     de datasets     een dataset is een momentopname. Wat erin is opgegaan, is er
                     niet meer los uit te halen -- en dat wordt hier gezegd in
                     plaats van stilzwijgend gelaten.
     de conclusies   die blijven staan, maar zakken waar hun bewijs wegvalt. Een
                     conclusie wissen omdat een deelnemer vertrekt, zou het
                     onderzoek herschrijven; hem laten staan op een graad die
                     niet meer klopt, zou liegen.
   ========================================================================== */
'use strict';

const graden = require('./graden');
const kader = require('./kader');
/* De geschiedenis van een conclusie (./conclusielijn.js). Terugtrekken herijkt
   hier zelf -- het loopt niet langs ./bewijs.js -- en zonder deze regels zou een
   conclusie stil zakken: de graad verandert, en niets zegt waardoor. */
const lijn = require('./conclusielijn');
const rangVan = (g) => (kader.graad(g) || kader.graad('aanname')).rang;

module.exports = (ctx) => {
  const { nu, rid, schoon, audit, vindStudie, save } = ctx;

  const van = (s, alias) => ({
    observaties: s.dossier.observaties.filter(o => o.door === alias),
    metingen: (s.dossier.metingen || []).filter(m => m.alias === alias)
  });

  const { gevolg } = require("./terugtrekbeeld")({ vindStudie, schoon, van, rangVan });

  /* HET UITVOEREN. Alles wat `gevolg()` aankondigt gebeurt hier, in die volgorde,
     en de conclusies worden na afloop herijkt zodat een graad niet blijft staan
     op bewijs dat er niet meer is. */
  function voerUit(studieId, alias, wie) {
    const g = gevolg(studieId, alias);
    if (g.error) return g;
    const s = vindStudie(studieId);
    const a = g.alias;
    const ids = new Set(s.dossier.observaties.filter(o => o.door === a).map(o => o.id));

    s.dossier.observaties = s.dossier.observaties.filter(o => o.door !== a);
    if (Array.isArray(s.dossier.metingen)) s.dossier.metingen = s.dossier.metingen.filter(m => m.alias !== a);
    s.dossier.deelnemers = s.dossier.deelnemers.filter(x => x.alias !== a);
    /* Het bewijs dat naar zijn observaties wees, valt mee weg -- anders wijst een
       conclusie naar iets dat niet meer bestaat, en dat is erger dan een lagere
       graad: dan lijkt het bewijs er nog te zijn. */
    const gezakt = [];
    for (const c of s.dossier.conclusies) {
      const voor = (c.graad || 'aanname');
      const dragersVoor = (c.bewijs || []).length;
      c.bewijs = (c.bewijs || []).filter(w => !(w.soort === 'observatie' && ids.has(w.ref)));
      if ((c.bewijs || []).length < dragersVoor) {
        lijn.noteer(c, { soort: 'drager-eraf',
          oorzaak: (dragersVoor - c.bewijs.length) + ' observatie(s) vielen weg doordat een deelnemer zich terugtrok',
          door: schoon(wie, 80) || 'deelnemer zelf', at: nu() });
      }
      const p = graden.plafond(s, c).graad;
      if (rangVan(voor) > p.rang) {
        lijn.noteer(c, { soort: 'herijkt', van: voor, naar: p.graad,
          oorzaak: 'het plafond zakte: ' + graden.plafond(s, c).reden,
          door: schoon(wie, 80) || 'deelnemer zelf', at: nu() });
        c.graad = p.graad; c.herijkt = nu();
        if (c.tekenaar && !graden.handtekeningNodig(s, p)) c.tekenaar = null;
        gezakt.push({ id: c.id, van: voor, naar: p.graad });
      }
    }

    /* DE TERUGTREKKING ZELF WORDT GETELD, en dat is meer dan boekhouding: een
       onderzoek waaruit twaalf mensen zijn vertrokken, is een ander onderzoek dan
       een waaruit niemand vertrok. ./impact.js kan dit later tonen naast de
       gestopte studies en de herziene conclusies. */
    if (!Array.isArray(s.dossier.terugtrekkingen)) s.dossier.terugtrekkingen = [];
    s.dossier.terugtrekkingen.unshift({ id: rid(), at: nu(),
      observaties: g.verdwijnt.observaties, metingen: g.verdwijnt.metingen,
      conclusiesGezakt: gezakt.length, door: schoon(wie, 80) || 'deelnemer zelf' });

    if (ctx.mensen && ctx.mensen.koppelWeg) ctx.mensen.koppelWeg(a, s.id);
    audit(s.labId, 'mens.weg', wie, s.id,
      a + ': ' + g.verdwijnt.observaties + ' observaties en ' + g.verdwijnt.metingen + ' metingen gewist, '
      + gezakt.length + ' conclusie(s) gezakt');
    s.dossier.logboek.unshift({ id: rid(),
      tekst: 'Deelnemer ' + a + ' trok zich terug; ' + g.verdwijnt.observaties + ' observaties en '
        + g.verdwijnt.metingen + ' metingen zijn gewist'
        + (gezakt.length ? ', ' + gezakt.length + ' conclusie(s) zakten in bewijsgraad' : '') + '.',
      wie: schoon(wie, 80) || 'lab', at: nu() });
    save();
    return { ok: true, gewist: g.verdwijnt.observaties, metingen: g.verdwijnt.metingen, gezakt,
      let: 'U bent uit dit onderzoek gehaald. Wat in een dataset was opgegaan, blijft daarin zitten; de regel dat u zich terugtrok blijft staan, zonder inhoud.' };
  }

  return { gevolg, voerUit };
};
