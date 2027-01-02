/* Offline bonnen blijven bij de horeca-eigenaar. Eerst het HELE pakket keuren
   en op losse rekeningkopieën voorbereiden, dan pas de schrijfdoos openen.
   Een ontvangst bewaart de oorspronkelijke invoer en regelidentiteit, ook
   wanneer de rekening later verhuist, sluit of haar regels bij splitsing afgeeft. */
'use strict';

const WIJZEN = ['contant', 'pin', 'online', 'rekening', 'kamer', 'bon', 'tegoed', 'munt'];
const kaart = v => v && typeof v === 'object' && !Array.isArray(v);
const fout = (status, error) => ({ status, error });

module.exports = ({ horeca, schoon, btwVeld = () => ({}) }) => {
  const { nu, id, heleCenten, uitEuro, totaal, Hlees, Hopener, bonEenKeer } = horeca;

  function normaliseer(b) {
    if (!kaart(b) || typeof b.clientId !== 'string' || !b.clientId || schoon(b.clientId, 60) !== b.clientId) {
      return fout(400, 'Elke bon heeft een eigen clientId van maximaal 60 tekens nodig.');
    }
    const opgenomen = String(b.soort || 'verkocht') === 'opgenomen';
    const gekoppeld = Object.hasOwn(b, 'rekeningId');
    if (gekoppeld && (!opgenomen || typeof b.rekeningId !== 'string' || !b.rekeningId ||
        b.rekeningId.length > 80 || schoon(b.rekeningId, 80) !== b.rekeningId)) {
      return fout(400, 'Alleen een opgenomen ronde kan naar een expliciete rekening.');
    }
    if (!Array.isArray(b.regels) || !b.regels.length || b.regels.length > 60 || !b.regels.every(kaart)) {
      return fout(400, 'Elke bon bevat één tot zestig geldige regels.');
    }
    if (gekoppeld && heleCenten(b.fooiCenten)) return fout(400, 'Geef fooi op de rekening, niet via een offline ronde.');
    const inhoud = {
      rekeningId: gekoppeld ? b.rekeningId : null, soort: opgenomen ? 'opgenomen' : 'verkocht',
      kanaal: schoon(b.kanaal, 20) || (opgenomen ? 'tafel' : 'bar'), tafel: schoon(b.tafel, 30) || null,
      gasten: Math.max(1, Math.min(99, parseInt(b.gasten, 10) || 1)), at: schoon(b.at, 30) || null,
      fooiCenten: heleCenten(b.fooiCenten), betaald: !opgenomen && !!b.betaald,
      wijze: !opgenomen && b.betaald ? (WIJZEN.includes(String(b.wijze)) ? String(b.wijze) : 'contant') : null,
      regels: b.regels.map(x => ({
        naam: schoon(x.naam, 80) || 'Artikel', aantal: Math.max(1, Math.min(99, parseInt(x.aantal, 10) || 1)),
        centen: x.centen != null ? heleCenten(x.centen) : uitEuro(x.prijs),
        gang: opgenomen ? Math.max(0, Math.min(9, parseInt(x.gang, 10) || 0)) : 0,
        station: opgenomen ? (schoon(x.station, 30) || null) : null,
        notitie: opgenomen ? (schoon(x.notitie, 120) || null) : null,
        allergie: opgenomen ? (schoon(x.allergie, 120) || null) : null,
        stoel: opgenomen ? (schoon(x.stoel, 40) || null) : null
      }))
    };
    return { clientId: schoon(b.clientId, 60), inhoud, bewijs: JSON.stringify(inhoud) };
  }

  function bronKlopt(o, r, zaak) {
    const betalingen = Array.isArray(r.betalingen) ? r.betalingen : [];
    const gebonden = betalingen.filter(b => b?.bron?.soort === 'horeca-offline' && b.bron.id === o.clientId);
    // Oude ontvangsten niet achteraf van een nieuwe bron voorzien.
    if (!Object.hasOwn(o, 'bron') && !Object.hasOwn(o.antwoord, 'bron') && !gebonden.length) return true;
    const bron = o.bron;
    const gelijk = b => kaart(b) && b.soort === 'horeca-offline' && b.id === o.clientId &&
      b.zaak === zaak && b.rekeningId === r.id && b.betalingId === bron?.betalingId;
    if (!gelijk(bron) || !gelijk(o.antwoord.bron)) return false;
    let inhoud;
    try { inhoud = JSON.parse(o.inhoud); } catch (_) { return false; }
    if (!kaart(inhoud) || typeof inhoud.betaald !== 'boolean') return false;
    if (!inhoud.betaald) return bron.betalingId === null && !gebonden.length;
    const gevonden = betalingen.filter(b => b?.id === bron.betalingId), b = gevonden[0];
    // De oorspronkelijke betaling blijft staan na correctie of teruggave;
    // het actuele rekeningtotaal is geen bewijs voor deze oude ontvangst.
    return typeof bron.betalingId === 'string' && !!bron.betalingId && gevonden.length === 1 &&
      gebonden.length === 1 && gebonden[0] === b && gelijk(b.bron) && b.offline === true &&
      b.wijze === inhoud.wijze && b.centen === o.antwoord.centen;
  }

  function bereid(h, bonnen, wie, zaak) {
    if (!Array.isArray(bonnen) || !bonnen.length || bonnen.length > 200) {
      return fout(400, 'Een pakket bevat één tot tweehonderd bonnen.');
    }
    const ontvangen = new Map(), oud = new Map(), wijzigingen = new Map();
    for (const [sleutel, r] of Object.entries(h.rekeningen)) {
      if (!kaart(r) || r.id !== sleutel) return fout(409, 'Een opgeslagen rekening heeft geen geldige identiteit.');
      if (r.clientId) {
        if (oud.has(r.clientId)) return fout(409, 'Een historische clientId hoort bij meerdere rekeningen.');
        oud.set(r.clientId, r);
      }
      if (r.offlineOntvangsten !== undefined && !Array.isArray(r.offlineOntvangsten)) {
        return fout(409, 'De eerdere offline ontvangsten kunnen niet worden gecontroleerd.');
      }
      for (const o of r.offlineOntvangsten || []) {
        if (!kaart(o) || typeof o.clientId !== 'string' || typeof o.inhoud !== 'string' ||
            !kaart(o.antwoord) || o.antwoord.id !== r.id || o.antwoord.clientId !== o.clientId ||
            !Array.isArray(o.antwoord.regelIds) || ontvangen.has(o.clientId)) {
          return fout(409, 'Een eerdere offline ontvangst is onvolledig of dubbel.');
        }
        if (!bronKlopt(o, r, zaak)) return fout(409, 'De bron van een eerdere offline ontvangst klopt niet.');
        ontvangen.set(o.clientId, o);
      }
    }
    let nieuw = 0, dubbel = 0;
    const antwoorden = [];
    for (const bon of bonnen) {
      const b = normaliseer(bon);
      if (b.error) return b;
      const { clientId, inhoud: v, bewijs } = b;
      const eerder = ontvangen.get(clientId);
      if (eerder) {
        if (eerder.inhoud !== bewijs) return fout(409, 'Deze clientId hoort al bij een andere offline inhoud.');
        antwoorden.push({ ...eerder.antwoord, herhaald: true }); dubbel++; continue;
      }
      if (oud.has(clientId)) {
        if (v.rekeningId) return fout(409, 'Deze historische bon heeft geen inhoudsbewijs voor rekeningkoppeling.');
        // Oudere bonnen hebben alleen de sleutel. Geen inhoudsgelijkheid claimen
        // of bewijs reconstrueren uit regels die inmiddels bewerkt kunnen zijn.
        antwoorden.push({ id: oud.get(clientId).id, clientId, herhaald: true, inhoudBewezen: false });
        dubbel++; continue;
      }
      let r;
      if (v.rekeningId) {
        if (!Object.hasOwn(h.rekeningen, v.rekeningId)) return fout(404, 'Deze rekening kennen we niet in deze zaak.');
        r = wijzigingen.get(v.rekeningId)?.rek || h.rekeningen[v.rekeningId];
        if (r.status !== 'open') return fout(409, 'Deze rekening staat niet meer open.');
        if (r.zakelijk) return fout(409, 'Deze bestelling gaat op factuur naar een bedrijf.');
        if (!Array.isArray(r.regels) || !Array.isArray(r.betalingen) || !Array.isArray(r.kortingen)) {
          return fout(409, 'Deze rekening is onvolledig; controleer haar vóór synchronisatie.');
        }
        r = { ...r, regels: r.regels.slice(), offlineOntvangsten: (r.offlineOntvangsten || []).slice() };
      } else {
        let rekeningId;
        do { rekeningId = id(5); } while (Object.hasOwn(h.rekeningen, rekeningId) || wijzigingen.has(rekeningId));
        r = { id: rekeningId, clientId, kanaal: v.kanaal, tafel: v.tafel,
          naam: v.soort === 'opgenomen' ? 'Offline opgenomen' : 'Offline bon', gasten: v.gasten,
          status: 'open', regels: [], kortingen: [], betalingen: [], fooiCenten: v.fooiCenten,
          gastherhaling: require('./gastherhaling').nieuw(),
          offline: true, offlineSoort: v.soort, geopendAt: v.at || nu(), door: wie, offlineOntvangsten: [] };
      }
      const regelIds = new Set(r.regels.map(x => x.id)), toegevoegd = [];
      for (const x of v.regels) {
        let regelId;
        do { regelId = id(3); } while (regelIds.has(regelId));
        regelIds.add(regelId); toegevoegd.push(regelId);
        r.regels.push({ ...x, ...btwVeld(zaak, x.naam), id: regelId, lijstprijs: null, groep: null, gastNr: null,
          stand: v.soort === 'opgenomen' ? 'besteld' : 'uitgegeven', at: v.at || nu(), door: wie });
      }
      r.at = nu();
      const bron = { soort: 'horeca-offline', id: clientId, zaak, rekeningId: r.id, betalingId: v.betaald ? id(3) : null };
      if (v.betaald) {
        r.betalingen.push({ id: bron.betalingId, wijze: v.wijze, centen: totaal(r).teBetalen,
          at: r.geopendAt, door: wie, offline: true, bron: { ...bron } });
        r.status = 'betaald'; r.geslotenAt = r.geopendAt;
      }
      const antwoord = { id: r.id, clientId, centen: totaal(r).teBetalen, regelIds: toegevoegd, inhoudBewezen: true, bron: { ...bron } };
      const ontvangst = { clientId, inhoud: bewijs, ontvangenAt: r.at, antwoord, bron };
      r.offlineOntvangsten.push(ontvangst); ontvangen.set(clientId, ontvangst);
      wijzigingen.set(r.id, { was: Object.hasOwn(h.rekeningen, r.id) ? h.rekeningen[r.id] : null, rek: r });
      antwoorden.push(antwoord); nieuw++;
    }
    return { nieuw, dubbel, overgeslagen: 0, bonnen: antwoorden, wijzigingen };
  }

  function verwerk(zaak, bonnen, wie) {
    let h;
    try {
      if (typeof zaak !== 'string' || !zaak) throw new Error('zaak');
      h = Hlees(zaak, true);
    } catch (_) { return fout(409, 'De horecabron kan niet veilig worden gelezen; controleer de zaak.'); }
    const plan = bereid(h, bonnen, wie, zaak);
    if (plan.error) return plan;
    if (plan.nieuw) {
      const doos = Hopener(zaak)();
      bonEenKeer(zaak);
      for (const { was, rek } of plan.wijzigingen.values()) {
        if (was) {
          was.regels = rek.regels; was.offlineOntvangsten = rek.offlineOntvangsten; was.at = rek.at;
        } else doos.rekeningen[rek.id] = rek;
      }
    }
    const { wijzigingen, ...antwoord } = plan;
    return antwoord;
  }
  return { verwerk };
};
