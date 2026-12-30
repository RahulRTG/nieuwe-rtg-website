/* RTFoundation (deelmodule): DE OUDER WERKT NIET MEE (besluit eigenaar, 30 december 2026).

   Een jongere van 18 heeft geen link en geen open sessie meer. Dan vraagt hij het kantoor. Hij
   noemt zijn voornaam in het gezin en een kenmerk: de gezinscode, zijn eigen codenaam of die van
   zijn ouder. De machine zoekt daar een profiel bij met EXACT de geboortedatum die een keurder van
   zijn document overnam (geborenBron 'paspoort'); een zelf ingetypte datum volstaat hier niet.

   Een medewerker op naam geeft vrij, met een reden en eerst een regel in het inzagejournaal: geen
   spoor, geen vrijgave. Hij ziet de codenaam van de jongere en of de gegevens kloppen, en NIETS uit
   het gezin: geen namen, geen berichten, geen kaart. Na de vrijgave kiest de jongere zelf verder,
   langs dezelfde weg als met een link (./gezinachttien.js). */
'use strict';
const { zelfstandig } = require('../lib/leeftijd');
const DAG = 86400000, GELDIG = 30 * DAG;
const glad = v => String(v || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const NIET = { status: 404, error: 'Wij vinden geen profiel met deze gegevens. Controleer de voornaam en de gezinscode of codenaam, of bel ons via Hulp.' };

module.exports = ({ G, save, nu, rid, schoon, bewerkCollectie, volwassenAccount, lidVan, vertel, meld, teVaak, misluktePoging, goedePoging, gezinscode }) => {
  const nuMs = () => Date.parse(nu());
  const alle = (gezinnen = G()) => Object.values(gezinnen).flatMap(g => Object.values(g.profielen || {}).filter(Boolean).map(p => ({ g, p })));
  const van = (userId, gezinnen) => (userId == null ? null : alle(gezinnen).find(s => s.p.hulp && s.p.hulp.userId === userId) || null);
  const open = p => !p.account && zelfstandig(p);

  // wat de jongere over zijn vraag leest
  function mijn(userId) {
    const s = van(userId), h = s && !s.p.account ? s.p.hulp : null;
    if (!h) return null;
    const stand = h.stand === 'vrij' && Date.parse(h.verlooptAt) <= nuMs() ? 'verlopen' : h.stand;
    return Object.assign({ stand, at: h.at }, h.stand === 'geweigerd' ? { reden: h.reden } : {}, stand === 'vrij' ? { tot: h.verlooptAt } : {});
  }
  // het profiel dat voor dit account is vrijgegeven
  const vrij = (userId, gezinnen) => { const s = van(userId, gezinnen), h = s && s.p.hulp;
    return h && h.stand === 'vrij' && Date.parse(h.verlooptAt) > nuMs() ? s : null; };

  async function vraag(wie, b, res) {
    const rem = 'overgang:' + wie.userId;
    if (teVaak(res, rem)) return null;
    if (!volwassenAccount(wie.userId) || !wie.uitDocument)
      return { status: 403, hoe: 'paspoort', error: 'Laat eerst uw paspoort controleren in RTG iD. Een medewerker van RTG neemt uw geboortedatum over van het document; daarna kunt u verder.' };
    if (lidVan(wie.userId)) return { status: 409, error: 'Dit account heeft al een eigen ingang bij een gezin.' };
    const naam = glad(b.naam), kenmerk = glad(b.kenmerk), ruw = String(b.kenmerk || '').trim();
    const code = (gezinscode && gezinscode.vind(ruw)) || ruw.toUpperCase();
    if (!naam || !kenmerk) return { status: 400, error: 'Vul uw voornaam in het gezin in, en de gezinscode of een codenaam.' };
    const uit = await bewerkCollectie('foundation', f => {
      const gezinnen = f.gezinnen || {}, al = van(wie.userId, gezinnen);
      if (al && al.p.hulp.stand === 'gevraagd') return { ok: true, bestond: true };
      const raak = alle(gezinnen).filter(({ g, p }) => open(p) && p.rol === 'kind' && p.geboren === wie.geboren && glad(p.naam) === naam &&
        (g.code === code || glad(p.codenaam) === kenmerk || glad(g.eigenaar && g.eigenaar.codenaam) === kenmerk));
      if (raak.length !== 1) return NIET;
      const p = raak[0].p, h = p.hulp;
      if (h && h.userId !== wie.userId && ['gevraagd', 'vrij'].includes(h.stand)) return NIET;
      if (al) delete al.p.hulp;
      p.hulp = { id: 'ih_' + rid(9), userId: wie.userId, codenaam: wie.codenaam, at: nu(), stand: 'gevraagd', naamKlopt: glad(wie.naam).split(' ').includes(naam) };
      return { ok: true };
    });
    if (!uit.ok) { if (uit.status === 404) misluktePoging(rem, 5, 60); return uit; }
    goedePoging(rem);
    return { ok: true, hulp: mijn(wie.userId) };
  }

  // de rij van de Ledenbalie: geen gezinscode, geen naam, niets uit het gezin
  const nietZelf = (s, door) => door === 'user-' + s.p.hulp.userId || (s.g.eigenaar && door === 'user-' + s.g.eigenaar.userId) ||
    Object.values(s.g.profielen).some(p => p.account && door === 'user-' + p.account.userId);
  const rij = door => alle().filter(s => s.p.hulp && s.p.hulp.stand === 'gevraagd' && open(s.p))
    .sort((a, b) => a.p.hulp.at < b.p.hulp.at ? -1 : 1)
    .map(s => ({ id: s.p.hulp.id, codenaam: s.p.hulp.codenaam, at: s.p.hulp.at, naamKlopt: s.p.hulp.naamKlopt === true,
      gecontroleerd: volwassenAccount(s.p.hulp.userId), nietVoorU: !!nietZelf(s, door) }));

  async function beslis({ id, besluit, reden, door, noteer }) {
    const zoek = gezinnen => alle(gezinnen).find(s => s.p.hulp && s.p.hulp.id === String(id || '')) || null;
    const waarom = schoon(reden, 300), vrijgeven = besluit === 'vrijgeven';
    if (!vrijgeven && besluit !== 'weigeren') return { status: 400, error: 'Kies vrijgeven of weigeren.' };
    if (String(waarom || '').length < 8) return { status: 400, error: 'Schrijf kort waarom. De jongere leest dit bij weigeren.' };
    const nee = s => !s || !open(s.p) ? { status: 404, error: 'Deze vraag bestaat niet meer.' }
      : s.p.hulp.stand !== 'gevraagd' ? { status: 409, error: 'Deze vraag is al beslist.' }
        : nietZelf(s, door) ? { status: 403, error: 'U hoort bij dit gezin. Een andere medewerker beslist.' }
          : vrijgeven && !volwassenAccount(s.p.hulp.userId) ? { status: 409, error: 'De identiteitscontrole van dit account geldt niet meer.' } : null;
    const s = zoek(), fout = nee(s);
    if (fout) return fout;
    const h = s.p.hulp, spoor = await noteer({ door, over: { id: h.userId, codenaam: h.codenaam },
      waarom: 'Eigen ingang ' + (vrijgeven ? 'vrijgegeven: ' : 'geweigerd: ') + waarom, bron: 'ledenbalie/ingang' });
    if (!spoor.ok) return { status: spoor.status || 503, error: spoor.error };
    const uit = await bewerkCollectie('foundation', f => {
      const t = zoek(f.gezinnen || {}), weer = nee(t);
      if (weer) return weer;
      Object.assign(t.p.hulp, { stand: vrijgeven ? 'vrij' : 'geweigerd', door, beslistAt: nu(), reden: waarom },
        vrijgeven ? { verlooptAt: new Date(nuMs() + GELDIG).toISOString() } : {});
      return { ok: true, code: t.g.code, profielId: t.p.id, userId: t.p.hulp.userId };
    });
    if (!uit.ok) return uit;
    if (vrijgeven) { const g = G()[uit.code]; vertel(g, g.profielen[uit.profielId], 'vrijgegeven'); save(); }
    meld(uit.userId, vrijgeven
      ? { title: 'Uw eigen ingang is vrijgegeven', body: 'Open Mijn gezin in FoundationOS en kies wat u wilt houden. Dit kan dertig dagen.' }
      : { title: 'Uw eigen ingang is niet vrijgegeven', body: 'De reden staat in Mijn gezin in FoundationOS. U kunt het daar opnieuw vragen.' });
    return { ok: true, stand: vrijgeven ? 'vrij' : 'geweigerd' };
  }

  // zijn account gaat weg voordat er iets is overgezet
  function vergeet(userId) { let n = 0; for (const { p } of alle()) if (p.hulp && p.hulp.userId === userId) { delete p.hulp; n++; } if (n) save(); return n > 0; }
  return { vraag, mijn, vrij, rij, beslis, vergeet };
};
