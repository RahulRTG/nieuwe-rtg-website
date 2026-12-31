/* RTFoundation (deelmodule): EEN KIND WORDT 13, 16 EN 18.

   Tot december 2026 bleef een kinderprofiel voor altijd een kinderprofiel: de ouder kon
   het ook op zijn dertigste nog openen, en niemand hoorde dat er iets veranderde.

   VANAF 18 IS HET PROFIEL VAN DE JONGVOLWASSENE. Dat rekent `zelfstandig` (lib/leeftijd.js)
   uit de geboortedatum, dus het geldt op de verjaardag zelf. De ouder opent het profiel niet
   meer (./gezinseigenaar.js), zet er geen pincode op (`bewaak` hieronder), en ziet geen
   gezondheidskaart, school of contacten meer. De rol op het profiel blijft staan zoals hij
   was: daar hangen het leerdossier en de gegeven toestemmingen aan.

   DE OVERGANG doet de jongvolwassene zelf, met een EIGEN RTG-account, en RTG verleent hier
   niets: dat account moet al door een mens zijn gecontroleerd (volwassen(): account, A3, 18)
   en dezelfde geboortedatum dragen als het profiel. Zo kan een ouder met de uitnodiging in
   de hand niet zelf de nieuwe eigenaar worden. Er komt ook geen pas uit voort.
   De datum telt alleen als een keurder hem van het document overnam: een zelf getypte datum plus de
   link van de ouder is geen bewijs. En een account dat al bij dit gezin hoort, neemt niets over.
   Aantonen welk profiel van hem is gaat op twee manieren: met de gezinssessie die nog op zijn toestel
   staat (die opent verder niets meer, ./gezinstoken.js), of met een eenmalige uitnodiging die de
   ouder doorgeeft. Werkt de ouder niet mee, dan geeft het kantoor vrij (./gezinachttien-hulp.js).

   WIE NIETS DOET, VERLIEST NIETS. Alles blijft bewaard en blijft dicht. Na dertig dagen komt
   er een herinnering, en daarna is het stil. Verdwijnt het gezin intussen: ./gezinachttien-bewaar.js.
   Wat een beheerder niet meer mag: ./gezinachttien-bewaak.js. */
'use strict';
const crypto = require('crypto');
const { zelfstandig } = require('../lib/leeftijd');
const spullen = require('./gezinachttien-spullen');

const DAG = 86400000;
const GELDIG_MS = 7 * DAG;

