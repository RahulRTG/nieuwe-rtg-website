/* De Pro-editor bewaart bronvelden en uitnodigingskopieën in dezelfde bundel.
   Revisiecontrole gebeurt bij de mutatie; een widget bezit geen eigen versie. */
'use strict';
module.exports = ({ vastleggen, ruw, crypto, nu, scho, isDatum, isTijd, HERHAAL, lidVan, sseToCustomer, notify, geblokkeerd }) => {
  const meldAgenda = require('./agenda-melding')({ notify, sseToCustomer });
  async function bewaarAfspraak(ownerKey, data) {
    let i, geweigerd, antwoord;
    const seintjes = [];
    const mis = await vastleggen(() => {
      const arr = ruw(ownerKey);
      i = data.id ? arr.find(x => x.id === data.id) : null;
      if (data.id && !i) { geweigerd = { error: 'Afspraak niet gevonden.' }; return; }
      if (i && i.vanKey) { geweigerd = { error: 'Een uitnodiging wijzigt u niet; u zegt ja of nee.' }; return; }
      if (i && data.revisie !== undefined && (!Number.isSafeInteger(data.revisie) || data.revisie !== (i.revisie || 0))) {
        geweigerd = { status: 409, error: 'Deze afspraak is elders gewijzigd. Uw invoer blijft hier staan. Kopieer wat u wilt behouden en open de actuele afspraak opnieuw.' }; return;
      }
      if (!i && arr.length >= 2000) { geweigerd = { error: 'Uw agenda zit vol; ruim eerst wat op.' }; return; }
      const datum = isDatum(data.datum) ? data.datum : i && i.datum;
      if (!isDatum(datum)) { geweigerd = { error: 'Kies een geldige datum.' }; return; }
      if (!i) { i = { id: 'ag' + crypto.randomBytes(4).toString('hex'), gedaan: false, at: nu() }; arr.push(i); }
      const was = [i.datum, i.tijd || null, i.eind || null, i.herhaal || 'geen', i.herhaalTot || null].join('|'), inhoud = [i.titel, i.plek, i.notitie].join('|');
      i.revisie = (i.revisie || 0) + 1;
      i.titel = scho(data.titel, 120) || i.titel || 'Afspraak'; i.datum = datum;
      i.tijd = isTijd(data.tijd) ? data.tijd : null;
      i.eind = isTijd(data.eind) && i.tijd && data.eind > i.tijd ? data.eind : null;
      i.plek = scho(data.plek, 120) || null;
      i.notitie = scho(data.notitie, 300) || null;
      i.herhaal = HERHAAL.includes(data.herhaal) ? data.herhaal : 'geen';
      i.herhaalTot = i.herhaal !== 'geen' && isDatum(data.herhaalTot) ? data.herhaalTot : null;
      const her = Math.round(Number(data.herinner));
      i.herinner = Number.isFinite(her) && her >= 0 && her <= 10080 && data.herinner !== null && data.herinner !== '' ? her : null;
      delete i.herinnerdOp;
      if (data.wie !== undefined) i.wie = scho(data.wie, 40) || null;
      if (!i.door && data.door) i.door = scho(data.door, 40) || null;
      /* EEN ANDERE TIJD VRAAGT OPNIEUW OM ANTWOORD. Het "ja" van gisteren ging over
         de tijd van gisteren. Een nieuwe titel of plek niet: daar zei niemand ja op. */
      const verplaatst = was !== [i.datum, i.tijd, i.eind, i.herhaal, i.herhaalTot].join('|');
      const anders = verplaatst || inhoud !== [i.titel, i.plek, i.notitie].join('|');
      for (const d of i.deelnemers || []) {
        const kopie = ruw(d.key).find(x => x.bronId === i.id && x.vanKey === ownerKey);
        if (kopie && !geblokkeerd(ownerKey, d.key)) Object.assign(kopie, { titel: i.titel, datum: i.datum, tijd: i.tijd, eind: i.eind,
          plek: i.plek, notitie: i.notitie, herhaal: i.herhaal, herhaalTot: i.herhaalTot, revisie: (kopie.revisie || 0) + 1 });
        if (!kopie || geblokkeerd(ownerKey, d.key)) continue; // zelf weggegooid: dat was zijn nee, en dat blijft het
        if (verplaatst) d.status = kopie.status = 'uitgenodigd';
        const lk = lidVan(d.key);
        if (lk && anders) seintjes.push([lk, { kind: verplaatst ? 'verplaatst' : 'gewijzigd', titel: i.titel, datum: i.datum, tijd: i.tijd }]);
      }
      antwoord = { ok: true, id: i.id, revisie: i.revisie };
    });
    if (geweigerd) return geweigerd;
    if (mis) return mis;
    await meldAgenda(seintjes);
    return antwoord;
  }

  /* DE KORTE WIJZIGROUTE, als er anderen bij de afspraak horen. ./agenda.js#wijzig kent geen
     genodigden: de organisator verzette de tijd en zij hoorden niets, en een genodigde kon in
     zijn eigen kopie een andere datum zetten. Geeft null als de gewone weg volstaat. */
  bewaarAfspraak.gedeeld = (ownerKey, data) => {
    const i = ruw(ownerKey).find(x => x.id === data.id);
    if (!i || !(i.vanKey || (i.deelnemers || []).length)) return null;
    const nieuw = {};
    for (const v of ['titel', 'datum', 'tijd', 'notitie'])
      if (data[v] != null && String(data[v]) !== String(i[v] == null ? '' : i[v])) nieuw[v] = data[v];
    return Object.keys(nieuw).length ? bewaarAfspraak(ownerKey, { ...i, wie: undefined, door: undefined, revisie: undefined, ...nieuw }) : null;
  };
  return bewaarAfspraak;
};
