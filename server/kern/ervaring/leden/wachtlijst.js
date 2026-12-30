/* Leden-deel "wachtlijst" (kern/ervaring/leden): op de lijst bij een vol event of
   tijdslot, en het bericht zodra er een plek vrijkomt.

   AFGESPLITST VAN ./annuleren.js OP 13 SEPTEMBER 2026, en niet omdat het mooier
   staat: dat bestand kwam op 10237 van de 10240 toegestane bytes (keuringsregel
   13) en had daarmee drie bytes speling -- elke volgende regel, ook een regel
   commentaar, had de keuring laten zakken.

   De naad stond al in de kop van dat bestand beschreven: het waren twee dingen
   die alleen samen stonden omdat een geannuleerde plek de eerste op de wachtlijst
   bericht. Die band blijft: ./annuleren.js roept meldWachtlijst() aan en krijgt
   hem hier vandaan. Er is dus GEEN gedrag veranderd -- de functies staan er
   verbatim, alleen in een eigen fabriek. */
const { WEG } = require('../../../lib/heelnaam');
const doorgang = require('../../vergeten/doorgang');
module.exports = (ctx) => {
  /* Elke naam die dit bestand werkelijk gebruikt, en niet een naam meer. De
     eerste versie van de afsplitsing miste er vier (notifySupplier,
     sseToSupplier, sseToCustomer, ticketsVoorSlot) -- die zouden pas bij een
     echte annulering met een wachtlijst zijn opgevallen, als een ReferenceError
     midden in een geldpad. */
  const { db, save, findSupplier, notify, notifySupplier, sseToSupplier,
    sseToCustomer, ticketsVoorSlot, id, nu, wachtlijstOpslag } = ctx;

  /* ---- 8. wachtlijst ----
     Bij een vol event of tijdslot. Komt er een plek vrij (annulering), dan
     hoort de eerste op de lijst het meteen. */
  function zetOpWachtlijst(sess, codename, body) {
    const s = findSupplier(body.supplierCode);
    if (!s) return { status: 404, error: 'Partner niet gevonden.' };
    let doel = null, omschrijving = null;
    if (body.eventId != null) {
      const e = (s.events || []).find(x => x.id === body.eventId && x.published);
      if (!e) return { status: 404, error: 'Event niet gevonden.' };
      const bezet = (e.guests || []).reduce((n, g) => n + g.qty, 0);
      if (bezet < e.capacity) return { status: 409, error: 'Er is nog plek: meld u gewoon aan.' };
      doel = 'event:' + s.code + ':' + e.id;
      omschrijving = e.name + ' bij ' + s.name + ' (' + e.date + ')';
    } else if (body.activiteitId != null) {
      const act = (s.activiteiten || []).find(a => a.id === body.activiteitId);
      const datum = String(body.datum || ''), tijd = String(body.tijd || '');
      if (!act || !/^\d{4}-\d{2}-\d{2}$/.test(datum) || !(act.tijden || []).includes(tijd)) return { status: 404, error: 'Tijdslot niet gevonden.' };
      const bezet = ticketsVoorSlot(s.code, act.id, datum, tijd).reduce((n, t) => n + (t.personen || 1), 0);
      if (bezet < act.capaciteit) return { status: 409, error: 'Er is nog plek in dit tijdslot: boek gewoon een ticket.' };
      doel = 'slot:' + s.code + ':' + act.id + ':' + datum + ':' + tijd;
      omschrijving = act.name + ' bij ' + s.name + ' (' + datum + ' ' + tijd + ')';
    } else return { status: 400, error: 'Geef een event of tijdslot op.' };
    const lijst = wachtlijstOpslag.lees();
    if (lijst.some(w => w.doel === doel && w.key === sess.key)) return { status: 409, error: 'U staat al op deze wachtlijst.' };
    lijst.push({ id: id(), doel, supplierCode: s.code, omschrijving, key: sess.key, codename, at: nu() });
    wachtlijstOpslag.vervang(lijst.slice(-20000));
    save();
    const positie = lijst.filter(w => w.doel === doel).length;
    return { ok: true, positie, omschrijving };
  }
  function mijnWachtlijst(key) {
    const lijst = wachtlijstOpslag.lees();
    return lijst.filter(w => w.key === key)
      .map(w => ({ id: w.id, omschrijving: w.omschrijving, at: w.at, positie: lijst.filter(x => x.doel === w.doel && x.at <= w.at).length }));
  }
  // een plek is vrijgekomen: de eerste op de lijst krijgt bericht en valt eraf
  function meldWachtlijst(doel) {
    const lijst = wachtlijstOpslag.lees();
    const i = lijst.findIndex(w => w && w.doel === doel);
    if (i < 0) return null;
    const [w] = lijst.splice(i, 1);
    save();
    notify(w.key, { icon: 'ster', title: 'Er is een plek vrij!', body: 'Er kwam een plek vrij voor ' + w.omschrijving + '. Wees er snel bij: de plek is niet gereserveerd.', scope: 'wachtlijst' });
    sseToCustomer(w.key, 'sync', { scope: 'wachtlijst' });
    return w;
  }
  // het slot of event gaat niet door: iedereen die wachtte hoort het en valt eraf
  function wachtlijstVervalt(doel) {
    const lijst = wachtlijstOpslag.kijk(), weg = lijst.filter(w => w && w.doel === doel);
    if (!weg.length) return { ok: true, aantal: 0 };
    wachtlijstOpslag.vervang(lijst.filter(w => !weg.includes(w)));
    save();
    for (const w of weg) {
      notify(w.key, { icon: 'ster', title: 'Dit gaat niet door', body: w.omschrijving + ' is geannuleerd. U staat niet meer op de wachtlijst.', scope: 'wachtlijst' });
      sseToCustomer(w.key, 'sync', { scope: 'wachtlijst' });
    }
    return { ok: true, aantal: weg.length };
  }
  // aanmelding voor een event intrekken (maakt de plek vrij voor de wachtlijst)
  function rsvpAnnuleer(key, supplierCode, eventId) {
    const s = findSupplier(supplierCode);
    const e = s && (s.events || []).find(x => x.id === eventId);
    if (!e) return { status: 404, error: 'Event niet gevonden.' };
    const i = (e.guests || []).findIndex(g => g.key === key);
    if (i < 0) return { status: 404, error: 'U staat niet op deze gastenlijst.' };
    const [g] = e.guests.splice(i, 1);
    save();
    notifySupplier(s.code, { icon: 'ticket', title: 'Afmelding voor ' + e.name, body: g.codename + ', ' + g.qty + ' pers.' });
    sseToSupplier(s.code, 'sync', { scope: 'events' });
    meldWachtlijst('event:' + s.code + ':' + e.id);
    return { ok: true };
  }

  /* VERGETEN (AVG art. 17). Dit lid gaat van elke wachtlijst af, ook die voor een tijdslot of
     een drop. Van de gastenlijst van een avond die nog komt ook, en die plek komt vrij zoals
     bij een gewone afmelding: de eerste wachtende krijgt hetzelfde bericht en meldt zich zelf
     aan. De zaak krijgt er geen melding van, want die noemt een afmelder bij zijn codenaam. Is
     de avond geweest, of is hij al binnen, dan blijft zijn regel staan zonder de persoon,
     zodat het aantal gasten klopt. */
  function uitjesVergeet(key, codenaam) {
    const van = (x) => !!x && (x.key ? !!key && x.key === key : !!codenaam && x.codename === codenaam);
    const lijst = wachtlijstOpslag.kijk(), rest = lijst.filter((w) => !van(w)), uit = { wachtlijst: lijst.length - rest.length, avonden: 0 };
    if (uit.wachtlijst) wachtlijstOpslag.vervang(rest);
    for (const s of (doorgang(db)('suppliers') || []).filter(Boolean)) for (const e of (s.events || []).filter(Boolean)) {
      const zijn = (e.guests || []).filter(van), vrij = zijn.filter((g) => !g.checkedIn && String(e.date) >= nu().slice(0, 10));
      uit.avonden += zijn.length;
      for (const g of zijn) if (!vrij.includes(g)) Object.assign(g, { key: null, codename: WEG });
      if (!vrij.length) continue;
      e.guests = e.guests.filter((g) => !vrij.includes(g));
      sseToSupplier(s.code, 'sync', { scope: 'events' });
      const doel = 'event:' + s.code + ':' + e.id;
      if (rest.some((w) => w && w.doel === doel)) meldWachtlijst(doel);
    }
    return uit;
  }

  return { zetOpWachtlijst, mijnWachtlijst, meldWachtlijst, wachtlijstVervalt, rsvpAnnuleer, uitjesVergeet };
};
