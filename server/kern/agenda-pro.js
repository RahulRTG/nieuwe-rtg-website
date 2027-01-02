/* De pro-laag van de agenda: wat van een lijstje een echte kalender maakt.

   - BEREIK: een datumvenster met HERHALINGEN uitgerold (dag/week/maand/
     jaar, tot een einddatum). Een maandpunt op de 31e klemt in een korte
     maand op de laatste dag -- klemmen, niet overslaan.
   - UITNODIGEN op codenaam: de genodigde krijgt een gekoppelde kopie in
     de eigen agenda en zegt ja of nee; de organisator ziet de stand per
     deelnemer. Echte namen komen hier nergens voor.
   - HERINNERINGEN: een veegtimer die een seintje stuurt (SSE) zoveel
     minuten voor aanvang. De timer is unref'd: hij houdt geen test wakker.
   - ICS-export met RRULE. Tijden zijn bewust lokaal, zonder tijdzone:
     wat u intypt is wat er staat.
   - ECOSYSTEEM: boekingen uit RTG zelf als alleen-lezen laag met label.
   - GEDEELD: de gezinsagenda (gezin:<code>) zet wie/door (profiel-ids).

   De basislaag (lijst, toevoegen, AI-invoer) staat in kern/agenda.js;
   deze laag wordt er in server.js overheen gelegd. */

const HERHAAL = ['geen', 'dag', 'week', 'maand', 'jaar'];

/* ---- herhalingen uitrollen ----
   De n-de keer wordt ALTIJD vanaf de basisdatum gerekend, nooit vanaf de
   vorige keer: een maandafspraak op de 31e klemt in september op de 30e,
   maar hoort in oktober gewoon weer op de 31e te staan. Wie doorstapt
   vanaf de geklemde datum blijft voorgoed op de 30e hangen. Deze regel is
   van het hele huis (ook de RTF-gezinsagenda), daarom staat hij hier los
   en wordt hij mee geexporteerd. */
