/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor de
   afdelingen naast marketing. Zelfde ingang, zelfde regel: alleen wat de
   agent nodig heeft om een voorstel te maken, en alleen de handeling die de
   manager op de balie goedkeurde.

   SINDS FINANCE (MARKETING.md par. 6.5): de open facturen van de zaak (op
   codenaam, nooit de naam die er soms naast staat) en de boekingen van de
   laatste 90 dagen OP haar eigen RTG-rekeningen LEZEN, en een door de manager
   goedgekeurde koppeling AFBOEKEN via de bestaande afboeking van de verkoper.

   SINDS SUPPORT (par. 6.4): de gastchats van de zaak waarin de gast het laatste
   woord heeft LEZEN (codenaam, afdeling, de laatste woorden van de gast), en
   een door de manager goedgekeurd antwoord in precies die chat zetten.

   SINDS 20 DECEMBER 2026 OOK het postvak van de zaak (de draden waarin de
   afzender het laatste woord heeft; systeemberichten, automatische berichten
   en geblokkeerde of gevaarlijke post niet) en de open tickets van haar
   Werk OS-werkruimte. Een goedgekeurd antwoord gaat in die draad, vanaf het
   zaakadres en met de naam van wie het goedkeurde eronder; een ticketreactie
   zet Werk OS zelf (bedrijf/service.js `zaakReactie`). */
'use strict';
const { adresVoor, zelfdeBus } = require('../kern/rtmail-adres');
const NIET_BEANTWOORDEN = ['bevestiging', 'afwezig', 'zaakpost'];

/* De draden van het zaakpostvak die op antwoord wachten: per draad het nieuwste
   bericht, in of uit; wacht alleen als dat binnenkwam van iemand anders. */
function wachtendeDraden(rt, adres, nuMs) {
  const sinds = nuMs - 30 * 86400000;
  const alle = rt.postvak(adres, { limit: 200 }).concat(rt.verzonden(adres, { limit: 200 }));
  const laatste = new Map();
  for (const m of alle) {
    const d = m.draad || m.id, oud = laatste.get(d);
    if (!oud || String(m.at) > String(oud.at)) laatste.set(d, m);
  }
  return [...laatste.values()].filter((m) => zelfdeBus(m.naar, adres) && !zelfdeBus(m.van, adres) && m.bron !== 'systeem' &&
    !NIET_BEANTWOORDEN.includes(m.soort) && !(m.veiligheid && m.veiligheid.inhoudGeblokkeerd) &&
    !(m.links && m.links.gevaarlijk) && Date.parse(m.at) >= sinds);
}

