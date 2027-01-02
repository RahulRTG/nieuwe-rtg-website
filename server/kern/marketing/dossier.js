/* ============================================================================
   HET MERKDOSSIER VAN EEN ZAAK (MARKETING.md par. 1.1).

   Wat een zaak een keer vertelt: hoe zij klinkt (voice), wat zij zelf nooit
   zegt (regels), voor wie zij er is (publiek) en langs welke uitgangen zij
   publiceert. Elke agent van het marketingteam leest dit, en niets anders.

   WAT HIER NIET STAAT, met opzet. Het aanbod en de genre-eisen hebben al een
   eigenaar (het zaakprofiel, de catalogus, kern/aanmeldingen/bewijs.js). Het
   dossier VERWIJST ernaar en kopieert niets: een kopie van een menu is na de
   eerste prijswijziging een tweede waarheid.

   VERSIES ZIJN APPEND-ONLY. Een wijziging schrijft een nieuwe versie en laat de
   vorige staan, zodat een voorstel op de balie kan zeggen op welke versie het
   gebouwd is. Wie schrijft, geeft het versienummer mee dat hij zag; klopt dat
   niet meer, dan is er intussen iemand anders geweest en volgt 409 in plaats
   van dat de laatste schrijver stil wint. Bewaard worden de laatste
   GRENZEN.versies versies; ouder valt weg, en dat staat hier en niet nergens.

   De zaak komt uit het token (routes/supplier/marketing.js), nooit uit het lijf.
   Lezen schept niets: kijk() in plaats van bak(). */
'use strict';

const { datum } = require('../../lib/klok');
const V = require('./vorm');
const { randomUUID } = require('node:crypto');

module.exports = ({ db, save, schoon, journaal, inSlot }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/dossier', bezit: { merkdossiers: 'kaart' } });
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n));

  /* Wat niet past wordt gezegd en niet weggelaten: een elfde voorbeeldzin die stil
     verdwijnt, mist de ondernemer pas als zijn agents anders klinken dan hij dacht. */
  function teVeel(v, max, lengte, wat) {
    const rij = (Array.isArray(v) ? v : []).map((x) => String(x == null ? '' : x).trim()).filter(Boolean);
    if (rij.length > max) return 'Hooguit ' + max + ' ' + wat + '; dit zijn er ' + rij.length + '.';
    const lang = rij.find((x) => x.length > lengte);
    return lang ? 'Een van de ' + wat + ' is langer dan ' + lengte + ' tekens: "' + lang.slice(0, 40) + '...".' : null;
  }
  const lijst = (v, max, lengte) => (Array.isArray(v) ? v : [])
    .map((x) => scho(x, lengte)).filter(Boolean).slice(0, max);

  function huidig(code) {
    const d = eigen.kijk('merkdossiers')[code];
    return d && d.versies && d.versies.length ? d.versies[d.versies.length - 1] : null;
  }

  function lees(code) {
    const h = huidig(code);
    return {
      ok: true,
      versie: h ? h.versie : 0,
      dossier: h,
      huisregels: V.HUISREGELS.map((r) => ({ id: r.id, regel: r.regel })),
      keuzes: { uitgangen: V.MERK_UITGANGEN, aanspreekvormen: V.AANSPREEKVORMEN },
      /* Verwijzingen, geen kopie: zie de kop. */
      verwijzingen: {
        aanbod: 'het zaakprofiel en de catalogus van deze zaak',
        eisen: 'de genre-eisen uit de aanmelding van deze zaak'
      }
    };
  }

  function zet(code, body, door) {
    const b = body || {};
    const gezien = Number(b.versie);
    const nu = huidig(code);
    const versie = nu ? nu.versie : 0;
    if (!Number.isInteger(gezien) || gezien !== versie) {
      return { error: 'Het dossier is intussen gewijzigd (versie ' + versie + '). Laad het opnieuw.', status: 409, versie };
    }
    const vb = b.voice || {};
    const aanspreekvorm = V.AANSPREEKVORMEN.includes(vb.aanspreekvorm) ? vb.aanspreekvorm : null;
    if (!aanspreekvorm) return { error: 'Kies de aanspreekvorm: je of u.', status: 400 };
    const uitgangen = [...new Set((Array.isArray(b.uitgangen) ? b.uitgangen : []).filter((u) => V.MERK_UITGANGEN.includes(u)))];
    if (!uitgangen.length) return { error: 'Kies minstens een uitgang.', status: 400 };
    const G = V.GRENZEN;
    const n = String(b.publiek == null ? '' : b.publiek).trim().length;
    const fout = teVeel(vb.welWoorden, G.woorden, G.woord, 'woorden die bij u passen') || teVeel(vb.nietWoorden, G.woorden, G.woord, 'woorden die u nooit gebruikt') ||
      teVeel(vb.voorbeelden, G.voorbeelden, G.voorbeeld, 'voorbeeldzinnen') || teVeel(b.regels, G.regels, G.regel, 'eigen regels') ||
      (n > G.publiek ? 'Voor wie u schrijft is hooguit ' + G.publiek + ' tekens; dit zijn er ' + n + '.' : null);
    if (fout) return { error: fout + ' Er is niets bewaard.', status: 400 };
    const nieuw = {
      versie: versie + 1,
      revisie: randomUUID(),
      op: datum().toISOString(),
      door: scho(door, 80) || 'manager',
      voice: {
        aanspreekvorm,
        welWoorden: lijst(vb.welWoorden, G.woorden, G.woord),
        nietWoorden: lijst(vb.nietWoorden, G.woorden, G.woord),
        voorbeelden: lijst(vb.voorbeelden, G.voorbeelden, G.voorbeeld)
      },
      regels: lijst(b.regels, G.regels, G.regel),
      publiek: scho(b.publiek, G.publiek),
      uitgangen
    };
    const alles = eigen.bak('merkdossiers');
    const d = (alles[code] = alles[code] || { versies: [] });
    d.versies.push(nieuw);
    if (d.versies.length > G.versies) d.versies.splice(0, d.versies.length - G.versies);
    if (journaal) journaal.noteer(code, { soort: 'dossier', versie: nieuw.versie, door: nieuw.door });
    save();
    return { ok: true, versie: nieuw.versie, dossier: nieuw };
  }

  // Bind modelwerk aan deze bron. Een nieuwe opslag krijgt ook bij opnieuw
  // aanmaken een andere revisie; alleen een versienummer zou weer 1 kunnen zijn.
  function bewaak(code, bron) {
    const inhoud = bron && JSON.stringify(bron);
    let dicht = !inhoud;
    const controle = () => {
      const nu = huidig(code);
      if (!nu || JSON.stringify(nu) !== inhoud) dicht = true;
      return !dicht;
    };
    controle.ververs = async () => typeof inSlot === 'function' ? inSlot(controle) : controle();
    return controle;
  }

  return { lees, zet, huidig, bewaak };
};