function keerN(basis, soort, n) {
  const [j, m, dg] = basis.split('-').map(Number);
  if (soort === 'dag' || soort === 'week') {
    return new Date(Date.UTC(j, m - 1, dg + n * (soort === 'dag' ? 1 : 7))).toISOString().slice(0, 10);
  }
  const nm = soort === 'maand' ? m - 1 + n : m - 1, nj = soort === 'maand' ? j : j + n;
  const laatste = new Date(Date.UTC(nj, nm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(nj, nm, Math.min(dg, laatste))).toISOString().slice(0, 10);
}

function maakAgendaPro({ db, save, bijeen, inBundel, crypto, schoon, keyVanCodenaam, codenaamVan, sseToCustomer, notify, boekingenVanKlant, reserveringenVanKlant, opslagKlaar }) {
  const vastleggen = require('../lib/duurzaam')({ bijeen, save: save.bind(null, ['agendas']), inBundel, bron: 'agenda-pro' });
  const meldAgenda = require('./agenda-melding')({ notify, sseToCustomer });
  const nu = () => new Date().toISOString();
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const { agendaWortel: store, agendaItems, agendaLees } = require('./agenda-opslag')({ db });
  const ruw = k => agendaItems(k);
  const lidVan = ownerKey => String(ownerKey).startsWith('lid:') ? ownerKey.slice(4) : null;
  const naam = ownerKey => { const k = lidVan(ownerKey); return k ? (codenaamVan(k) || 'een lid') : 'de zaak'; };
  /* Wie de ander blokkeert, hoort niets meer van hem, ook niet via een afspraak (./sociaal/blokkade.js).
     De blokkade verklapt zichzelf niet: uitnodigen geeft hetzelfde antwoord als een onbekende naam. */
  const blokkade = require('./sociaal/blokkade')({ db });
  const geblokkeerd = (a, b) => blokkade.tussen(lidVan(a), lidVan(b));
  const isDatum = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  const isTijd = t => /^\d{2}:\d{2}$/.test(String(t || ''));

  function publiek(i) {
    return { id: i.id, revisie: i.revisie || 0, titel: i.titel, tijd: i.tijd || null, eind: i.eind || null, plek: i.plek || null,
      notitie: i.notitie || null, gedaan: !!i.gedaan, herhaal: i.herhaal || 'geen', herhaalTot: i.herhaalTot || null,
      herinner: i.herinner == null ? null : i.herinner,
      wie: i.wie || null, door: i.door || null, basis: i.datum,
      van: i.vanKey ? naam(i.vanKey) : null, status: i.status || null,
      deelnemers: (i.deelnemers || []).map(d => ({ codenaam: naam(d.key), status: d.status })) };
  }

  function bereik(ownerKey, van, tot) {
    if (!isDatum(van) || !isDatum(tot) || tot < van) return { error: 'Kies een geldig datumvenster.' };
    const uit = [];
    for (const i of agendaLees(ownerKey)) {
      const basis = publiek(i);
      if (!i.herhaal || i.herhaal === 'geen') {
        if (i.datum >= van && i.datum <= tot) uit.push({ ...basis, datum: i.datum });
        continue;
      }
      const stop = i.herhaalTot && i.herhaalTot < tot ? i.herhaalTot : tot;
      for (let n = 0; n < 500; n++) {
        const d = keerN(i.datum, i.herhaal, n);
        if (d > stop) break;
        if (d >= van) uit.push({ ...basis, datum: d });
      }
    }
    uit.sort((a, b) => a.datum.localeCompare(b.datum) || String(a.tijd || '').localeCompare(String(b.tijd || '')));
    return { items: uit };
  }

  const bewaarAfspraak = require('./agenda-bewaren')({ vastleggen, ruw, crypto, nu, scho,
    isDatum, isTijd, HERHAAL, lidVan, sseToCustomer, notify, geblokkeerd });

  /* ---- uitnodigen op codenaam; ja of nee zeggen ---- */
  async function nodigUit(ownerKey, id, codenaam) {
    const i = ruw(ownerKey).find(x => x.id === id);
    if (!i) return { error: 'Afspraak niet gevonden.' };
    if (i.vanKey) return { error: 'Alleen de organisator nodigt uit.' };
    let doel = null;
    try { const t = keyVanCodenaam ? await keyVanCodenaam(scho(codenaam, 60)) : null; doel = t && t.key; } catch (e) {}
    const doelOwner = 'lid:' + doel;
    if (!doel || geblokkeerd(ownerKey, doelOwner)) return { error: 'Geen lid gevonden met die codenaam.' };
    if (doelOwner === ownerKey) return { error: 'Uzelf uitnodigen hoeft niet.' };
    i.deelnemers = i.deelnemers || [];
    if (i.deelnemers.length >= 50) return { error: 'Boven de vijftig deelnemers is het geen afspraak meer maar een zaal.' };
    if (i.deelnemers.some(d => d.key === doelOwner)) return { error: 'Al uitgenodigd.' };
    i.deelnemers.push({ key: doelOwner, status: 'uitgenodigd' });
    ruw(doelOwner).push({ id: 'ag' + crypto.randomBytes(4).toString('hex'), titel: i.titel, datum: i.datum,
      tijd: i.tijd || null, eind: i.eind || null, plek: i.plek || null, notitie: i.notitie || null,
      herhaal: i.herhaal || 'geen', herhaalTot: i.herhaalTot || null, herinner: null, gedaan: false,
      vanKey: ownerKey, bronId: i.id, status: 'uitgenodigd', at: nu() });
    const mis = await vastleggen();   // legt het bovenstaande duurzaam vast
    if (mis) return mis;
    await meldAgenda([[doel, { kind: 'uitnodiging', titel: i.titel, datum: i.datum, tijd: i.tijd, van: naam(ownerKey) }]]);
    return { ok: true, deelnemers: publiek(i).deelnemers };
  }
  async function antwoordUitnodiging(ownerKey, id, ja) {
    const k = ruw(ownerKey).find(x => x.id === id && x.vanKey);
    if (!k) return { error: 'Uitnodiging niet gevonden.' };
    if (k.status === (ja ? 'ja' : 'nee')) return { ok: true, status: k.status };
    k.status = ja ? 'ja' : 'nee';
    const bron = ruw(k.vanKey).find(x => x.id === k.bronId);
    if (bron) { const d = (bron.deelnemers || []).find(x => x.key === ownerKey); if (d) d.status = k.status; }
    const mis = await vastleggen();   // legt het bovenstaande duurzaam vast
    if (mis) return mis;
    const lk = lidVan(k.vanKey);
    if (lk && !geblokkeerd(ownerKey, k.vanKey)) await meldAgenda([[lk, { kind: 'antwoord', titel: k.titel, datum: k.datum, tijd: k.tijd, codenaam: naam(ownerKey), ja: !!ja }]]);
    return { ok: true, status: k.status };
  }

  /* ---- verwijderen, met de kopieën mee (vervangt de basislaag) ---- */
  async function verwijder(ownerKey, itemId) {
    const s = store();
    const i = ruw(ownerKey).find(x => x.id === itemId), seintjes = [];
    if (i && !i.vanKey && (i.deelnemers || []).length) {
      for (const d of i.deelnemers) {
        const had = ruw(d.key).some(x => x.bronId === i.id && x.vanKey === ownerKey);
        s[d.key] = ruw(d.key).filter(x => !(x.bronId === i.id && x.vanKey === ownerKey));
        const lk = lidVan(d.key);
        if (lk && had && !geblokkeerd(ownerKey, d.key)) seintjes.push([lk, { kind: 'vervallen', titel: i.titel, datum: i.datum, tijd: i.tijd }]);
      }
    }
    if (i && i.vanKey) {
      // een genodigde die weggooit zegt daarmee nee; de organisator ziet dat
      const bron = ruw(i.vanKey).find(x => x.id === i.bronId);
      if (bron) { const d = (bron.deelnemers || []).find(x => x.key === ownerKey); if (d && d.status !== 'nee') { d.status = 'nee'; const lk = lidVan(i.vanKey); if (lk && !geblokkeerd(ownerKey, i.vanKey)) seintjes.push([lk, { kind: 'antwoord', titel: i.titel, datum: i.datum, tijd: i.tijd, codenaam: naam(ownerKey), ja: false }]); } }
    }
    s[ownerKey] = ruw(ownerKey).filter(x => x.id !== itemId);
    const mis = await vastleggen();   // legt het bovenstaande duurzaam vast
    if (mis) return mis;
    await meldAgenda(seintjes);
    return { ok: true };
  }

  const helpers = { keerN, publiek, ruw, naam, lidVan, isDatum, scho, sseToCustomer, save, boekingenVanKlant, reserveringenVanKlant, opslagKlaar };
  const { ics, ecosysteem, startHerinneringen } = require('./agenda-ics')({ db, store }, helpers);
  startHerinneringen();

  return { bereik, wijzigGedeeld: bewaarAfspraak.gedeeld, bewaarAfspraak, nodigUit, antwoordUitnodiging, verwijder, ecosysteem, ics };
}

module.exports = { maakAgendaPro, keerN, HERHAAL };
