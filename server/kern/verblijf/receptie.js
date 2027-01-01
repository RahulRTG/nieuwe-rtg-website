/* Verblijf (deelmodule): de receptiekant: het hotel beslist over een
   aanvraag, check-in en check-out (met keyless deur voor de gast),
   no-show, de kamerkalender en het receptiebord. Krijgt de gedeelde
   context een keer bij het opstarten vanuit kern/verblijf.js. */
const { bonErbij } = require('../kassa/bonlade');
module.exports = (ctx) => {
  const { db, save, crypto, schoon, findSupplier, notify, notifySupplier, sseToSupplier, sseToCustomer,
    id, nu, vandaag, isDatum, lijst, nachtenTussen, ACTIEF, overlapt } = ctx;

  /* WAT HET HUIS VAN EEN VERBLIJF ZIET: op het bord, en als antwoord op elke
     handeling hieronder. Een witte lijst, want op een vervangende aanvraag bewaart
     RTG ook het maximum van de gast, wie er al nee zei en welke boeking hij
     vervangt (./vervang.js), en op elk verblijf de sleutel van het lid. De tafels
     hebben hun lijst in ../reservering/zaakbeeld.js. */
  /* De kassabonnen van het huis: wat er op een kamer open staat, en een bon erbij. */
  const kamerlade = ctx.kamerlade = {
    open: (code, kamer) => ((db.data.posSales || {})[code] || []).filter(s2 => s2.method === 'kamer' && !s2.settled && s2.room === kamer),
    erbij: (code, bon) => { db.data.posSales[code] = bonErbij(db.data.posSales[code], bon); }
  };
  const openVan = (code, kamer) => {
    const open = kamerlade.open(code, kamer);
    return open.length ? Math.round(open.reduce((n, s2) => n + (s2.total || 0), 0) * 100) / 100 : 0;
  };
  const kaal = v => ({ id: v.id, bron: 'aanbod:' + v.supplierCode, ref: v.ref, codenaam: v.codenaam, roomName: v.roomName, aankomst: v.aankomst, vertrek: v.vertrek, nachten: v.nachten, personen: v.personen, totaal: v.totaal, notitie: v.notitie, status: v.status, openLast: openVan(v.supplierCode, v.roomName), zorg: v.zorg || null, deurId: v.deurId || null, zakelijk: ctx.zakelijk.voorHuis(v) });

  function beslis(supplier, vid, actie) {
    const v = lijst().find(x => x.id === vid && x.supplierCode === supplier.code);
    if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
    if (v.status !== 'aangevraagd') return { status: 409, error: 'Dit verblijf is al ' + v.status + '.' };
    if (actie === 'bevestig') {
      /* Slaapt de gast al in de kamer waar deze voor in de plaats zou komen, dan had
         hij met een ja twee kamers en twee rekeningen. */
      const oud = v.vervangt && lijst().find(x => x.id === v.vervangt);
      if (oud && oud.status === 'ingecheckt') return { status: 409, error: 'Deze gast is al ingecheckt in ' + oud.roomName + ' (' + oud.supplierName + '). Wijs deze aanvraag af.' };
      const bezet = overlapt(supplier.code, v.roomId, v.aankomst, v.vertrek, v.vervangt || v.id);
      if (bezet) return { status: 409, error: v.roomName + ' is inmiddels bezet in die periode.' };
      v.status = 'bevestigd'; ctx.houdKamer(v);
    } else v.status = 'geweigerd';
    save();
    if (v.status === 'geweigerd') ctx.zakelijk.gestopt(v, 'verkoper');
    const tekst = v.status === 'bevestigd'
      ? 'Uw verblijf bij ' + supplier.name + ' is bevestigd: ' + v.roomName + ', ' + v.aankomst + ' tot ' + v.vertrek + '.'
      : supplier.name + ' kan uw verblijf van ' + v.aankomst + ' helaas niet plaatsen.';
    notify(v.customerKey, { icon: 'hotel', title: supplier.name, body: tekst, scope: 'orders' });
    ctx.naBesluit(v);
    sseToCustomer(v.customerKey, 'sync', { scope: 'verblijf' });
    sseToSupplier(supplier.code, 'sync', { scope: 'receptie' });
    return { ok: true, verblijf: kaal(v) };
  }

  function checkIn(supplier, vid, actorName) {
    const v = lijst().find(x => x.id === vid && x.supplierCode === supplier.code);
    if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
    if (v.status !== 'bevestigd') return { status: 409, error: 'Alleen een bevestigd verblijf kan inchecken (dit is ' + v.status + ').' };
    v.status = 'ingecheckt';
    v.ingechecktAt = nu();
    const rm = (supplier.rooms || []).find(r => r.id === v.roomId);
    if (rm) rm.hk = { status: 'bezet', by: actorName || 'Receptie', at: nu() };
    // keyless: hoort er een slimme deur bij deze kamer, dan is de app de sleutel
    const deur = (supplier.doors || []).find(d => v.roomName.toLowerCase().includes(d.name.toLowerCase()));
    if (deur) v.deurId = deur.id;
    ctx.naIncheck(v);
    ctx.zakelijk.logies(v, actorName); // als kamerlast, of (zakelijk) straks op de factuur
    save();
    notify(v.customerKey, { icon: 'sleutel', title: supplier.name, body: 'Welkom. Uw kamer is ' + v.roomName + (v.deurId ? '; uw telefoon is de sleutel' : '') + '. ' + (v.zakelijk ? 'De logies gaan naar ' + v.zakelijk.orgNaam + '; wat u verder op de kamer bestelt, betaalt u zelf.' : 'Alles wat u bestelt kan op de kamer.'), scope: 'orders' });
    sseToCustomer(v.customerKey, 'sync', { scope: 'verblijf' });
    sseToSupplier(supplier.code, 'sync', { scope: 'receptie' });
    return { ok: true, verblijf: kaal(v) };
  }

  const zonderKassa = require('./zonderkassa')({ crypto, nu, kamerlade });

  function checkOut(supplier, vid, balie) {
    const v = lijst().find(x => x.id === vid && x.supplierCode === supplier.code);
    if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
    if (v.status !== 'ingecheckt') return { status: 409, error: 'Deze gast is niet ingecheckt (' + v.status + ').' };
    // de rekening eerst: open kamerlasten horen bij de kassa-check-out
    const open = kamerlade.open(supplier.code, v.roomName);
    const zelf = open.length ? zonderKassa(supplier, v, open, balie) : null;
    if (zelf && zelf.error) return zelf;
    if (open.length && !zelf) {
      const totaal = Math.round(open.reduce((n, s2) => n + (s2.total || 0), 0) * 100) / 100;
      return { status: 409, error: 'Er staat nog ' + totaal.toFixed(2) + ' euro open op ' + v.roomName + '; reken de kamer eerst af op de kassa.', openLast: totaal };
    }
    v.status = 'uitgecheckt';
    v.uitgechecktAt = nu();
    const rm = (supplier.rooms || []).find(r => r.id === v.roomId);
    if (rm) rm.hk = { status: 'vuil', by: 'Systeem (check-out)', at: nu() };
    save();
    notify(v.customerKey, { icon: 'hotel', title: supplier.name, body: 'Tot ziens; uw check-out is rond. Graag tot een volgende keer.', scope: 'orders' });
    sseToCustomer(v.customerKey, 'sync', { scope: 'verblijf' });
    sseToSupplier(supplier.code, 'sync', { scope: 'receptie' });
    return { ok: true, verblijf: kaal(v) };
  }

  function noShow(supplier, vid) {
    const v = lijst().find(x => x.id === vid && x.supplierCode === supplier.code);
    if (!v) return { status: 404, error: 'Verblijf niet gevonden.' };
    if (v.status !== 'bevestigd') return { status: 409, error: 'Alleen een bevestigd verblijf kan een no-show zijn.' };
    if (v.aankomst > vandaag(supplier)) return { status: 409, error: 'De aankomstdag is nog niet geweest.' };
    v.status = 'no-show';
    save();
    sseToSupplier(supplier.code, 'sync', { scope: 'receptie' });
    return { ok: true, verblijf: kaal(v) };
  }

  /* De digitale sleutel: een ingecheckte gast opent met de app zijn eigen
     kamerdeur, of de entree (de eerste deur van het huis). De route eromheen
     bewaakt de zaak-optie (deurenGast) en doet het echte ontgrendelen. */
  function gastDeur(key, supplierCode, welke) {
    const s = findSupplier(supplierCode);
    if (!s || !(s.doors || []).length) return { status: 404, error: 'Dit adres heeft geen digitale deuren.' };
    const v = lijst().find(x => x.customerKey === key && x.supplierCode === s.code && x.status === 'ingecheckt');
    if (!v) return { status: 409, error: 'De digitale sleutel werkt tijdens een ingecheckt verblijf.' };
    const doel = welke === 'kamer' && v.deurId ? s.doors.find(d => d.id === v.deurId) : s.doors[0];
    if (!doel) return { status: 404, error: 'Deur niet gevonden.' };
    return { ok: true, supplier: s, door: doel, verblijf: v };
  }

  /* De kamerkalender: wie zit waar, welke nachten, ook vooruit. */
  function kamerplanning(supplier, dagenIn) {
    const n = Math.max(7, Math.min(30, parseInt(dagenIn, 10) || 14));
    const start = vandaag(supplier); // de nachten van het hotel, in zijn eigen zone
    const dagen = [...Array(n)].map((_, i) => require('../tijdzone').plusDagen(start, i));
    const van = lijst().filter(v => v.supplierCode === supplier.code && ['bevestigd', 'ingecheckt'].includes(v.status));
    const kamers = (supplier.rooms || []).map(r => ({
      id: r.id, name: r.name,
      dagen: dagen.map(d => {
        const v = van.find(x => x.roomId === r.id && x.aankomst <= d && d < x.vertrek);
        return v ? { datum: d, status: v.status, codenaam: v.codenaam } : { datum: d, status: 'vrij' };
      })
    }));
    return { ok: true, dagen, kamers };
  }

  /* Het receptiebord: vandaag in een oogopslag. */
  function receptie(supplier, datumIn) {
    const datum = isDatum(datumIn) ? datumIn : vandaag(supplier);
    const van = lijst().filter(v => v.supplierCode === supplier.code);
    const kamers = supplier.rooms || [];
    return {
      ok: true, datum,
      aanvragen: van.filter(v => v.status === 'aangevraagd').slice(0, 20).map(kaal),
      aankomsten: van.filter(v => v.status === 'bevestigd' && v.aankomst <= datum).sort((a, b) => a.aankomst.localeCompare(b.aankomst)).slice(0, 20).map(kaal),
      vertrekken: van.filter(v => v.status === 'ingecheckt' && v.vertrek <= datum).slice(0, 20).map(kaal),
      inHuis: van.filter(v => v.status === 'ingecheckt').slice(0, 30).map(kaal),
      komend: van.filter(v => v.status === 'bevestigd' && v.aankomst > datum).sort((a, b) => a.aankomst.localeCompare(b.aankomst)).slice(0, 50).map(kaal),
      bezetting: {
        totaal: kamers.length,
        bezet: kamers.filter(r => r.hk && r.hk.status === 'bezet').length,
        vuil: kamers.filter(r => r.hk && r.hk.status === 'vuil').length
      },
      // housekeeping-prioriteit: vuile kamers waar vandaag alweer iemand aankomt
      hkEerst: kamers
        .filter(r => r.hk && ['vuil', 'bezig'].includes(r.hk.status) &&
          van.some(v => v.status === 'bevestigd' && v.roomId === r.id && v.aankomst <= datum))
        .map(r => r.name)
    };
  }

  return { beslis, checkIn, checkOut, noShow, gastDeur, kamerplanning, receptie };
};
