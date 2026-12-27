/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor het
   POSTVAK VAN DE ZAAK (Support, MARKETING.md par. 6.4). Apart van
   ./kanalentoegang-afdelingen.js zodat de post en de gastchat niet in een
   bestand door elkaar lopen. Alles gaat via rtmail.wachtend, dat achter het vangnet
   van kern/rtmail-leiding.js leest en over de hele draad kijkt.

   LEZEN: de draden waarin de afzender het laatste woord heeft, uit de laatste
   dertig dagen; systeemberichten, automatische berichten, eigen zaakpost en
   geblokkeerde of gevaarlijke post niet. SCHRIJVEN: een door de manager
   goedgekeurd antwoord in die draad, vanaf het zaakadres, met de naam van wie
   het goedkeurde eronder -- het adres is gedeeld, de hand niet.

   SINDS 20 DECEMBER 2026 OOK een RTMAIL-TEAMPOSTVAK dat de manager aan de zaak
   koppelde (MARKETING.md par. 6.6a). Alleen een team waarvan hij met zijn eigen
   ledenaccount EIGENAAR is; dezelfde leesregel, en een teambericht dat in het
   team al als afgehandeld staat wacht niet meer.

   HET TEAM BLIJFT VAN HEM EN NIET VAN DE ZAAK. Vertrekt hij, dan komt hij de zaak
   niet meer in en kan hij dus ook niet meer loskoppelen; tot 22 december 2026 bleef
   de zaak zijn post lezen en in zijn naam antwoorden. Lezen en antwoorden lopen
   daarom allebei langs `teamVoorZaak`, en die geeft het team alleen zolang zijn
   eigenaar NU beheerder van de zaak is. */
'use strict';
const { adresVoor, zelfdeBus } = require('../kern/rtmail-adres');
const { beheertZaak } = require('../bedrijf/zaakketen');
const NIET_BEANTWOORDEN = ['bevestiging', 'afwezig', 'zaakpost'];

/* De draden van een postvak die op antwoord wachten, zonder wat een zaak niet hoort te
   beantwoorden. Er staat hier geen aantal: hoeveel er per keer op de balie komen
   bepaalt de agent, en die telt wat hij liet liggen. */
const wachtendeDraden = (rt, adres, nuMs) => rt.wachtend(adres, nuMs - 30 * 86400000).filter((m) => m.bron !== 'systeem' &&
  !NIET_BEANTWOORDEN.includes(m.soort) && !(m.veiligheid && m.veiligheid.inhoudGeblokkeerd) && !(m.links && m.links.gevaarlijk));

const teamVan = (bronnen, id) => { const t = bronnen.rtmailTeam && bronnen.rtmailTeam(); return t ? t.teamMet(String(id || '')) : null; };
const tekstVan = (m) => String(m.tekst || '').slice(0, 600);
/* Waarom op dit bericht geen antwoord meer gaat. `rij` is wat er nu nog wacht. Schreef de
   afzender door in dezelfde draad, dan is zij niet klaar, en dat staat er dan. Wat hij schreef
   niet: deze zin blijft op het voorstel, ook als het team niet meer bij de zaak hoort. */
function wachtNiet(rt, adres, rij, id, opWie) {
  const oud = rt.postvak(adres, { limit: 200 }).find((m) => m.id === id);
  return { error: oud && rij.some((m) => m.draad === oud.draad)
    ? 'in deze draad staat een nieuwer bericht; er is niets gestuurd. Wijs dit voorstel af en klik op Antwoorden voorstellen'
    : 'deze draad wacht niet (meer) op ' + opWie + '; er is niets gestuurd' };
}
/* Het team, of waarom het er niet (meer) bij hoort. Wat niet te vragen is, telt als nee. */
function teamVoorZaak(bronnen, code, id) {
  const team = teamVan(bronnen, id);
  if (!team) return { waarom: 'het team bestaat niet meer' };
  return beheertZaak(bronnen.accounts && bronnen.accounts(), code, team.eigenaar) ? { team }
    : { waarom: 'de eigenaar van het team is geen beheerder meer van uw zaak' };
}

