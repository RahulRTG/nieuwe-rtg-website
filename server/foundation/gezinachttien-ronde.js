/* RTFoundation (deelmodule): DE BERICHTEN BIJ 13, 16 EN 18 (./gezinachttien.js), en wie ze
   krijgt: de ouders en het kind op het gezinsbord, en de ouder ook in de bel van zijn account. */
'use strict';
const { leeftijdVan } = require('../lib/leeftijd');
const { eigenPasskey } = require('./gezinsgezag');
const teksten = require('./gezinachttien-teksten');

const DAG = 86400000;
const VERS_DAGEN = 31;       // een mijlpaal van langer geleden wordt genoteerd, niet meer verteld
const LINK = '/apps/foundation/index.html#mijn-gezin';
// soort, leeftijd, en hoeveel dagen ervoor (of, met een min, erna)
const STAPPEN = [['dertien', 13, 0], ['zestien', 16, 0], ['bijna', 18, 30], ['achttien', 18, 0], ['herinnering', 18, -30]];

module.exports = ({ G, save, nu, aanGezinslid, leer, ruim }) => {
  let melder = null;
  const setMelder = fn => { melder = typeof fn === 'function' ? fn : null; };
  const nuMs = () => Date.parse(nu());
  const ouders = g => Object.values(g.profielen || {}).filter(p => ['beheerder', 'ouder'].includes(p.rol));
  function meld(userId, note) {
    if (userId == null || !melder) return;
    try { melder('user-' + userId, Object.assign({ icon: 'pas', link: LINK }, note)); }
    catch (e) { /* de overgang staat; een bericht dat niet aankomt draait hem niet terug */ }
  }
  /* Op het gezinsbord mag de voornaam staan: dat leest alleen het gezin. In de meldingen van
     het account staat nooit een naam. */
  function vertel(g, p, soort, { alleenZelf } = {}) {
    const t = teksten[soort], extra = t.link ? { link: t.link } : {};
    if (t.zelfKort && p.account) meld(p.account.userId, { title: t.zelfTitel, body: t.zelfKort, ...extra });
    if (alleenZelf) return;
    for (const o of ouders(g)) if (o.id !== p.id) aanGezinslid({ code: g.code, profielId: o.id, tekst: t.ouder(p.naam) });
    if (t.zelf) aanGezinslid({ code: g.code, profielId: p.id, tekst: t.zelf });
    if (g.eigenaar && g.eigenaar.userId != null) meld(g.eigenaar.userId, { title: t.titel, body: t.kort, ...extra });
  }

  /* De ronde (server/opzet/verloopronde.js, elk uur). Elke stap een keer: de stempel staat op
     het profiel voordat er iets wordt verteld. */
  function ronde() {
    let verteld = 0, anders = ruim(); // `anders`: ook wat niemand hoort, moet worden vastgelegd
    for (const g of Object.values(G())) for (const p of Object.values(g.profielen || {})) {
      if (p && p.leerWis) leer.wis(g, p); // bij de overgang gekozen en toen niet gelukt
      if (p && p.passkey && !eigenPasskey(g, p, p.passkey.userId)) { delete p.passkey; anders++; }
      if (!p || p.rol !== 'kind' || p.account) continue;
      if (p.overgang && Date.parse(p.overgang.verlooptAt) <= nuMs()) { delete p.overgang; anders++; }
      if (p.bewaardTot) continue; // het gezin is weg; er is niemand om het te vertellen
      const jaren = leeftijdVan(p.geboren);
      if (jaren == null) continue;
      const sinds = leeftijd => (nuMs() - Date.parse(teksten.dagVan(p.geboren, leeftijd))) / DAG;
      for (const [soort, leeftijd, vooraf] of STAPPEN) {
        const dagen = sinds(leeftijd) + vooraf;
        if ((p.mijlpalen || {})[soort] || dagen < 0 || (vooraf === 0 && jaren < leeftijd)) continue;
        (p.mijlpalen = p.mijlpalen || {})[soort] = nu(); anders++;
        if (soort === 'bijna' && jaren >= 18) continue;
        if (soort !== 'achttien' && dagen > VERS_DAGEN) continue;
        if (soort === 'achttien') delete p.pin; // de pincode kende de ouder ook
        vertel(g, p, soort); verteld++;
        if (soort === 'achttien' && leer.scholen(g, p).length) vertel(g, p, 'schoolkosten');
      }
    }
    if (anders) save();
    return { verteld };
  }

  return { ronde, vertel, meld, setMelder };
};