module.exports = (gctx, { volwassenAccount, aanGezinslid, wisGezin }) => {
  const { G, F, save, nu, eigenVeld, gezinstoken, bewerkCollectie, teVaak, misluktePoging, goedePoging } = gctx;
  const hash = w => crypto.createHash('sha256').update(String(w || '')).digest('hex');
  const gelijk = (a, b) => { const x = Buffer.from(String(a || ''), 'hex'), y = Buffer.from(String(b || ''), 'hex');
    return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
  const nuMs = () => Date.parse(nu());
  const leer = require('./gezinachttien-leer')(gctx); // meenemen of wissen
  const { ronde, vertel, meld, setMelder } = require('./gezinachttien-ronde')({ G, save, nu, aanGezinslid, leer, ruim: () => bewaar.ruim() });

  const gezinVanOuder = userId => (userId == null ? null
    : Object.values(G()).find(g => g.eigenaar && g.eigenaar.userId === userId && g.eigenaar.via !== 'zelfstandig') || null);
  function lidVan(userId, gezinnen = G()) {
    if (userId == null) return null;
    for (const g of Object.values(gezinnen)) for (const p of Object.values(g.profielen || {}))
      if (p && p.zelfstandig && p.account && p.account.userId === userId) return { g, p };
    return null;
  }

  // de ouder werkt niet mee: het kantoor (./gezinachttien-hulp.js)
  const hulp = require('./gezinachttien-hulp')(Object.assign({}, gctx, { volwassenAccount, lidVan, vertel, meld }));
  const bewaar = require('./gezinachttien-bewaar')(gctx, { hulp, leer, wisGezin, meld });

  /* De ouder geeft de sleutel door. Hij opent er zelf niets mee. */
  function uitnodig({ userId, profielId }) {
    const g = gezinVanOuder(userId), p = g && eigenVeld(g.profielen, String(profielId || ''));
    if (!p) return { status: 404, error: 'Dit profiel bestaat niet in je gezin.' };
    if (p.account) return { status: 409, error: 'Dit gezinslid heeft al een eigen ingang.' };
    if (!zelfstandig(p)) return { status: 409, error: 'Een eigen ingang kan vanaf 18 jaar.' };
    const geheim = crypto.randomBytes(24).toString('base64url');
    p.overgang = { sleutelHash: hash(geheim), at: nu(), verlooptAt: new Date(nuMs() + GELDIG_MS).toISOString() };
    save();
    return { ok: true, uitnodiging: g.code + '.' + geheim, verlooptAt: p.overgang.verlooptAt };
  }

  /* Welk profiel, en is deze mens dat? Twee losse vragen, allebei verplicht. */
  function zoek(b, f, userId) {
    const gezinnen = f.gezinnen || {};
    if (b.vrijgave === true) return hulp.vrij(userId, f);
    const m = /^([A-Z0-9]{6})\.([A-Za-z0-9_-]{30,60})$/.exec(String(b.uitnodiging || '').trim());
    if (m) {
      const g = eigenVeld(gezinnen, m[1]), h = hash(m[2]);
      let p = null;
      for (const x of Object.values((g && g.profielen) || {}))
        if (x.overgang && gelijk(x.overgang.sleutelHash, h) && Date.parse(x.overgang.verlooptAt) > nuMs()) p = x;
      return p ? { g, p } : null;
    }
    const g = eigenVeld(gezinnen, String(b.code || '').toUpperCase());
    const p = g && b.token ? gezinstoken.wijst(g, b.token) : null;
    return p ? { g, p } : null;
  }
  function toets({ userId, geboren, uitDocument }, s) {
    if (!s || !zelfstandig(s.p) || s.p.rol !== 'kind') return { status: 404, error: 'Deze uitnodiging bestaat niet, is gebruikt of is verlopen.' };
    if (s.p.account) return { status: 409, error: 'Dit profiel heeft al een eigen ingang.' };
    if ((s.g.eigenaar && s.g.eigenaar.userId === userId) || Object.values(s.g.profielen).some(p => [p.account, p.koppel].some(a => a && a.userId === userId)))
      return { status: 403, error: 'Uw account hoort al bij dit gezin. Alleen de jongere zelf neemt dit profiel over.' };
    if (!volwassenAccount(userId) || uitDocument !== true) return { status: 403, hoe: 'paspoort', error: 'Laat eerst uw paspoort controleren in RTG iD. Een medewerker van RTG neemt uw geboortedatum over van het document; daarna kunt u verder.' };
    if (geboren !== s.p.geboren) return { status: 403, error: 'De geboortedatum van dit account is een andere dan die van het profiel. Klopt er iets niet, vraag dan RTG om hulp in Mijn gezin.' };
    if (lidVan(userId)) return { status: 409, error: 'Dit account heeft al een eigen ingang bij een gezin.' };
    return null;
  }
  function bekijk(wie, b, res) {
    const rem = 'overgang:' + wie.userId;
    if (teVaak(res, rem)) return null;
    const s = zoek(b, F(), wie.userId), nee = toets(wie, s);
    if (nee) { if (nee.status === 404) misluktePoging(rem, 8, 15); return nee; }
    goedePoging(rem);
    return { ok: true, naam: s.p.naam, gezinNaam: s.g.naam, stukken: spullen.lijst(s.g, s.p).concat({ id: 'leerdossier', naam: 'Mijn leerdossier (doelen, oefeningen en bijles)', aantal: leer.aantal(s.g, s.p) }),
      scholen: leer.scholen(s.g, s.p) };
  }
  /* De keuze zelf, als EEN transactie op de gezinnen: twee tikken geven een overgang. */
  async function kies(wie, b, res) {
    const rem = 'overgang:' + wie.userId;
    if (teVaak(res, rem)) return null;
    if (b.akkoord !== true) return { status: 400, error: 'Bevestig uw keuze.' };
    const weg = (Array.isArray(b.wissen) ? b.wissen : []).map(String);
    if (weg.some(x => x !== 'leerdossier' && !Object.hasOwn(spullen.SOORTEN, x))) return { status: 400, error: 'Onbekende keuze.' };
    const uit = await bewerkCollectie('foundation', f => {
      const s = zoek(b, f, wie.userId), nee = toets(wie, s);
      if (nee) return nee;
      const { g, p } = s;
      for (const soort of weg) if (soort === 'leerdossier') p.leerWis = true; else spullen.SOORTEN[soort].wis(g, p);
      if (g.locaties) delete g.locaties[p.id]; // live delen begint opnieuw, als hij dat wil
      p.account = { userId: wie.userId, at: nu() };
      p.zelfstandig = { at: nu(), gewist: weg };
      delete p.pin; delete p.passkey; delete p.overgang; delete p.bewaardTot; delete p.geborenWas;
      if (f.ingangVragen) delete f.ingangVragen[wie.userId];
      if (g.eigenaar && g.eigenaar.via === 'zelfstandig' && g.eigenaar.userId == null) g.eigenaar = { userId: wie.userId, at: nu(), via: 'zelfstandig' };
      gezinstoken.sluit(p);
      return { ok: true, code: g.code, profielId: p.id, gewist: weg };
    });
    if (!uit.ok) { if (uit.status === 404) misluktePoging(rem, 8, 15); return uit; }
    goedePoging(rem);
    const g = G()[uit.code], p = g.profielen[uit.profielId];
    if (p.leerWis) leer.wis(g, p); // lukt het nu niet, dan de uurronde
    vertel(g, p, 'overgezet'); save();
    meld(wie.userId, { title: 'Uw eigen ingang staat klaar', body: 'U opent uw profiel in FoundationOS voortaan met uw eigen account. Alleen u komt erin.' });
    if (leer.scholen(g, p).length) vertel(g, p, 'schoolkosten', { alleenZelf: true });
    return { ok: true, gewist: uit.gewist };
  }

  // het account van de jongvolwassene gaat weg
  function vergeet(userId) {
    hulp.vergeet(userId);
    const s = lidVan(userId); if (!s) return false;
    bewaar.haalWeg(s.g, s.p);
    return true;
  }
  return { ronde, uitnodig, bekijk, kies, lidVan, bewaak: require('./gezinachttien-bewaak')(gctx), houd: bewaar.houd, wisProfiel: bewaar.wisProfiel, vergeet, setMelder, setLeer: leer.setLeer, hulp, vertel, jongere: require('./gezinjongere')(gctx), kring: require('./gezinkring')(gctx) };
};
