/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor het
   POSTVAK VAN DE ZAAK (Support, MARKETING.md par. 6.4). Apart van
   ./kanalentoegang-afdelingen.js zodat de post en de gastchat niet in een
   bestand door elkaar lopen. Alles gaat via rtmail.postvak en rtmail.verzonden,
   die achter het vangnet van kern/rtmail-leiding.js lezen.

   LEZEN: de draden waarin de afzender het laatste woord heeft, uit de laatste
   dertig dagen; systeemberichten, automatische berichten, eigen zaakpost en
   geblokkeerde of gevaarlijke post niet. SCHRIJVEN: een door de manager
   goedgekeurd antwoord in die draad, vanaf het zaakadres, met de naam van wie
   het goedkeurde eronder -- het adres is gedeeld, de hand niet. */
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
  }
});