module.exports = (bronnen) => ({
  financeStand(code, nuMs) {
    const d = bronnen.db();
    const data = (d && d.data) || {};
    const z = String(code || '');
    const open = (data.facturen || []).filter((f) => f && f.verkoper && f.verkoper.code === z && f.betaald === false)
      .map((f) => ({ id: f.id, nummer: f.nummer, klant: (f.koper && f.koper.codenaam) || null, totaal: f.totaal, vervaldatum: f.vervaldatum || null }));
    const eigen = new Set(Object.values(data.bankRekeningen || {}).filter((m) => m && m.codenaam === 'zaak:' + z).map((m) => m.iban));
    const sinds = (Number.isFinite(nuMs) ? nuMs : Date.now()) - 90 * 86400000;
    const inkomend = (Array.isArray(data.bankBoekingen) ? data.bankBoekingen : [])
      .filter((b) => b && eigen.has(b.naar) && !eigen.has(b.van) && Date.parse(b.at) >= sinds)
      .map((b) => ({ id: b.id, at: b.at, centen: Math.round(Number(b.centen)), oms: b.oms || '' }));
    return { open, inkomend };
  },
  factuurAfboeken(code, id) {
    const f = bronnen.facturatie();
    if (!f) return { error: 'de facturatie is niet beschikbaar' };
    return f.factuurBetaald(String(id || ''), String(code || ''), true);
  },
  gastchats(code) {
    const cg = bronnen.commGast();
    if (!cg) return [];
    return cg.voorZaak(code).filter((l) => l.lastFrom === 'guest').slice(0, 50).map((l) => {
      const [, lid, ...dept] = l.key.replace(/^gast:/, '').split('|');
      const vraag = cg.berichten(code, lid, dept.join('|'), 6, 'zaak').filter((m) => m.from === 'guest').slice(-3).map((m) => m.text).join('\n');
      return { key: l.key, codenaam: l.codename, afdeling: l.dept, vraag: vraag.slice(0, 600) };
    });
  },
  gastAntwoord(code, key, tekst, wie) {
    const cg = bronnen.commGast();
    if (!cg) return { error: 'de gastchat is niet beschikbaar' };
    const [zaak, lid, ...rest] = String(key || '').replace(/^gast:/, '').split('|');
    const dept = rest.join('|'), z = String(code || '');
    const lijst = String(zaak || '').toUpperCase() === z && lid ? cg.berichten(z, lid, dept, 1, 'zaak') : [];
    if (!lijst.length) return { error: 'dit gesprek hoort niet (meer) bij de zaak' };
    if (lijst[0].from !== 'guest') return { error: 'er is intussen al geantwoord in dit gesprek; er is niets gestuurd' };
    cg.stuurZaak(z, lid, dept, String(tekst || '').slice(0, 500), wie || null);
    const n = bronnen.notify && bronnen.notify();
    if (n) try { n(lid, { icon: 'berichten', title: 'Antwoord · ' + dept, body: String(tekst).slice(0, 90), scope: 'gchat' }); } catch (e) { /* melding is een extraatje */ }
    return { ok: true };
  },
  postdraden(code, nuMs) {
    const rt = bronnen.rtmail(), adres = adresVoor('zaak', String(code || ''));
    if (!rt || !adres) return [];
    return wachtendeDraden(rt, adres, Number.isFinite(nuMs) ? nuMs : Date.now()).slice(0, 50)
      .map((m) => ({ key: 'post:' + m.id, codenaam: m.van, afdeling: m.onderwerp, vraag: String(m.tekst || '').slice(0, 600) }));
  },
  postAntwoord(code, key, tekst, wie) {
    const rt = bronnen.rtmail(), adres = adresVoor('zaak', String(code || ''));
    if (!rt || !adres) return { error: 'RTMAIL is niet beschikbaar' };
    const id = String(key || '').replace(/^post:/, '');
    const bron = wachtendeDraden(rt, adres, Date.now()).find((m) => m.id === id);
    if (!bron) return { error: 'deze draad wacht niet (meer) op de zaak; er is niets gestuurd' };
    const m = rt.stuur({ van: adres, naar: bron.van, antwoordOp: bron.id, soort: 'antwoord', bron: 'zaak',
      onderwerp: /^re:/i.test(bron.onderwerp) ? bron.onderwerp : 'Re: ' + bron.onderwerp,
      tekst: String(tekst || '') + '\n\n-- ' + (wie || 'de leiding') + ', namens de zaak' });
    return m && m.error ? m : { ok: true };
  },
  tickets(code) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return (b && b.zaakTickets ? b.zaakTickets(String(code || '')) : []).slice(0, 50).map((t) => ({ key: 'ticket:' + t.id,
      codenaam: t.melder || 'een melder', afdeling: t.onderwerp, vraag: String(t.tekst || t.onderwerp || '').slice(0, 600), prioriteit: t.prioriteit }));
  },
  ticketReactie(code, key, tekst, wie) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    if (!b || !b.zaakReactie) return { error: 'Werk OS is niet beschikbaar' };
    return b.zaakReactie(String(code || ''), String(key || '').replace(/^ticket:/, ''), tekst, wie);
  }
});
