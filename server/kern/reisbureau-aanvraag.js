/* De aanvraagmutatie blijft bij de reisbureau-eigenaar. */
'use strict';
const {maakPrijsgrond,lidPrijsbeeld}=require('./reisbureau-prijsgrond');
module.exports=({opslag,eap,crypto,nu,save,visum,dossier})=>{
  // een lid vraagt een reis aan; de aanvraag komt bij het reisbureau te liggen
  async function boek(sess, codename, data) {
    data = data || {};
    const trip = opslag.reizen().find(t => t.id === String(data.tripId || ''));
    if (!trip) return { status: 404, error: 'Reis niet gevonden.' };
    const personen = Math.min(20, Math.max(1, Math.round(Number(data.personen) || 1)));
    const vertrek = /^\d{4}-\d{2}-\d{2}$/.test(String(data.vertrek || '')) ? data.vertrek : null;
    const notitie = String(data.notitie || '').replace(/[<>]/g, '').trim().slice(0, 300);
    const pp = Math.max(0, Number(trip.netto) || 0);
    const rij = opslag.pakAanvragen();
    // dubbele aanvraag remmen: dezelfde reis, nog open, van hetzelfde lid
    if (!eap && rij.some(a => !a.keten && a.status === 'aangevraagd' && a.customerKey === sess.key && a.tripId === trip.id))
      return { status: 409, error: 'Je aanvraag voor deze reis staat al open. Een reisadviseur neemt contact met je op.' };
    const entry = {
      ref: 'RTG-R-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      tripId: trip.id, titel: trip.title, bestemming: trip.dest,
      customerKey: sess.key, codename, personen, vertrek, notitie,
      prijs: { pp, totaal: Math.round(pp * personen * 100) / 100, valuta: 'EUR' },
      prijsgrond: maakPrijsgrond(trip),
      status: 'aangevraagd', at: nu()
    };
    if (eap) {
      const r = await eap.insert(entry, data.eap, data.eap ? eap.normalize({tripId:trip.id,personen,vertrek:vertrek||'',notitie}) : null);
      if (r.error) return r;
      if (r.existing) return { status:409, error:'Deze uitvoering bestaat al. Controleer de bestaande ontvangst.' };
    } else {
      if (data.eap) return {status:503,error:'Duurzame uitvoering is niet beschikbaar.'};
      rij.unshift(entry); opslag.zetAanvragen(rij.slice(0, 5000)); save();
    }
    // is de bestemming visumplichtig, dan staat de aanvraag-taak meteen klaar
    const vt = visum();
    const taak = vt ? (await vt.bijBoeking(sess.key, { ref: entry.ref, bestemming: trip.dest, vertrek })).taak : null;
    /* En de reis komt in het dossier van het lid te staan. Dit is de plek waar
       een reisdossier ONTSTAAT: hiervoor kwam de enige reis die een lid ooit
       had uit de demo-seed (zie kern/lid/reisdossier.js). */
    const dossierUit = dossier && dossier.zetAanvraag(sess.key, { ...entry, dates: trip.dates || null });
    if (data.eap && dossier && /^user-\d+$/.test(sess.key) && !dossierUit)
      throw new Error('Dossier niet bevestigd; bestaande aanvraag eerst controleren.');
    if (eap) await eap.complete(data.eap);
    return { ok: true, aanvraag: lidPrijsbeeld(entry), visumtaak: taak };
  }

  return boek;
};
