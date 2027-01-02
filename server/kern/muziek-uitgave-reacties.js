/* RTG Klankwerk (deelmodule van de uitgave): WAT ANDEREN ERBIJ SCHRIJVEN, en een uitgave of een
   reactie melden bij RTG (./inhoudmelding.js).

   Een reactie draagt sinds 2 januari 2027 een nummer en de sleutel van de schrijver, zodat zij
   te melden is en de schrijver bezwaar kan maken. De sleutel gaat nooit naar buiten. Oudere
   reacties hebben geen nummer; die gaan weg met de uitgave waar ze onder staan. */
'use strict';
const { eigenVeld } = require('./util');
const MAX_REACTIES = 200;

module.exports = ({ U, save, crypto, schoon, codenaamVan, uitgaveMet, vanTrack, melding }) => {
  const publiek = (r, key) => ({ codenaam: r.codenaam, tekst: r.tekst, at: r.at, ...(r.id ? { id: r.id } : {}), ...(key && r.key === key ? { vanMij: true } : {}) });
  const onder = id => eigenVeld(U().reacties, id) || [];

  function reageer(sess, id, tekst) {
    const u = uitgaveMet(id);
    if (!u) return { status: 404, error: 'Deze uitgave bestaat niet.' };
    const t = schoon(tekst, 300);
    if (!t) return { status: 400, error: 'Schrijf eerst iets.' };
    const rij = U().reacties[u.id] = U().reacties[u.id] || [];
    const r = { id: 'r' + crypto.randomBytes(6).toString('hex'), key: sess.key, codenaam: codenaamVan(sess.key), tekst: t, at: new Date().toISOString() };
    rij.push(r);
    if (rij.length > MAX_REACTIES) U().reacties[u.id] = rij.slice(-MAX_REACTIES);
    save();
    return { status: 200, ok: true, reactie: publiek(r, sess.key) };
  }
  const reacties = (id, key) => ({ status: 200, reacties: onder(id).slice(-60).map(r => publiek(r, key)) });

  function plek(id) { // <uitgave>-<reactie>
    const [uid, rid] = String(id).split('-');
    return { uid, rij: uitgaveMet(uid) && rid ? onder(uid).find(r => r.id === rid) || null : null };
  }
  if (melding) {
    melding.bron('uitgave', { naam: 'Klankwerk', scherm: '/apps/zaal.html',
      item: id => { const u = uitgaveMet(id); return u ? { key: u.key, codenaam: codenaamVan(u.key), tekst: u.naam + (u.toelichting ? ' · ' + u.toelichting : '') } : null; },
      haal(id) {
        const rij = uitgaveMet(id), erbij = onder(id);
        U().lijst = U().lijst.filter(x => x.id !== rij.id);
        delete U().reacties[rij.id];
        return { rij, reacties: erbij };
      },
      zet({ rij, reacties: erbij }) {
        const nu = vanTrack(rij.trackId);
        if (nu && nu.id !== rij.id) return false; // de maker gaf het stuk intussen opnieuw uit
        if (!nu) { U().lijst.push(rij); U().lijst.sort((a, b) => String(b.at).localeCompare(String(a.at))); U().reacties[rij.id] = erbij; }
        return true;
      },
      wis() { /* er hoort geen bestand bij */ } });
    melding.bron('uitgavereactie', { naam: 'Klankwerk \u00b7 reactie', scherm: '/apps/zaal.html',
      item: id => { const { rij } = plek(id); return rij ? { key: rij.key, codenaam: rij.codenaam, tekst: rij.tekst } : null; },
      haal(id) { const { uid, rij } = plek(id); U().reacties[uid] = onder(uid).filter(r => r !== rij); return { uid, rij }; },
      zet({ uid, rij }) {
        if (!uitgaveMet(uid)) return false; // de uitgave is weg
        U().reacties[uid] = onder(uid).concat(rij).sort((a, b) => String(a.at).localeCompare(String(b.at)));
        return true;
      },
      wis() { /* er hoort geen bestand bij */ } });
  }
  const meld = (sess, id, reactieId, reden) => melding.meld(sess.key, reactieId ? 'uitgavereactie' : 'uitgave', reactieId ? id + '-' + reactieId : id, reden);

  return { reageer, reacties, meld };
};
