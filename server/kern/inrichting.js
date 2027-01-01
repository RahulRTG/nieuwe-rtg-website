/* Een zaak begint LEEG en vult zichzelf in. Hier kreeg elke nieuwe jachthaven,
   salon of opvang bij het eerste openen verzonnen boten, prijzen en klanten.
   Voorbeelden bestaan nu alleen in Magnaat Test (kern/demostand.js).

   Een zaak van voor die tijd wordt een keer opgeschoond: alles wat nog precies
   het voorbeeld is gaat weg. Wat een mens er zelf bij zette blijft staan, ook
   een voorbeeldrij waar inmiddels iemand op geboekt is.

   Elke soort zaak houdt haar eigen opslag; deze module krijgt alleen de weg
   ernaartoe mee. Wat er in te vullen valt staat in ./inrichting-schema.js. */

const { SCHEMA } = require('./inrichting-schema');
const { demoAan } = require('./demostand');
const { TIJD, DATUM } = require('./vormen');
const MAX_RIJEN = 300;

const lees = (o, pad) => pad.split('.').reduce((x, d) => (x == null ? undefined : x[d]), o);
function schrijf(o, pad, waarde) {
  const [a, b] = pad.split('.');
  if (!b) { o[a] = waarde; return; }
  if (!o[a] || typeof o[a] !== 'object') o[a] = {};
  o[a][b] = waarde;
}

const zonderDatum = x => JSON.stringify(x).replace(/\d{4}-\d\d-\d\d[T\d:.Z]*/g, '');

/* Haalt alles weg wat nog het voorbeeld is. Voorbeeldrijen hebben vaste korte
   sleutels; een echte rij heeft een willekeurige. */
function zonderVoorbeelden(cap, rec, voorbeeld) {
  const s = SCHEMA[cap];
  for (const [sleutel, vb] of Object.entries(voorbeeld)) {
    if (!Array.isArray(vb) || !Array.isArray(rec[sleutel])) continue;
    const vol = ((s.lijsten[sleutel] || {}).vol) || (() => false);
    rec[sleutel] = rec[sleutel].filter(rij => {
      if (typeof rij === 'string') return !vb.includes(rij);
      const oud = vb.find(v => v.id === rij.id);
      return !oud || (vol(rij) && zonderDatum(rij) !== zonderDatum(oud));
    });
  }
  for (const pad of Object.keys(s.basis)) {
    if (lees(rec, pad) === lees(voorbeeld, pad)) {
      const kop = pad.split('.')[0];
      if (kop !== pad) rec[kop] = Object.assign({}, rec[kop]);   // nooit een gedeelde tabel wijzigen
      schrijf(rec, pad, null);
    }
  }
  for (const [sleutel, leeg] of Object.entries(s.leeg || {})) if (rec[sleutel] === voorbeeld[sleutel]) rec[sleutel] = leeg;
  rec.eigen = true;
  return rec;
}

