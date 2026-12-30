/* Vaste afspraken: dezelfde Vakwerk-capaciteitspoort als losse aanvragen.
   Een tick heeft de actuele zaakbevoegdheid van zijn bestaande aanroeper;
   geen timer of HTTP-identiteit wordt hier verzonnen. */
'use strict';
const voordeel = require('../ledenvoordeel');
module.exports = ctx => {
  const { db, scho, crypto, notify, notifySupplier, sseToCustomer, sseToSupplier,
    vandaagStr, geldigeTijd, boekingsWerk, isVak } = ctx;
  const eigen = require('../eigencollectie')({ db, domein: 'kern/vakwerk/pro3', bezit: { vakRitmes: 'lijst' } });
  const lees = () => eigen.kijk('vakRitmes');
  const nu = () => new Date().toISOString();
  const pub = r => ({ id: r.id, supplierCode: r.supplierCode, zaak: r.supplierName, klant: r.customerCodename,
    dienst: r.dienstNaam, intervalWeken: r.intervalWeken, tijd: r.tijd, laatst: r.laatst || r.start, actief: r.actief });
  function plan(w, vind, agenda, r, datum) {
    const s = vind(r.supplierCode), d = s?.services?.find(x => x.id === r.serviceId);
    if (!isVak(s) || !d) return { status: 404, error: 'Deze dienst bestaat niet meer.' };
    if (s.settings?.ordersOpen === false) return { status: 409, error: 'Deze zaak neemt geen boekingen aan.' };
    const vrij = agenda.controleerAanvraag(s.code, d.id, datum, r.tijd);
    if (vrij.error) return vrij;
    const prijs = voordeel.prijsVoorLid(s, d.price);
    const b = { ref: 'RTG-B-' + crypto.randomBytes(6).toString('hex').toUpperCase(),
      supplierCode: s.code, supplierName: s.name,
      customerTier: r.customerTier, customerKey: r.customerKey, customerCodename: r.customerCodename,
      service: { id: d.id, name: d.name, soort: d.soort || 'dienst', duurMin: d.duurMin || null },
      price: prijs, ...voordeel.merk(s, d.price, prijs), wanneer: datum + ' ' + r.tijd, note: 'Vaste afspraak ' + r.id,
      betaalMoment: 'achteraf', status: 'aangevraagd', paid: false, at: nu() };
    w.boekingen.unshift(b); r.laatst = datum;
    return { ok: true, boeking: b };
  }
  async function ritmeTick(code, opties) {
    const uit = await boekingsWerk(opties, (w, vind, agenda) => {
      if (!isVak(vind(code))) return { status: 404, error: 'Zaak niet gevonden.' };
      const vd = vandaagStr(), gepland = [];
      for (const r of w.vakRitmes) {
        if (r.supplierCode !== code || !r.actief) continue;
        if (w.boekingen.some(b => b.supplierCode === code && b.note === 'Vaste afspraak ' + r.id &&
            b.status !== 'geweigerd' && String(b.wanneer || '').slice(0, 10) >= vd)) continue;
        let d = new Date((r.laatst || r.start) + 'T12:00:00Z');
        if (!Number.isFinite(d.getTime())) continue;
        if (r.laatst) d = new Date(d.getTime() + r.intervalWeken * 7 * 864e5);
        while (d.toISOString().slice(0, 10) < vd) d = new Date(d.getTime() + r.intervalWeken * 7 * 864e5);
        const p = plan(w, vind, agenda, r, d.toISOString().slice(0, 10));
        // Een vol of gewijzigd tijdvak laat het ritme intact voor menselijke opvolging.
        if (!p.error) gepland.push({ r: { ...r }, b: p.boeking });
      }
      return { ok: true, gepland };
    }, { vakRitmes: 'lijst' });
    if (uit.error) return uit;
    for (const { r, b } of uit.gepland) {
      notify(r.customerKey, { icon: 'agenda', title: r.supplierName,
        body: 'Uw vaste afspraak "' + r.dienstNaam + '" is aangevraagd voor ' + b.wanneer + '. Stoppen of verzetten kan altijd.', scope: 'orders' });
      sseToCustomer(r.customerKey || r.customerTier, 'sync', { scope: 'orders' });
    }
    if (uit.gepland.length) sseToSupplier(code, 'sync', { scope: 'orders' });
    return uit.gepland.length;
  }
  async function ritmeStart(sessie, body, opties) {
    const interval = Number(body?.intervalWeken), start = String(body?.start || '');
    if (![1, 2, 4].includes(interval)) return { status: 400, error: 'Kies elke week, elke 2 of elke 4 weken.' };
    if (!geldigeTijd(body?.tijd)) return { status: 400, error: 'Kies een tijd.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < vandaagStr()) return { status: 400, error: 'Kies een startdatum vanaf vandaag.' };
    const uit = await boekingsWerk(opties, (w, vind, agenda) => {
      const s = vind(body?.supplierCode), d = s?.services?.find(x => x.id === String(body?.serviceId || ''));
      if (!isVak(s) || !d) return { status: 404, error: 'Deze dienst bestaat niet meer.' };
      if (w.vakRitmes.filter(r => r.customerKey === sessie.key && r.actief).length >= 10)
        return { status: 429, error: 'U heeft al tien vaste afspraken lopen.' };
      if (w.vakRitmes.length >= 10000) return { status: 429, error: 'Archiveer oude vaste afspraken voordat u er meer toevoegt.' };
      const r = { id: 'RT-' + crypto.randomBytes(6).toString('hex').toUpperCase(),
        supplierCode: s.code, supplierName: s.name, customerKey: sessie.key,
        customerTier: sessie.tier, customerCodename: sessie.codename,
        serviceId: d.id, dienstNaam: d.name, intervalWeken: interval, tijd: body.tijd, start, actief: true, at: nu() };
      const p = plan(w, vind, agenda, r, start);
      if (p.error) return p;
      w.vakRitmes.unshift(r); // actieve herhalingen niet stil wegknippen
      return { status: 200, ok: true, ritme: pub(r), boeking: p.boeking };
    }, { vakRitmes: 'lijst' });
    if (uit.error) return uit;
    notifySupplier(uit.boeking.supplierCode, { icon: 'agenda', title: 'Vaste afspraak gestart',
      body: sessie.codename + ': ' + uit.ritme.dienst + ', elke ' + interval + ' weken om ' + body.tijd + '.' });
    sseToSupplier(uit.boeking.supplierCode, 'sync', { scope: 'orders' });
    return uit;
  }
  async function ritmeStop(wie, id, opties) {
    const uit = await boekingsWerk(opties, w => {
      const r = w.vakRitmes.find(x => x.id === String(id || '') && (wie.key ? x.customerKey === wie.key : x.supplierCode === wie.code));
      if (!r || !r.actief) return { status: 404, error: 'Deze vaste afspraak is niet gevonden of al gestopt.' };
      r.actief = false;
      return { ok: true, ritme: { ...r } };
    }, { vakRitmes: 'lijst' });
    if (uit.error) return uit;
    const r = uit.ritme;
    if (wie.code) {
      notify(r.customerKey, { icon: 'agenda', title: r.supplierName, body: 'Uw vaste afspraak "' + r.dienstNaam + '" is stopgezet.', scope: 'orders' });
      sseToCustomer(r.customerKey || r.customerTier, 'sync', { scope: 'orders' });
    } else {
      notifySupplier(r.supplierCode, { icon: 'agenda', title: 'Vaste afspraak gestopt', body: r.customerCodename + ' stopte "' + r.dienstNaam + '".' });
      sseToSupplier(r.supplierCode, 'sync', { scope: 'orders' });
    }
    return { status: 200, ok: true };
  }
  return { ritmeEigen: eigen, ritmeTick, ritmeStart, ritmeStop,
    ritmesVanLid: key => ({ status: 200, ritmes: lees().filter(r => r.customerKey === key && r.actief).slice(0, 15).map(pub) }),
    ritmesVanZaak: code => lees().filter(r => r.supplierCode === code && r.actief).slice(0, 25).map(pub) };
};
