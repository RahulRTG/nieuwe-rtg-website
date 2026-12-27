/* Luchthaven, deelbestand "vluchten": de vluchtleiding (het bord, nieuwe
   vluchten, gates en vertragingen, de statusketen met de harde grendels) en
   de passagiersketen (boeken op codenaam, inchecken met kofferlabels, mijn
   reizen). Krijgt de gedeelde ctx van ./index.js. */
const { isDag } = require('./order-regels');
const V = require('./verbinding');
const { vertrek } = require('./reisinfo');
module.exports = (ctx) => {
  const { save, nu, schoon, vandaag, L, seed, vluchten, vind, actief, keten, catVan,
    plekkenVoor, draaiTakenVoor, draaiRond, vipVan, vipRond, publiek, _vluchtMaak, visumtaakVan,
    boardingPass, GATES, BANEN, BANDEN, CATEGORIEEN } = ctx;
  /* De vlucht is al gewijzigd als het bericht aan reizigers niet lukt. Dan staat dat
     erbij (`gemeld`); een fout zou de leiding hetzelfde nog eens laten doen. */
  const meld = id => Promise.resolve().then(() => ctx.meldReizigers(id)).then(() => true, () => false);
  // de visumtaak-laag is optioneel en laat gebonden; zonder haar loopt alles door
  const visum = () => (visumtaakVan && visumtaakVan()) || null;

  /* ---------- vluchtleiding: het bord, gates en vertragingen ---------- */
  function vluchtMaak(actor, data) {
    data = data || {};
    if ([data.datum, data.tijd].some(x => x && typeof x !== 'string')) return { status: 400, error: 'Geef een dag en een tijd op.' };
    if (data.datum && (!isDag(data.datum) || data.datum < vandaag())) return { status: 400, error: 'Kies een dag vanaf vandaag.' };
    if (data.tijd && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(data.tijd))) return { status: 400, error: 'Geef een tijd op, bijvoorbeeld 14:30.' };
    const categorie = CATEGORIEEN[data.categorie] ? data.categorie : 'lijn';
    const plekken = plekkenVoor(categorie);
    if (data.gate && !plekken.includes(data.gate)) return { status: 400, error: 'Kies voor deze categorie een plek uit: ' + plekken.join(', ') + '.' };
    const gate = plekken.includes(data.gate) ? data.gate : plekken[0];
    const bezet = vluchten().some(v => actief(v) && v.gate === gate && v.datum === (data.datum || vandaag()) && v.tijd === data.tijd);
    if (bezet) return { status: 409, error: gate + ' is op dat moment al bezet.' };
    /* Een nummer staat een keer per dag. Aankomen en onder hetzelfde nummer weer
       vertrekken kan wel: dat is een tussenlanding. */
    const nummer = schoon(data.nummer, 8).toUpperCase(), soort = data.soort === 'aankomst' ? 'aankomst' : 'vertrek';
    if (nummer && vluchten().some(v => v.nummer === nummer && v.datum === (data.datum || vandaag()) && [soort, 'elders'].includes(v.soort) && v.status !== 'geannuleerd')) return { status: 409, error: nummer + ' staat die dag al in RTG.' };
    const v = _vluchtMaak(data);
    save();
    return { ok: true, vlucht: publiek(v) };
  }
  async function vluchtStatus(actor, vid, status) {
    const v = vind(vid);
    if (!v) return { status: 404, error: 'Vlucht niet gevonden.' };
    if (status === 'geannuleerd') {
      const uit = await boardingPass.annuleerVlucht({ vluchtId: v.id, actor });
      if (uit.error) return uit;
      // De credential en de vlucht sluiten in één commit; agenda-opruiming
      // volgt pas daarna en gebruikt uitsluitend het openbare boekings-id.
      const vt = visum();
      if (vt) for (const b of uit.refs) try { await vt.bijAnnulering(b.key, b.id); } catch (e) { /* de vlucht gaat niet door; dat bericht gaat voor */ }
      return { ok: true, gemeld: await meld(v.id), vlucht: publiek(vind(v.id)) };
    }
    if (v.soort === 'elders') return { status: 409, error: 'Deze reis loopt niet over ons bord. Hier kan alleen annuleren of een vertraging.' };
    const k = keten(v);
    if (!k.includes(status)) return { status: 400, error: 'Onbekende status voor deze vlucht (' + k.join(' -> ') + ').' };
    const van = k.indexOf(v.status), naar = k.indexOf(status);
    if (v.status === 'geannuleerd') return { status: 409, error: 'Een geannuleerde vlucht komt niet terug op het bord.' };
    if (naar <= van) return { status: 409, error: 'De keten draait niet achteruit (' + k.join(' -> ') + ').' };
    if (naar > van + 1) return { status: 409, error: 'Stap voor stap: na ' + v.status + ' komt ' + k[van + 1] + '.' };
    // de operationele grendels
    if (status === 'boarding' && !draaiRond(v)) return { status: 409, error: 'Een kist boardt pas als de draai rond is; er staan nog platformtaken open.' };
    const vip = vipVan(v);
    if (status === 'boarding' && vip && !vipRond(vip)) return { status: 409, error: 'De Koninklijke Vleugel is nog niet gereed; eerst het vip-protocol afronden.' };
    if (status === 'vertrokken' && !v.klaring) return { status: 409, error: 'Zonder klaring van de toren vertrekt er niets.' };
    if (status === 'geland') { v.band = BANDEN[(vluchten().filter(x => x.band).length) % BANDEN.length]; }
    if (status === 'bagage-op-band') {
      for (const kf of L().koffers) if (kf.vluchtId === v.id && kf.status === 'geladen') { kf.status = 'op-band'; kf.band = v.band; }
    }
    v.status = status;
    save();
    return { ok: true, vlucht: publiek(v) };
  }
  /* In een transactie, net als annuleren. Het bericht erna leest de orders in een eigen
     transactie, en op PostgreSQL gaat een gewone wijziging uit hetzelfde verzoek dan verloren. */
  async function vluchtVertraag(actor, vid, minuten, reden) {
    const m = Math.round(Number(minuten) || 0);
    const uit = await boardingPass.metLuchthaven(l => {
      const v = boardingPass.toegang.vindVlucht(l, vid);
      if (!v) return { status: 404, error: 'Vlucht niet gevonden.' };
      if (!actief(v)) return { status: 409, error: 'Deze vlucht is al ' + v.status + '.' };
      /* Een aankomst die al vliegt landt later of eerder, maar vertrekt niet opnieuw. Van
         een aansluiting elders weten we dat niet: die kan nog aan de gate staan. */
      const was = v.vertraging || { minuten: 0 }, vliegt = v.soort === 'aankomst' && V.weg(V.stuk(v));
      /* Te veel doorgegeven, of ingelopen: met een min ervoor gaat er weer af. */
      if (Math.abs(m) < 5 || Math.abs(m) > 720 || was.minuten + m < 0) return { status: 400, error: 'Een vertraging is 5 tot 720 minuten. Eraf halen kan met een min ervoor, tot de geplande tijd.' };
      const minutenNu = was.minuten + m, lucht = vliegt ? (was.lucht || 0) + m : 0;
      v.vertraging = { gepland: was.gepland || vertrek(v).gepland, minuten: minutenNu, lucht, reden: schoon(reden, 120) || 'operationele redenen', door: actor || 'vluchtleiding', at: nu() };
      v.tijd = vertrek(v).nu;   // het echte moment, ook in de nacht dat de klok verspringt
      if (!minutenNu && !lucht) v.vertraging = null;
      return { ok: true, id: v.id };
    });
    return uit.error ? uit : { ok: true, gemeld: await meld(uit.id), vlucht: publiek(vind(uit.id)) };
  }
  function vluchtGate(actor, vid, gate) {
    const v = vind(vid);
    if (!v) return { status: 404, error: 'Vlucht niet gevonden.' };
    if (v.soort === 'elders') return { status: 409, error: 'Deze reis loopt niet over ons bord en heeft hier geen gate.' };
    if (!GATES.includes(gate)) return { status: 400, error: 'Kies een bestaande gate (' + GATES.join(', ') + ').' };
    const bezet = vluchten().some(x => x.id !== v.id && actief(x) && x.gate === gate && x.datum === v.datum);
    if (bezet) return { status: 409, error: 'Gate ' + gate + ' is die dag al bezet.' };
    v.gate = gate; save();
    return { ok: true, vlucht: publiek(v) };
  }
  /* Tachtig vluchten per keer; staan er meer, dan zegt `meer` hoeveel, en met
     `vanaf` (een dag) begint het bord later. */
  function bord(filter) {
    filter = filter || {};
    const dag = boardingPass.toegang.reisdag, vanaf = isDag(filter.vanaf) && filter.vanaf > vandaag() ? filter.vanaf : vandaag();
    let lijst = vluchten().filter(v => dag(v) >= vanaf && v.soort !== 'elders');
    if (filter.soort === 'vertrek' || filter.soort === 'aankomst') lijst = lijst.filter(v => v.soort === filter.soort);
    lijst = lijst.slice().sort((a, b) => (dag(a) + a.tijd).localeCompare(dag(b) + b.tijd));
    return { ok: true, gates: GATES, banen: BANEN, vluchten: lijst.slice(0, 80).map(publiek), meer: Math.max(0, lijst.length - 80),
      security: L().security.map(f => ({ id: f.id, naam: f.naam, open: f.open, wachtMinuten: f.wachtMinuten })) };
  }

  /* ---------- de passagiersketen: boeken, inchecken, boarding pass ---------- */
  async function boek(sess, codenaam, vid, data) {
    const uit = await boardingPass.boek({ key: sess.key,
      codenaam: schoon(codenaam, 60) || 'Reiziger', vluchtId: vid });
    if (uit.error) return uit;
    const v = vind(uit.vluchtId);
    // vraagt de bestemming vooraf een visum of reistoestemming, dan staat de
    // taak nu in de persoonlijke agenda (kern/visumtaak.js)
    const vt = visum();
    const taak = vt ? (await vt.bijBoeking(sess.key, { ref: uit.boekingId, bestemming: v.bestemming, vertrek: v.datum })).taak : null;
    return { ok: true, boeking: { id: uit.boekingId, vlucht: publiek(v), status: uit.statusBoeking }, visumtaak: taak };
  }
  const incheck = (sess, boekingId, data) => boardingPass.incheck({
    key: sess.key, boekingId, koffers: data && data.koffers
  });
  const passRoteer = (sess, boekingId, verwachteRotatie) => boardingPass.roteer({
    key: sess.key, boekingId, verwachteRotatie
  });
  const passIntrek = (sess, boekingId, verwachteRotatie) => boardingPass.intrekken({
    key: sess.key, boekingId, verwachteRotatie
  });
  function vulMijn(d, key) {
    d.charters = ctx.mijnCharters(key);
    for (const b of d.boekingen) {
      b.vlucht = publiek(vind(b.vluchtId));
      delete b.vluchtId;
    }
    return d;
  }
  function mijn(key) {
    seed();
    return vulMijn(boardingPass.mijn(key), key);
  }
  const mijnVeilig = async key => vulMijn(await boardingPass.mijnVeilig(key), key);

  return { vluchtMaak, vluchtStatus, vluchtVertraag, vluchtGate, bord, boek,
    incheck, passRoteer, passIntrek, mijn, mijnVeilig };
};