function maakInrichting({ db, save, crypto, schoon, cap, kaart, voorbeeld, vak }) {
  const s = SCHEMA[cap];
  // de meeste soorten houden een eigen bak; een restaurant bewaart het bij de zaak
  const plek = vak || { lees: code => kaart()[code], zet: (code, rec) => { kaart()[code] = rec; } };

  function zaakVan(code) {
    let gewijzigd = false;
    if (!plek.lees(code)) { plek.zet(code, voorbeeld(code)); gewijzigd = true; }
    const rec = plek.lees(code);
    if (!demoAan()) {
      if (!rec.eigen) { zonderVoorbeelden(cap, rec, voorbeeld(code)); gewijzigd = true; }
      rec.naam = require('./werkvormen').naamBijCode(db, code) || rec.naam;
    }
    if (gewijzigd) save();
    return rec;
  }

  function waardeVan(veld, ruw) {
    const leeg = ruw == null || String(ruw).trim() === '';
    if (leeg) return veld.mag ? { waarde: null } : { fout: 'Vul in: ' + veld.label.toLowerCase() + '.' };
    if (veld.soort === 'getal') {
      const g = Number(String(ruw).replace(',', '.'));
      if (!Number.isFinite(g) || g < veld.van || g > veld.tot || (veld.heel && !Number.isInteger(g))) {
        return { fout: veld.label + ': kies een ' + (veld.heel ? 'heel ' : '') + 'getal van ' + veld.van + ' tot ' + veld.tot + '.' };
      }
      return { waarde: Math.round(g * 100) / 100 };
    }
    if (veld.soort === 'tijd') return TIJD.test(ruw) ? { waarde: String(ruw) } : { fout: veld.label + ': vul een tijd in, bijvoorbeeld 09:30.' };
    if (veld.soort === 'datum') return DATUM.test(ruw) ? { waarde: String(ruw) } : { fout: veld.label + ': kies een datum.' };
    if (veld.soort === 'keuze') return veld.opties.includes(ruw) ? { waarde: ruw } : { fout: veld.label + ': maak een keuze.' };
    if (veld.soort === 'verdiepingen') {
      const v = [...new Set(String(ruw).split(/[\s,]+/).filter(Boolean).map(Number))];
      return v.length && v.every(x => Number.isInteger(x) && x >= 0 && x <= 200) ? { waarde: v } : { fout: 'Noem de verdiepingen als getallen, bijvoorbeeld 2, 3.' };
    }
    const tekst = schoon(ruw, veld.max);
    if (tekst && veld.vorm && !veld.vorm.test(tekst)) return { fout: veld.label + ': ' + veld.uitleg + '.' };
    return tekst ? { waarde: tekst } : { fout: 'Vul in: ' + veld.label.toLowerCase() + '.' };
  }

  function allesVan(velden, invoer) {
    const uit = {};
    for (const [sleutel, veld] of Object.entries(velden)) {
      const r = waardeVan(veld, invoer[sleutel]);
      if (r.fout) return { fout: r.fout };
      uit[sleutel] = r.waarde;
    }
    return { uit };
  }

  const inGebruik = (lijst, rij) => !!(lijst.vol && lijst.vol(rij));

  function beeld(code) {
    const rec = zaakVan(code);
    const basis = Object.entries(s.basis).map(([pad, v]) => Object.assign({ sleutel: pad, waarde: lees(rec, pad) == null ? null : lees(rec, pad) }, v));
    const lijsten = Object.entries(s.lijsten).map(([sleutel, l]) => ({
      sleutel, label: l.label, mag: !!l.mag,
      velden: Object.entries(l.velden).map(([naam, v]) => Object.assign({ sleutel: naam }, v)),
      rijen: (rec[sleutel] || []).map(r => (l.tekst ? { id: r, waarden: { naam: r }, vol: false }
        : { id: r.id, vol: inGebruik(l, r), waarden: Object.fromEntries(Object.keys(l.velden).map(v => [v,
          v === l.nummer ? r.id : v === 'gescreend' ? (r[v] ? 'ja' : 'nee') : Array.isArray(r[v]) ? r[v].join(', ') : r[v]])) }))
    }));
    const mist = basis.filter(b => b.waarde == null && !b.mag).map(b => b.label)
      .concat(lijsten.filter(l => !l.mag && !l.rijen.length).map(l => l.label));
    return { cap, basis, lijsten, mist };
  }

  function basisZet(code, invoer) {
    const r = allesVan(s.basis, invoer || {});
    if (r.fout) return { status: 400, error: r.fout };
    const van = r.uit['opening.van'], tot = r.uit['opening.tot'];
    if (van && tot && van >= tot) return { status: 400, error: 'De sluitingstijd ligt voor de openingstijd.' };
    const rec = zaakVan(code);
    for (const [pad, waarde] of Object.entries(r.uit)) schrijf(rec, pad, waarde);
    save();
    return { ok: true, inrichting: beeld(code) };
  }

  function rijZet(code, lijstNaam, id, invoer) {
    const l = Object.hasOwn(s.lijsten, String(lijstNaam)) ? s.lijsten[lijstNaam] : null;
    if (!l) return { status: 404, error: 'Dit onderdeel bestaat niet.' };
    const r = allesVan(l.velden, invoer || {});
    if (r.fout) return { status: 400, error: r.fout };
    const rec = zaakVan(code);
    const rijen = rec[lijstNaam] = rec[lijstNaam] || [];
    const oud = id ? rijen.findIndex(x => (l.tekst ? x : x.id) === String(id)) : -1;
    if (id && oud < 0) return { status: 404, error: 'Deze regel bestaat niet meer.' };
    if (!id && rijen.length >= MAX_RIJEN) return { status: 409, error: 'Er passen hooguit ' + MAX_RIJEN + ' regels in.' };
    if ('gescreend' in r.uit) r.uit.gescreend = r.uit.gescreend === 'ja';
    const naamVan = x => String(l.tekst ? x : l.nummer ? x.id : x.naam).toLowerCase();
    const nieuw = String(l.nummer ? r.uit[l.nummer] : r.uit.naam);
    if (rijen.some((x, i) => i !== oud && naamVan(x) === nieuw.toLowerCase())) return { status: 409, error: nieuw + ' staat er al.' };
    if (l.tekst) { if (oud >= 0) rijen[oud] = nieuw; else rijen.push(nieuw); }
    else {
      const rij = oud >= 0 ? rijen[oud] : Object.assign({ id: 'i' + crypto.randomBytes(4).toString('hex') }, structuredClone(l.erbij || {}));
      if (oud >= 0 && l.nummer && rij.id !== nieuw && inGebruik(l, rij)) return { status: 409, error: rij.id + ' is in gebruik; het nummer kan nu niet wijzigen.' };
      const aantal = (rij.deelnemers || rij.inschrijvingen || rij.aanwezig || []).length;
      const plekken = r.uit.capaciteit != null ? r.uit.capaciteit : r.uit.max;
      if (aantal && plekken < aantal) return { status: 409, error: 'Er staan al ' + aantal + ' mensen op de lijst.' };
      if (l.nummer) { rij.id = nieuw; delete r.uit[l.nummer]; }
      Object.assign(rij, r.uit);
      if (oud < 0) rijen.push(rij);
    }
    save();
    return { ok: true, inrichting: beeld(code) };
  }

  function rijWeg(code, lijstNaam, id) {
    const l = Object.hasOwn(s.lijsten, String(lijstNaam)) ? s.lijsten[lijstNaam] : null;
    if (!l) return { status: 404, error: 'Dit onderdeel bestaat niet.' };
    const rec = zaakVan(code);
    const rij = (rec[lijstNaam] || []).find(x => (l.tekst ? x : x.id) === String(id || ''));
    if (!rij) return { status: 404, error: 'Deze regel bestaat niet meer.' };
    if (!l.tekst && inGebruik(l, rij)) return { status: 409, error: 'Dit is nog in gebruik. Haal eerst de mensen of de boot eraf.' };
    rec[lijstNaam] = rec[lijstNaam].filter(x => x !== rij); save();
    return { ok: true, inrichting: beeld(code) };
  }

  // De router vraagt alleen naar deze werkvorm; de actuele capregel blijft bij db.
  const magZaak = supplier => db.capsVan(supplier).includes(cap);
  return { zaakVan, inrichting: { magZaak, beeld, basisZet, rijZet, rijWeg } };
}

module.exports = { maakInrichting, zonderVoorbeelden, SCHEMA };