module.exports = (bronnen) => ({
  /* De teams waarvan dit lid eigenaar is: alleen die mag de manager koppelen. */
  eigenTeams(lidKey) {
    const t = bronnen.rtmailTeam && bronnen.rtmailTeam();
    if (!t || !lidKey) return [];
    return t.mijn({ key: lidKey }).teams.filter((x) => x.ikBenEigenaar).map((x) => ({ id: x.id, naam: x.naam, adres: x.adres }));
  },
  teamIsVan(teamId, lidKey) { const team = teamVan(bronnen, teamId); return !!(team && lidKey && team.eigenaar === lidKey); },
  /* Hoort dit team NU bij deze zaak? De marketingbalie vraagt het bij elke lezing (kern/marketing/teampost.js). */
  teamNu(code, teamId) { const { team, waarom } = teamVoorZaak(bronnen, code, teamId); return team ? { ok: true } : { ok: false, waarom }; },
  teamdraden(code, teamId, nuMs) {
    const rt = bronnen.rtmail(), { team } = teamVoorZaak(bronnen, code, teamId);
    if (!rt || !team) return [];
    return wachtendeDraden(rt, team.adres, Number.isFinite(nuMs) ? nuMs : Date.now())
      .filter((m) => !(team.afgehandeld || {})[m.id])
      .map((m) => ({ key: 'team:' + team.id + ':' + m.id, codenaam: m.van, afdeling: team.naam + ': ' + m.onderwerp, vraag: tekstVan(m) }));
  },
  teamAntwoord(code, teamId, key, tekst, wie) {
    const rt = bronnen.rtmail(), { team, waarom } = teamVoorZaak(bronnen, code, teamId);
    if (!rt || !team) return { error: (waarom || 'RTMAIL is niet beschikbaar') + '; er is niets gestuurd' };
    const id = String(key || '').replace('team:' + team.id + ':', '');
    const rij = wachtendeDraden(rt, team.adres, Date.now()).filter((m) => !(team.afgehandeld || {})[m.id]), bron = rij.find((m) => m.id === id);
    if (!bron) return wachtNiet(rt, team.adres, rij, id, 'het team');
    const m = rt.stuur({ van: team.adres, naar: bron.van, antwoordOp: bron.id, soort: 'team', bron: 'zaak',
      onderwerp: /^re:/i.test(bron.onderwerp) ? bron.onderwerp : 'Re: ' + bron.onderwerp,
      tekst: String(tekst || '') + '\n\n-- ' + (wie || 'de leiding') + ', namens ' + team.naam });
    return m && m.error ? m : { ok: true };
  },
  postdraden(code, nuMs) {
    const rt = bronnen.rtmail(), adres = adresVoor('zaak', String(code || ''));
    if (!rt || !adres) return [];
    return wachtendeDraden(rt, adres, Number.isFinite(nuMs) ? nuMs : Date.now())
      .map((m) => ({ key: 'post:' + m.id, codenaam: m.van, afdeling: m.onderwerp, vraag: tekstVan(m) }));
  },
  postAntwoord(code, key, tekst, wie) {
    const rt = bronnen.rtmail(), adres = adresVoor('zaak', String(code || ''));
    if (!rt || !adres) return { error: 'RTMAIL is niet beschikbaar' };
    const id = String(key || '').replace(/^post:/, '');
    const rij = wachtendeDraden(rt, adres, Date.now()), bron = rij.find((m) => m.id === id);
    if (!bron) return wachtNiet(rt, adres, rij, id, 'de zaak');
    const m = rt.stuur({ van: adres, naar: bron.van, antwoordOp: bron.id, soort: 'antwoord', bron: 'zaak',
      onderwerp: /^re:/i.test(bron.onderwerp) ? bron.onderwerp : 'Re: ' + bron.onderwerp,
      tekst: String(tekst || '') + '\n\n-- ' + (wie || 'de leiding') + ', namens de zaak' });
    return m && m.error ? m : { ok: true };
  }
});
