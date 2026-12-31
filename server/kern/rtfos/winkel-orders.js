/* Foundation OS: wat er na de koop met een bestelling gebeurt (zie ./winkel.js).

   De koper zag een stand die nooit bewoog, en "geannuleerd" gaf geen cent terug. Nu:
   - het kantoor schrijft waar en wanneer het klaarligt; de koper krijgt dat als bericht;
   - annuleren gaat over het geld: eerst de terugbetaling langs RTG Pay, op een vaste sleutel
     per bestelling, dan pas de stand en de voorraad. Lukt de betaling niet, dan verandert er
     niets en leest de mens waarom;
   - de koper mag zelf annuleren zolang het nog bij de stichting ligt. Is het opgehaald of
     verstuurd, dan komt het eerst terug en doet het kantoor het: anders heeft iemand het
     artikel en zijn geld;
   - ligt het veertien dagen klaar, dan krijgt de koper een herinnering. Doet het kantoor
     dertig dagen niets, dan leest de koper dat hij zijn geld terug kan krijgen. */
'use strict';
const klok = require('../../lib/klok');
const DAG = 86400000;

module.exports = (ctx, { A, B, STANDEN }) => {
  const { schoon, audit, euro, save, meld = () => {} } = ctx;
  const nu = () => new Date(klok.nu()).toISOString();
  const vind = id => B().find(x => x.id === String(id || '')) || null;
  const bedrag = o => '\u20ac ' + euro(o.centen).toFixed(2).replace('.', ',');
  const zeg = (o, title, body) => meld(o.key, { icon: 'foundation', title, body, link: '/apps/foundation/winkel.html' });
  const beeld = o => ({ id: o.id, artikel: o.naam, aantal: o.aantal, euro: euro(o.centen), stand: o.stand, at: o.at,
    afhalen: o.afhalen || null, reden: o.reden || null, magAnnuleren: o.stand === 'klaar' });

  async function annuleer(o, reden, door) {
    if (o.stand === 'geannuleerd') return { ok: true, al: true, stand: o.stand };
    const pay = ctx.pay, zaak = o.ontvanger || (ctx.winkelOntvanger ? ctx.winkelOntvanger() : null);
    if (!pay || typeof pay.terugZaak !== 'function' || !zaak || !o.codenaam) return { status: 503, error: 'Terugbetalen kan nu niet. Er is niets veranderd.' };
    const r = await pay.terugZaak({ codenaam: o.codenaam, supplierCode: zaak, centen: o.centen,
      oms: 'RTFoundation winkel -- terug: ' + o.naam, ref: o.id, idem: 'winkel-terug:' + o.id });
    if (!r || r.error) return { status: (r && r.status) || 502, error: (r && r.error) || 'Terugbetalen is niet gelukt. Er is niets veranderd.' };
    if (o.stand === 'geannuleerd') return { ok: true, al: true, stand: o.stand }; // de tweede tik wachtte op dezelfde betaling
    const a = A().find(x => x.id === o.artikelId);
    if (a && !o.op) a.voorraad += o.aantal; // `op`: betaald toen het al uitverkocht was (./winkel-naloop.js)
    Object.assign(o, { stand: 'geannuleerd', reden, standDoor: door, standAt: nu() });
    audit(door, 'winkel.geannuleerd', o.id, euro(o.centen) + ' terug');
    save();
    return { ok: true, stand: o.stand, terug: euro(o.centen) };
  }

  async function annuleerZelf(codenaam, b) {
    const ik = schoon(codenaam, 40), o = vind((b || {}).id);
    if (!ik || !o || o.codenaam !== ik) return { status: 404, error: 'Deze bestelling staat niet op jouw naam.' };
    if (o.stand === 'opgehaald') return { status: 409, error: 'Je hebt dit al opgehaald. Breng het terug naar de stichting, dan krijg je daar je geld terug.' };
    if (o.stand === 'verstuurd') return { status: 409, error: 'Je bestelling is al onderweg. Stuur haar terug naar de stichting, dan krijg je daar je geld terug.' };
    const r = await annuleer(o, 'door de koper', ik);
    if (r.ok && !r.al) zeg(o, 'Je bestelling is geannuleerd', o.naam + ': er staat ' + bedrag(o) + ' terug op je RTG-saldo.');
    return r.error ? r : { ...r, bestelling: beeld(o) };
  }

  // een late betaling waar geen bestelling meer bij hoort
  async function geefTerug(o) {
    const r = await annuleer(o, o.op ? 'Het artikel was op toen je betaling binnenkwam.' : 'Je betaling kwam later binnen.', 'systeem');
    if (r.ok && !r.al) zeg(o, 'Je krijgt je geld terug', o.naam + ' is niet doorgegaan. Er staat ' + bedrag(o) + ' terug op je RTG-saldo.');
    return r;
  }

  /* GRENDEL 4: een mens zet de stand. */
  function standZet(b, wie) {
    b = b || {};
    const o = vind(b.id);
    if (!o) return { status: 404, error: 'Deze bestelling bestaat niet.' };
    const stand = String(b.stand || ''), door = schoon(wie, 60) || 'kantoor';
    if (!STANDEN.includes(stand)) return { status: 400, error: 'Kies ' + STANDEN.join(', ') + '.' };
    if (stand === 'geannuleerd') {
      const reden = schoon(b.reden, 200);
      if (o.stand !== 'geannuleerd' && reden.length < 5) return { status: 400, error: 'Schrijf waarom. De koper leest dit.' };
      return annuleer(o, reden, door).then(r => {
        if (r.ok && !r.al) zeg(o, 'Je bestelling is geannuleerd', o.naam + ': ' + reden + ' Er staat ' + bedrag(o) + ' terug op je RTG-saldo.');
        return r;
      });
    }
    if (o.stand === 'geannuleerd') return { status: 409, error: 'Deze bestelling is geannuleerd en terugbetaald.' };
    const afhalen = stand === 'klaar' ? schoon(b.afhalen, 160) || o.afhalen || null : o.afhalen || null;
    if (o.stand === stand && (o.afhalen || null) === afhalen) return { ok: true, al: true, stand };
    Object.assign(o, { stand, afhalen, standDoor: door, standAt: nu() });
    audit(door, 'winkel.stand', o.id, stand);
    save();
    if (stand === 'klaar' && afhalen) { o.herinnerdAt = null; zeg(o, 'Je bestelling ligt klaar', o.naam + '. ' + afhalen); }
    else if (stand === 'verstuurd') zeg(o, 'Je bestelling is onderweg', o.naam + ' is verstuurd.');
    else if (stand === 'opgehaald') zeg(o, 'Opgehaald', o.naam + ' is opgehaald. Klopt er iets niet, breng het dan terug naar de stichting.');
    return { ok: true, stand };
  }

  /* De ronde (server/opzet/verloopronde.js). */
  function ronde() {
    let gedaan = 0;
    for (const o of B()) {
      if (o.stand !== 'klaar' || o.herinnerdAt || !o.key) continue;
      const oud = (klok.nu() - Date.parse(o.afhalen ? o.standAt : o.at)) / DAG;
      if (oud < (o.afhalen ? 14 : 30)) continue;
      o.herinnerdAt = nu(); gedaan++;
      if (o.afhalen) zeg(o, 'Je bestelling ligt nog klaar', o.naam + '. ' + o.afhalen + ' Wil je het niet meer, annuleer dan en je krijgt je geld terug.');
      else zeg(o, 'Je bestelling duurt lang', o.naam + ' ligt nog niet klaar. Je kunt annuleren; dan krijg je je geld terug.');
    }
    if (gedaan) save();
    return { gedaan };
  }

  // de aankoop blijft in de boeken; de koper gaat eruit
  function vergeet(codenaam) {
    const eigen = B().filter(o => o.codenaam === codenaam);
    for (const o of eigen) Object.assign(o, { codenaam: null, key: null, idem: null, standDoor: o.standDoor === codenaam ? 'koper' : o.standDoor });
    if (eigen.length) save();
    return eigen.length;
  }
  const uitvoer = codenaam => B().filter(o => o.codenaam === codenaam).map(beeld);
  return { beeld, zeg, geefTerug, annuleerZelf, standZet, ronde, vergeet, uitvoer };
};
