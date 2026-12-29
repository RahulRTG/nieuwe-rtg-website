/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor OUTREACH en
   RESEARCH (MARKETING.md par. 6.1, 6.3 en 6.6a). Apart van
   ./kanalentoegang-afdelingen.js zodat elk deel klein blijft.

   AANVRAGEN: de Mall-vragen die bij vak en werkgebied van deze zaak passen,
   via kern/mall/aanvragen.js voorZaak -- de vrager op codenaam, zoals de Mall
   hem de zaak toont. Een goedgekeurde reactie gaat langs dezelfde `reageer`
   als de knop in de Mall. MARKT: kern/onderneming/kans.js voor het genre en de
   plaats van de zaak; alleen aantallen, en de zaak telt zichzelf niet als concurrent. */
'use strict';

module.exports = (bronnen) => {
  const zaak = (code) => {
    const d = bronnen.db();
    const z = String(code || '').toUpperCase();
    return d && Array.isArray(d.data.suppliers) ? d.data.suppliers.find((s) => String(s.code).toUpperCase() === z) || null : null;
  };
  const mall = () => (bronnen.mall && bronnen.mall()) || null;
  return {
    aanvragen(code) {
      const s = zaak(code), m = mall();
      if (!s || !m) return [];
      return (m.voorZaak(s).aanvragen || []).map((a) => ({ id: a.id, van: a.van, wat: a.wat, plek: a.plek,
        at: a.at, wanneer: a.wanneer, budget: a.budget, status: a.status, eigen: (a.reacties || []).some((r) => r.code === s.code && !r.ingetrokken) }));
    },
    async aanvraagReageer(code, id, tekst, actueel) {
      const s = zaak(code), m = mall();
      if (!s || !m) return { error: 'de Mall is niet beschikbaar; er is niets gestuurd' };
      const a = (m.voorZaak(s).aanvragen || []).find((x) => x.id === String(id || ''));
      if (!a || a.status !== 'open') return { error: 'deze aanvraag staat niet (meer) open; er is niets gestuurd' };
      if ((a.reacties || []).some((r) => r.code === s.code && !r.ingetrokken)) return { error: 'de zaak reageerde al op deze aanvraag; er is niets gestuurd' };
      const r = await m.reageer(s, a.id, { tekst: String(tekst || ''), versie: a.versie }, undefined, { actueel });
      return r && r.error ? { error: r.error } : { ok: true };
    },
    mailKliks(code) { const k = require('./kanalentoegang-kliks')(bronnen); return k ? k.perMail(code) : { ok: true, mails: [] }; },
    markt(code) {
      const s = zaak(code), d = bronnen.db();
      if (!s || !d) return { error: 'Deze zaak is niet gevonden.' };
      if (!s.type) return { error: 'De zaak heeft geen genre; zonder genre valt er niets te vergelijken.' };
      return require('../kern/onderneming/kans')({ db: d, ordersVanZaak: d.ordersVanZaak || (() => []),
        boekingenVanZaak: d.boekingenVanZaak || (() => []) }).kansVerkenning(s.type, s.city, s.code);
    }
  };
};
