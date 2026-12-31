/* ============================================================================
   WELKE DEUR, MET WELKE SLEUTEL -- de keuze van rol en lijf voor de
   herhaalproef, op een plek en los te toetsen (test/idemdeur.test.js).

   WAT ER MISTE (30 december 2026). De proef BOUWDE dertig genrezaken
   (./genrezaken.js), dertien lijfsleutelfamilies (./lijfsleutels.js) en de
   festival-, lab- en stadswereld, meldde ze in het register als "gebouwd", en
   gaf ze daarna aan geen enkele oproep mee. `werelden.genre.tokens` en
   `lijfsleutels.lijfVoor` werden nergens gelezen. Elke jachthavenroute klopte
   dus nog steeds aan met de demozaak en kreeg "Deze zaak is geen jachthaven";
   zo stonden er ruim driehonderd routes op ongemeten om een sleutel die er lag.

   WAT DIT NIET DOET: er gaat geen poort open. Elke sessie hieronder is een
   gewone login van een gezaaide zaak of een gewoon lid; alleen de keuze WIE er
   aanklopt verandert, en die keuze volgt de regels die er al stonden
   (genreRolVoor, magOpwaarderen).
   ========================================================================== */
'use strict';
const { genreRolVoor, rolVanZaak } = require('./genrezaken');
const { magOpwaarderen } = require('./lijfsleutels');

/* De genresessies in de sleutelbos, onder hun eigen rolnaam (`zaak:PORTELL`).
   Nooit onder `supplier`: dan is niet meer te zien welke zaak er aanklopte. */
function zetGenresleutels(tokens, genrewereld) {
  const namen = [];
  for (const [code, token] of Object.entries((genrewereld && genrewereld.tokens) || {})) {
    if (!token) continue;
    tokens[rolVanZaak(code)] = token;
    namen.push(rolVanZaak(code));
  }
  return namen;
}

const schoon = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined));

/* DE WERELDEN MET EEN EIGEN WORTEL. `perVoorvoegsel` geeft /api/festival/ een
   festival zonder editie, terwijl de festivalwereld een editie met een dag, een
   terrein en een pas heeft. De velden van een wereld horen bij elkaar -- een
   festival van de een met de editie van de ander bestaat niet -- dus gaan ze
   er als geheel overheen. */
function wereldLijf(pad, werelden) {
  const w = werelden || {};
  const extra = (n) => (w[n] && w[n].klaar && w[n].extra) || null;
  if (pad.startsWith('/api/festival/') && extra('festival')) return extra('festival');
  if (pad.startsWith('/api/rtfos/') && extra('rtfos')) return { stad: extra('rtfos').stad };
  if (pad.startsWith('/api/lab2/') && extra('lab2') && w.lab2.idVoor) {
    const { code, ...rest } = extra('lab2');
    return { ...rest, ...w.lab2.idVoor(pad) };
  }
  return {};
}

function maakDeur({ tokens, voorvoegselVan, lijfsleutels, werelden }) {
  const familie = (pad) => lijfsleutels && lijfsleutels.dekt && lijfsleutels.dekt(pad);
  return {
    /* DE VOLGORDE: eerst de voorvoegselregel (die weet het precies), dan de
       lijfsleutelfamilie, en als laatste het genre -- dat verfijnt alleen
       `supplier`, zie genreRolVoor. */
    rolVoor(r) {
      const vv = voorvoegselVan(r.pad);
      if (vv && vv.rol && !(vv.alleenRol && r.rol !== vv.alleenRol)) return vv.rol;
      if (!vv && familie(r.pad)) {
        const rol = lijfsleutels.rolVoor(r.pad);
        if (rol && tokens[rol] && magOpwaarderen(r.rol, rol).mag) return rol;
      }
      const g = genreRolVoor(r.rol, r.pad);
      return g.rol && tokens[g.rol] ? g.rol : r.rol;
    },
    lijfVoor(pad) {
      const vv = voorvoegselVan(pad);
      return { ...(!vv && familie(pad) ? lijfsleutels.lijfVoor(pad) : {}),
        ...(vv ? schoon(vv.lijf) : {}), ...wereldLijf(pad, werelden) };
    },
    koppenVoor: (pad) => (familie(pad) && lijfsleutels.koppenVoor(pad)) || null
  };
}

module.exports = { zetGenresleutels, maakDeur, wereldLijf };
