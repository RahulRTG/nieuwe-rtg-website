/* Aanvraag-eigenaar: aanbodcontrole, bronverwijzing en ontvangst onder één
   collectiegrendel. Een Reisboek-verwijzing deelt geen documenten of notities.
   Dossier- en visumprojecties blijven bij hun bestaande eigenaren. */
'use strict';
const maakOpslag = require('./reisbureau-opslag');
const { maakPrijsgrond } = require('./reisbureau-prijsgrond');
const leesBron = require('./rechterhand/reisboek-aanvraagbron');
module.exports = ({ db, save, crypto, bewerkCollectie, nu, eap }) => {
  function maak(bron, sess, codename, data) {
    const opslag = maakOpslag({ db: { data: bron } });
    let voorbereiding;
    if (data.reisboekId != null) {
      const r = leesBron(bron.lifestyle, sess, data.reisboekId);
      if (r.error) return r;
      voorbereiding = r.verwijzing;
    }
    const trip = opslag.reizen().find(t => t.id === String(data.tripId || ''));
    if (!trip) return { status: 404, error: 'Reis niet gevonden.' };
    const personen = Math.min(20, Math.max(1, Math.round(Number(data.personen) || 1)));
    const vertrek = /^\d{4}-\d{2}-\d{2}$/.test(String(data.vertrek || '')) ? data.vertrek : null;
    const notitie = String(data.notitie || '').replace(/[<>]/g, '').trim().slice(0, 300);
    const pp = Math.max(0, Number(trip.netto) || 0);
    const rij = opslag.pakAanvragen();
    // dubbele aanvraag remmen: dezelfde reis, nog open, van hetzelfde lid
    if (rij.some(a => !a.keten && a.status === 'aangevraagd' && a.customerKey === sess.key && a.tripId === trip.id))
      return { status: 409, error: 'Je aanvraag voor deze reis staat al open. Een reisadviseur neemt contact met je op.' };
    const entry = {
      ref: 'RTG-R-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      tripId: trip.id, titel: trip.title, bestemming: trip.dest,
      customerKey: sess.key, codename, personen, vertrek, notitie,
      prijs: { pp, totaal: Math.round(pp * personen * 100) / 100, valuta: 'EUR' },
      prijsgrond: maakPrijsgrond(trip),
      status: 'aangevraagd', at: nu()
    };
    if (voorbereiding) entry.voorbereiding = voorbereiding;
    rij.unshift(entry);
    opslag.zetAanvragen(rij.slice(0, 5000));
    return { ok: true, entry, trip };

  }
  return async (sess, codename, data) => {
    if (typeof bewerkCollectie === 'function') {
      try {
        const shape = { partnerTrips: 'lijst', reisAanvragen: 'lijst',
          ...(data.reisboekId != null ? { lifestyle: 'kaart' } : {}) };
        const prepare = bron => maak(bron, sess, codename, data);
        if (eap) return await eap.receive(shape, prepare, sess.key, data);
        if (data.eap) return { status: 503, error: 'Duurzame uitvoering is niet beschikbaar.' };
        return await bewerkCollectie(shape, prepare, { duurzaam: true, verzoekdeelnemers: true });
      } catch (e) {
        if (e.status && e.status < 500) return { status: e.status, error: e.message };
        return { status: 503, error: 'Ontvangst is niet bevestigd. Controleer uw aanvragen voordat u opnieuw verstuurt.' };
      }
    }
    // Historische losse domeinproeven hebben geen opslagmotor. Een gekoppelde
    // aanvraag mag zonder de gezamenlijke opslaggrendel nooit slagen.
    if (data.eap || data.reisboekId != null) return { status: 503, error: 'De bronkoppeling is niet beschikbaar.' };
    const opslag = maakOpslag({ db }), oud = opslag.aanvragen();
    const bron = JSON.parse(JSON.stringify({ partnerTrips: opslag.reizen(), reisAanvragen: oud }));
    const r = maak(bron, sess, codename, data);
    if (r.error) return r;
    opslag.zetAanvragen(bron.reisAanvragen);
    try { save(); } catch (e) { opslag.zetAanvragen(oud); throw e; }
    return r;
  };
};
