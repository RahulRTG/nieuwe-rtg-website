/* De Salon (deelmodule): VERGETEN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   Zijn eigen posts gaan weg in ../vergeten/eigen.js, zijn reacties onder een post van een
   ander verliezen zijn naam in ../vergeten/anoniem.js. Hier de rest:

   WAT EEN ZAAK OVER HEM SCHREEF. "Dank aan Amberen Vos voor de mooie avond": de post is van
   de zaak en blijft, zijn codenaam gaat eruit. Ook uit wat zij nog heeft gepland. Zo'n
   geplande post gaat daarna niet vanzelf de deur uit: de zin klopt niet meer, en dat
   beslist de manager. Hij ziet hem bij de PR-kamer staan als niet geplaatst, met de reden, en
   krijgt dezelfde regel in de bel als van de klok (routes/supplier/prplus-klok.js), die er
   zelf ook naar kijkt.

   EEN STEM in een poll wordt een stem van niemand: de uitslag blijft kloppen.

   EEN GECLAIMDE AANBIEDING blijft bij de zaak als aantal. De code is niet meer te
   gebruiken en wat aan de codenaam of de sleutel hing is weg (../salon-claimtoegang.js
   `stand` leest zo'n rij).

   ZIJN PROFIEL: wat hij over zichzelf schreef, wie hij volgde, wat hij bewaarde en verborg.

   Wat een ander LID over hem schreef blijft staan: dat zijn woorden van dat lid. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const heelnaam = require('../../lib/heelnaam');
const { nietGeplaatst } = require('./gepland');
const { WEG } = heelnaam;

const NAAM_WEG = 'er stond een naam in die er niet meer is; plan een nieuwe zonder die naam';
const legePlek = (c) => [c.tekst, c.titel].some((t) => String(t || '').includes(WEG));
const PROFIEL = ['bio', 'volgtLid', 'bewaard', 'verborgen'];
const lijst = (v) => (Array.isArray(v) ? v : []);

const salonVergeet = ({ db, notifySupplier }) => function vergeet(key, codenaam) {
  const tak = doorgang(db);
  const naam = heelnaam(codenaam);
  const zonder = (o, ...velden) => {
    for (const v of velden) if (o && naam.noemt(o[v])) o[v] = naam.zonder(o[v], WEG);
  };

  for (const p of lijst(tak('posts'))) {
    if (!p) continue;
    if (p.partnerCode) {
      zonder(p, 'text', 'photoVan');
      zonder(p.deal, 'titel');
      zonder(p.offer, 'titel', 'actie');
      zonder(p.poll, 'vraag');
      for (const o of lijst(p.poll && p.poll.opties)) zonder(o, 'tekst');
      zonder(p.folder, 'titel');
      for (const i of lijst(p.folder && p.folder.items)) zonder(i, 'naam', 'tekst');
    }
    for (const o of lijst(p.poll && p.poll.opties))
      if (o && Array.isArray(o.stemmen)) o.stemmen = o.stemmen.map((k) => (k === key ? 'gewist' : k));
    for (const c of lijst(p.deal && p.deal.claims)) if (c && c.key === key) wisClaim(c);
    for (const c of lijst(p.comments)) if (c && lijst(c.noemt).includes(key)) c.noemt = c.noemt.filter((k) => k !== key);
    for (const m of lijst(p.meldingen)) if (m && m.key === key) m.key = null;
  }

  for (const [code, rij] of Object.entries(tak('campagnes') || {})) for (const c of lijst(rij)) {
    if (!c) continue;
    zonder(c, 'tekst', 'titel', 'photoVan');
    if (c.status !== 'gepland' || !legePlek(c)) continue;
    c.status = 'tegengehouden'; c.reden = NAAM_WEG;
    if (notifySupplier) notifySupplier.mee(code, nietGeplaatst(c, NAAM_WEG)); // gaat mee in de opslag van deze wissing
  }

  const s = tak('salon') || {};
  for (const deel of PROFIEL) if (s[deel]) delete s[deel][key];
  for (const [van, wie] of Object.entries(s.volgtLid || {})) if (lijst(wie).includes(key)) s.volgtLid[van] = wie.filter((k) => k !== key);
};

/* De afdruk van zijn sleutel zit ook in de toegang en in de uitgifte; die is na te rekenen. */
function wisClaim(c) {
  Object.assign(c, { key: null, codename: WEG, toegang: null, historie: [], uitgifte: null, gewist: true });
  delete c.laatste_rotatie; delete c.intrekking;
  if (!c.verzilvering) c.status = 'ingetrokken';
}

module.exports = Object.assign(salonVergeet, { legePlek, NAAM_WEG });
