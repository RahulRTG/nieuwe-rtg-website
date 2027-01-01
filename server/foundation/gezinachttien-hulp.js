/* RTFoundation (deelmodule): DE OUDER WERKT NIET MEE (besluit eigenaar, 30 december 2026).

   Een jongere van 18 heeft geen link en geen open sessie meer. Dan vraagt hij het kantoor. Hij
   noemt zijn voornaam in het gezin en een kenmerk: de gezinscode, zijn eigen codenaam of die van
   zijn ouder. De maat is de geboortedatum die een keurder van zijn DOCUMENT overnam (geborenBron
   'paspoort'), en niet de datum die de ouder intypte.

   HET ANTWOORD IS ALTIJD HETZELFDE: de vraag ligt bij RTG. Of er een profiel is hoort hij niet, want
   dan kon een buitenstaander namen proberen. Daarom wordt elke vraag bewaard en elke vraag geremd,
   en beslist over elke vraag een mens. Bewaard is wie het vroeg en waar het heen wijst; de voornaam
   en het kenmerk niet.

   De medewerker die beslist: ./gezinachttien-balie.js. Na een vrijgave kiest de jongere zelf verder,
   langs dezelfde weg als met een link (./gezinachttien.js). */
'use strict';
const { accountInGezin } = require('./gezinsgezag');
const glad = v => String(v || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

module.exports = ({ G, F, save, nu, rid, schoon, eigenVeld, bewerkCollectie, volwassenAccount, lidVan, vertel, meld, teVaak, misluktePoging, gezinscode }) => {
  // de datum van het document, uit de kluis; komt laat binnen (opzet/kernlaag1.js)
  let document = () => null;
  const setDocument = fn => { document = typeof fn === 'function' ? fn : () => null; };
  const nuMs = () => Date.parse(nu());
  const vragen = (f = F()) => f.ingangVragen || {};
  const van = (userId, f) => (userId == null ? null : eigenVeld(vragen(f), String(userId)) || null);
  const isVrij = h => !!h && h.stand === 'vrij' && Date.parse(h.verlooptAt) > nuMs();
  const open = p => !!p && !p.account && p.rol === 'kind';
  function bij(h, gezinnen = G()) {
    const g = h && h.code ? eigenVeld(gezinnen, h.code) : null, p = g ? eigenVeld(g.profielen, h.profielId) : null;
    return open(p) ? { g, p } : null;
  }
  const datumKlopt = (p, datum) => !!datum && (p.geboren === datum || (p.geborenWas || []).includes(datum));

  // wat de jongere over zijn vraag leest; niets hiervan hangt af van een gevonden profiel
  function mijn(userId) {
    const h = lidVan(userId) ? null : van(userId);
    if (!h) return null;
    const stand = h.stand === 'vrij' && !isVrij(h) ? 'verlopen' : lang.loopt(h) ? 'gevraagd' : h.stand;
    return Object.assign({ stand, at: h.at }, h.stand === 'geweigerd' ? { reden: h.reden } : {}, stand === 'vrij' ? { tot: h.verlooptAt } : {});
  }
  // het profiel dat voor dit account is vrijgegeven
  const vrij = (userId, f = F()) => { const h = van(userId, f); return isVrij(h) ? bij(h, f.gezinnen || {}) : null; };

  /* Eerst de datum van het document; is er zo geen, dan een profiel dat verder klopt. Twee treffers
     is geen treffer. Wie al bij het gezin hoort, vraagt er niets. `ookAnder`: de naam van dit account is
     ook die van een volwassene in dit gezin; dan is de voornaam geen bewijs (./gezinachttien-balie.js). */
  function wijs(wie, b, gezinnen) {
    const naam = glad(b.naam), kenmerk = glad(b.kenmerk), ruw = String(b.kenmerk || '').trim();
    const code = (gezinscode && gezinscode.vind(ruw)) || ruw.toUpperCase(), raak = [];
    for (const g of Object.values(gezinnen)) for (const p of Object.values(g.profielen || {}))
      if (open(p) && glad(p.naam) === naam && !accountInGezin(g, wie.userId, p) &&
        (g.code === code || glad(p.codenaam) === kenmerk || glad(g.eigenaar && g.eigenaar.codenaam) === kenmerk)) raak.push({ g, p });
    const precies = raak.filter(s => datumKlopt(s.p, wie.geboren)), keuze = precies.length ? precies : raak;
    if (keuze.length !== 1) return {};
    const { g, p } = keuze[0], heet = x => !!wie.heet && wie.heet(glad(x.naam)) === true;
    return { code: g.code, profielId: p.id, ookAnder: Object.values(g.profielen).some(x => x !== p && x.rol !== 'kind' && heet(x)) };
  }

  async function vraag(wie, b, res) {
    const rem = 'ingangvraag:' + wie.userId;
    if (teVaak(res, rem)) return null;
    if (!volwassenAccount(wie.userId) || !wie.uitDocument)
      return { status: 403, hoe: 'paspoort', error: 'Laat eerst uw paspoort controleren in RTG iD. Een medewerker van RTG neemt uw geboortedatum over van het document; daarna kunt u verder.' };
    if (lidVan(wie.userId)) return { status: 409, error: 'Dit account heeft al een eigen ingang bij een gezin.' };
    if (!glad(b.naam) || !glad(b.kenmerk)) return { status: 400, error: 'Vul uw voornaam in het gezin in, en de gezinscode of een codenaam.' };
    misluktePoging(rem, 10, 60); // elke vraag telt: een rem die alleen bij missen telt, verraadt de treffer
    const naamKlopt = !!wie.heet && wie.heet(glad(b.naam)) === true;
    await bewerkCollectie('foundation', f => {
      const al = van(wie.userId, f), doel = wijs(wie, b, f.gezinnen || {});
      if ((isVrij(al) || lang.loopt(al)) && bij(al, f.gezinnen || {})) return { ok: true };
      if (al && al.stand === 'gevraagd') Object.assign(al, { code: null, profielId: null, ookAnder: false }, doel, { naamKlopt }); // verbeterd, dezelfde vraag
      else (f.ingangVragen = f.ingangVragen || {})[wie.userId] = Object.assign({ id: 'ih_' + rid(9), userId: wie.userId, codenaam: wie.codenaam, at: nu(), stand: 'gevraagd', naamKlopt }, doel);
      return { ok: true };
    });
    return { ok: true, hulp: mijn(wie.userId) };
  }

  // op papier nog geen 18: twee medewerkers, en de ouder kan bezwaar maken
  const lang = require('./gezinachttien-bezwaar')({ F, nu, schoon, bewerkCollectie }, { vragen, bij });
  // de medewerker die beslist
  const { rij, beslis, weeg } = require('./gezinachttien-balie')({ G, F, save, nu, schoon, bewerkCollectie, volwassenAccount, vertel, meld },
    { vragen, bij, isVrij, datumKlopt, document: id => document(id), lang });

  // voor ./gezinachttien-bewaar.js: is dit profiel vrijgegeven, of ligt er een vraag die nog kan slagen?
  const over = (g, p) => Object.values(vragen()).filter(h => h.code === g.code && h.profielId === p.id);
  const lopendeVrijgave = (g, p) => over(g, p).find(isVrij) || null;
  const kanSlagen = h => { const w = weeg(h); return w.kan && !w.eerste; }; // wat nog niemand beoordeelde houdt een kind van onder de 18 niet vast
  const loopt = (g, p) => !!lopendeVrijgave(g, p) || over(g, p).some(h => (h.stand === 'gevraagd' || lang.loopt(h)) && kanSlagen(h));
  // zijn account gaat weg voordat er iets is overgezet
  function vergeet(userId) { if (!van(userId)) return false; delete F().ingangVragen[userId]; save(); return true; }
  return { vraag, mijn, vrij, rij, beslis, vergeet, loopt, lopendeVrijgave, setDocument, bezwaar: lang };
};
