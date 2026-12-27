/* RTMAIL (deelmodule): WAT ER GEBEURT ALS RTMAIL VOL IS.

   De post van het hele huis staat in een lijst van hoogstens `max` berichten, zodat het
   geheugen begrensd blijft. Tot 22 december 2026 viel boven die grens stil het oudste
   bericht weg, van wie dat ook was. Een nieuwsbrief aan duizend leden wiste zo duizend
   berichten van mensen die er niets mee te maken hadden, ook uit een postvak onder
   juridische bewaring, waar het scherm zegt dat er niets verdwijnt.

   DE REGELS:
   1. Post uit een postvak onder juridische bewaring (./rtmail-bewaar.js) maakt nooit plaats.
   2. EEN MAILING verdringt geen gewone post. Zij krijgt alleen de plaats van mailings van
      langer dan dertig dagen geleden: een brief die een zaak gisteren stuurde, valt niet
      weg omdat een andere zaak er vandaag een stuurt.
   3. EEN GEWOON BERICHT krijgt eerst de plaats van de oudste mailings, en daarna van de
      oudste gewone post, zoals altijd.
   4. Wat een ontvanger van een mailing bewaarde of beantwoordde, telt als gewone post.
   5. Past het dan nog niet, dan is vol een weigering en geen stille kap: er is niets
      weggegooid en niets verstuurd.

   WAT PLAATS MAAKT LAAT EEN REGEL NA bij de vernietigingen: hoeveel, uit welk tijdvak en
   waarom. Gewone post per postvak; mailings in een regel voor het hele huis (postvak '*'),
   zonder zaak en zonder ontvanger. Elk postvak leest die regel mee. */
'use strict';
const { busVan } = require('./rtmail-adres');
const MASSA = require('./rtmail-massa');

const HUIS = '*', MAILING_BLIJFT_MS = 30 * 86400e3;
const REDEN = { los: 'RTMAIL was vol; de oudste post maakte plaats',
  massa: 'RTMAIL was vol; de oudste post van zaken, in alle postvakken samen, maakte plaats' };
const VOL = { los: 'RTMAIL is vol; dit bericht is niet verstuurd.',
  massa: 'RTMAIL heeft op dit moment geen ruimte voor deze mailing; er is niets verstuurd.' };

// ster, etiket, archief of sluimer: de ontvanger wil hem houden (./rtmail-vak.js)
const bewaard = (m) => Object.values(m.vak || {})
  .some((v) => v && (v.favoriet || v.sluimert || v.map === 'archief' || (v.labels || []).length));

module.exports = ({ opslag, max, nu }) => {
  /* Maakt plaats voor `n` nieuwe berichten in de lijst (nieuwste voorop). Geeft { error },
     en dan is er niets veranderd, of { weg }: hoeveel er plaats maakten. */
  function maak(berichten, n, mailing) {
    const teveel = berichten.length + n - max;
    if (teveel <= 0) return { weg: 0 };
    const vakken = opslag.bewaarkijk().vakken;
    const vast = new Set(Object.keys(vakken).filter((bus) => vakken[bus] && vakken[bus].bewaring));
    const beantwoord = new Set(berichten.map((m) => m.antwoordOp).filter(Boolean));
    const grens = new Date(Date.parse(nu()) - MAILING_BLIJFT_MS).toISOString();
    const isMailing = (m) => MASSA.is(m) && !bewaard(m) && !beantwoord.has(m.id);
    const onderBewaring = (m) => vast.size > 0 && (vast.has(busVan(m.naar)) || (!MASSA.is(m) && vast.has(busVan(m.van))));
    const weg = new Set();
    const zoek = (past) => {
      for (let i = berichten.length - 1; i >= 0 && weg.size < teveel; i--) {
        if (!weg.has(i) && past(berichten[i]) && !onderBewaring(berichten[i])) weg.add(i);
      }
    };
    if (mailing) zoek((m) => isMailing(m) && String(m.at) < grens);
    else { zoek(isMailing); zoek(() => true); }
    if (weg.size < teveel) return { error: mailing ? VOL.massa : VOL.los };

    const spoor = new Map();
    for (const i of weg) {
      const m = berichten[i];
      for (const vak of new Set(MASSA.is(m) ? [HUIS] : [busVan(m.naar), busVan(m.van)])) {
        const r = spoor.get(vak) || { aantal: 0, van: m.at, tot: m.at };
        r.aantal++;
        if (String(m.at) < String(r.van)) r.van = m.at;
        if (String(m.at) > String(r.tot)) r.tot = m.at;
        spoor.set(vak, r);
      }
    }
    // in de lijst zelf, want andere lezers houden hem vast
    const blijft = berichten.filter((m, i) => !weg.has(i));
    berichten.length = 0;
    for (const m of blijft) berichten.push(m);
    leg(spoor);
    return { weg: weg.size };
  }

  /* Een regel per postvak per dag: een vol huis zet er anders bij elk bericht een bij. */
  function leg(spoor) {
    const alle = opslag.bewaarbak().vernietigingen, at = nu();
    for (const [postvak, r] of spoor) {
      const al = alle.find((v) => v.plek === 'vol' && v.postvak === postvak && String(v.at).slice(0, 10) === at.slice(0, 10));
      if (!al) {
        alle.unshift({ postvak, plek: 'vol', aantal: r.aantal, van: r.van, tot: r.tot, door: 'rtg', sessie: null,
          reden: postvak === HUIS ? REDEN.massa : REDEN.los, at });
        continue;
      }
      al.aantal += r.aantal;
      if (String(r.van) < String(al.van)) al.van = r.van;
      if (String(r.tot) > String(al.tot)) al.tot = r.tot;
      al.at = at;
    }
  }

  return { maak };
};
Object.assign(module.exports, { HUIS, REDEN, VOL, MAILING_BLIJFT_MS });
