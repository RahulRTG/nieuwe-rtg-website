/* Het proefhuis op de RTFoundation: een beheerder, een tweede ouder, een kind en een
   broertje, met de stappen die de gezinswerelden delen (idemwereld-lus-huis.js en
   -huisdagen.js).

   Code en token reizen in het lijf: een sessiekop zou winnen, en een ledensessie
   opent geen gezin. Veel routes geven alleen "ok" terug; het nummer leest de keten na
   via de gewone leesroute (w.kijk), met het token van het gezinslid zelf. */
'use strict';
const { keten, eens, moet, metTekst, Ketenbreuk } = require('./idemlus');
const G = '/api/foundation/gezin/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const thuis = async (c, pad, lijf) => {
    const r = await c.post(G + pad, { idem: versSleutel('huis'), ...lijf });
    if (!r || r.status !== 200 || !r.data || r.data.error) throw new Ketenbreuk(G + pad + ' gaf ' + (r && r.status) + ': ' + ((r && r.data && r.data.error) || 'geen antwoord'));
    return r.data;
  };
  const sticht = async (c) => {
    const g = await thuis(c, 'maak', { gezinsnaam: 'Proefhuis', naam: 'Ouder', pin: '1357' });
    const mij = { code: moet(g.code, 'de gezinscode'), token: moet(g.token, 'het gezinstoken') };
    const erbij = async (naam, rol) => {
      const p = moet((await thuis(c, 'profiel/maak', { ...mij, naam, rol })).profiel, 'het profiel');
      const k = await thuis(c, 'profiel/kies', { gezinscode: g.gezinscode, profielId: p.id });
      return { id: p.id, code: mij.code, token: moet(k.token, 'het token van ' + naam) };
    };
    return { mij, ouder2: await erbij('Tweede Ouder', 'ouder'), kind: await erbij('Noor', 'kind'), broer: await erbij('Sem', 'kind') };
  };
  const huis = c => eens(c.w, 'proefhuis', () => sticht(c));
  const deur = p => ({ code: p.code, token: p.token });
  const als = async (c, wie, lijf) => ({ ...deur((await huis(c))[wie]), ...lijf });
  const zet = (pad, fn) => { uit[G + pad] = maak(fn); };
  const naam = (wat) => (wat || 'Proef') + ' ' + versSleutel('h').slice(-7);
  const lees = async (c, wie, lijst, tekst) => {
    if (!c.w.kijk) throw new Ketenbreuk('geen leesroute in deze ronde');
    const p = (await huis(c))[wie];
    return moet((metTekst(await c.w.kijk(G + p.code + '/' + lijst, p.token), tekst) || {}).id, 'het nieuwe stuk in ' + lijst);
  };
  /* Zet iets neer en geef het nummer: uit het antwoord, anders uit de lijst. */
  const nieuw = async (c, wie, pad, veld, lijf, lijst) => {
    const n = naam(), d = await thuis(c, pad, await als(c, wie, { ...lijf, [veld]: n }));
    return lijst ? lees(c, wie, lijst, n) : moet((metTekst(d, n) || {}).id, 'het nieuwe stuk uit ' + pad);
  };
  return { uit, thuis, sticht, huis, deur, als, zet, naam, lees, nieuw };
};
