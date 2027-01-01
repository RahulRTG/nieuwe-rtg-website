/* Kern-module "werkplek": de twee huizen van Rahul als werkplek. RTG is het
   reisbedrijf, RTF de stichting; ze delen het platform maar niet hun cijfers,
   hun mensen of hun takenlijst. Wie hier binnenkomt kiest eerst een huis en
   ziet daarna alleen dat huis.

   Toegang loopt via de sleutelbos van het ene account (kern/eenaccount.js):
   de eigenaar mag in beide huizen, ieder ander alleen in het huis waaraan hij
   gekoppeld is. Deze module beslist niets over toegang zelf; de routes geven
   door wie er kijkt en met welk recht.

   Privacy by design: de bezetting draait op codenamen, net als de rest van het
   platform. De echte naam staat in de kluis (accounts.js) en komt hier niet.

   Opslag: db.data.werkplekMensen en db.data.werkplekTaken, allebei per
   bedrijfscode.

   maakWerkplek(state) volgt het vaste kern-patroon. */

const CODES = ['rtg', 'rtf'];
const werkplekKantoren = require('./werkplek-kantoren');

module.exports = ({ db, save, bewerkCollectie, crypto }) => {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/werkplek', bezit: { werkplekMensen: 'kaart', werkplekTaken: 'kaart', werkplekToegang: 'kaart' } });
  const nu = () => Date.now();
  const d = () => db.data;
  const lijst = x => Array.isArray(x) ? x : (x && typeof x === 'object' ? Object.values(x) : []);
  const tel = x => lijst(x).length;
  const open = x => lijst(x).filter(i => i && !i.klaar && !i.af && i.status !== 'klaar').length;
  const euro = centen => Math.round((Number(centen) || 0) / 100);

  const { BEDRIJVEN } = require("./werkplek/bedrijfsoverzicht")({ d, tel, open, lijst, euro });

  const kent = code => Object.prototype.hasOwnProperty.call(BEDRIJVEN, String(code || '').toLowerCase());
  const norm = code => String(code || '').toLowerCase();

  function bak(sleutel, code) {
    const bron = eigen.bak(sleutel);
    if (!Array.isArray(bron[code])) bron[code] = [];
    return bron[code];
  }
  const mensenVan = code => bak('werkplekMensen', code);
  const takenVan = code => bak('werkplekTaken', code);
  const kantorenVan = code => werkplekKantoren(code, mensenVan(code), takenVan(code));
  const kantoorKent = (code, id) => kantorenVan(code).some(k => k.id === String(id || ''));

  /* ---- de twee huizen naast elkaar ---- */
  function bedrijven() {
    return { ok: true, bedrijven: CODES.map(code => {
      const b = BEDRIJVEN[code];
      return { code, naam: b.naam, kort: b.kort, icoon: b.icoon, aard: b.aard, kantoor: b.kantoor,
        mensen: mensenVan(code).length,
        takenOpen: takenVan(code).filter(t => !t.af).length,
        kopcijfer: b.cijfers()[0] };
    }) };
  }

  /* ---- een huis van binnen ---- */
  function overzicht(code) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    const b = BEDRIJVEN[code];
    return { ok: true, code, naam: b.naam, kort: b.kort, icoon: b.icoon, aard: b.aard, kantoor: b.kantoor,
      cijfers: b.cijfers().map(([label, waarde]) => ({ label, waarde })),
      loopt: b.loopt(),
      kantoren: kantorenVan(code),
      mensen: mensenVan(code).slice(0, 50),
      taken: takenVan(code).slice(0, 30) };
  }

  /* ---- de bezetting: wie werkt hier, op codenaam ---- */
  function mensZet(code, body) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    const codenaam = String((body || {}).codenaam || '').replace(/[<>]/g, '').trim().slice(0, 60);
    const functie = String((body || {}).functie || '').replace(/[<>]/g, '').trim().slice(0, 60);
    const afdeling = kantoorKent(code, body && body.afdeling) ? String(body.afdeling) : 'operations';
    if (!codenaam) return { status: 400, error: 'Wie komt erbij? Geef een codenaam.' };
    const rij = mensenVan(code);
    const bestaat = rij.find(m => m.codenaam.toLowerCase() === codenaam.toLowerCase());
    if (bestaat) {
      bestaat.functie = functie || bestaat.functie;
      bestaat.afdeling = afdeling;
      save();
      return { ok: true, mensen: rij.slice(0, 50), kantoren: kantorenVan(code) };
    }
    if (rij.length >= 200) return { status: 400, error: 'Deze werkplek zit vol (200 mensen).' };
    rij.unshift({ id: crypto.randomBytes(4).toString('hex'), codenaam, functie: functie || 'Medewerker', afdeling, sinds: nu() });
    save();
    return { ok: true, mensen: rij.slice(0, 50), kantoren: kantorenVan(code) };
  }
  function mensWeg(code, id) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    const rij = mensenVan(code);
    const i = rij.findIndex(m => m.id === id);
    if (i < 0) return { status: 404, error: 'Deze persoon staat hier niet meer.' };
    rij.splice(i, 1);
    save();
    return { ok: true, mensen: rij.slice(0, 50), kantoren: kantorenVan(code) };
  }

  /* ---- de takenlijst van het huis ---- */
  const { taakMaak, taakMaakBedoeling } = require('./werkplek-taken')({ kamers: (code, rij) => werkplekKantoren(code, eigen.kijk('werkplekMensen')[code] || [], rij), save, bewerkCollectie, crypto, nu, kent, norm, takenVan });
  function taakZet(code, id, af) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    const t = takenVan(code).find(x => x.id === id);
    if (!t) return { status: 404, error: 'Deze taak staat er niet meer.' };
    t.af = af === true;
    save();
    return { ok: true, taken: takenVan(code).slice(0, 30), kantoren: kantorenVan(code) };
  }

  /* ---- wie mag in welk huis ----
     De eigenaar mag in beide; ieder ander alleen in het huis waarvoor hij een
     sleutel heeft gekregen. De eigenaar geeft die sleutel en neemt hem terug;
     er is geen andere weg naar binnen. */
  const toegangVan = code => bak('werkplekToegang', code);

  function magIn(code, key, baas) {
    code = norm(code);
    if (!kent(code)) return false;
    if (baas) return true;
    return !!key && toegangVan(code).some(t => t.key === key);
  }
  // Bind aan dezelfde toekenning: intrekken en opnieuw geven heropent een
  // wachtend verzoek niet. De eerste verse lezing is de verwerkingsgrens.
  function bindToegang(code, key, baas) {
    let begin, dicht = !kent(code) || !key || typeof db.verversVerzoekCollectie !== 'function';
    return async () => {
      if (dicht) return false;
      try {
        await db.verversVerzoekCollectie('werkplekToegang', { bewaarLezing: true });
        const nu = require('../db/verzoekcontext').zonder(() => {
          if (baas === true) return 'eigenaar';
          const t = (eigen.kijk('werkplekToegang')[norm(code)] || []).find(t => t.key === key);
          if (!t) return null;
          if (t.toekenning !== undefined) return typeof t.toekenning === 'string' &&
            /^[a-f0-9]{32}$/.test(t.toekenning) ? t.toekenning : null;
          // Oude rijen blijven bruikbaar. Elke nieuwe toekenning heeft een ID.
          return Number.isSafeInteger(t.at) && t.at > 0 ? 'oud:' + t.at : null;
        });
        if (begin === undefined) begin = nu;
        dicht = dicht || !nu || nu !== begin;
      } catch (_) { dicht = true; }
      return !dicht;
    };
  }
  function mijnHuizen(key, baas) {
    return CODES.filter(code => magIn(code, key, baas));
  }
  function toegangLijst(code) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    return { ok: true, code, toegang: toegangVan(code).map(t => ({ key: t.key, naam: t.naam || null, sinds: t.at })) };
  }
  function toegangGeef(code, key, naam) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    const k = String(key || '').trim().slice(0, 80);
    if (!k) return { status: 400, error: 'Wie krijgt de sleutel?' };
    const rij = toegangVan(code);
    if (rij.some(t => t.key === k)) return { ok: true, ...toegangLijst(code) };
    rij.push({ key: k, toekenning: crypto.randomBytes(16).toString('hex'), naam: String(naam || '').replace(/[<>]/g, '').trim().slice(0, 60) || null, at: nu() });
    save();
    return toegangLijst(code);
  }
  function toegangWeg(code, key) {
    code = norm(code);
    if (!kent(code)) return { status: 404, error: 'Dit bedrijf kennen we niet.' };
    const rij = toegangVan(code);
    const i = rij.findIndex(t => t.key === String(key || ''));
    if (i < 0) return { status: 404, error: 'Deze sleutel is al ingeleverd.' };
    rij.splice(i, 1);
    save();
    return toegangLijst(code);
  }

  return { werkplek: { bedrijven, overzicht, mensZet, mensWeg, taakMaak, taakMaakBedoeling, taakZet,
    magIn, bindToegang, mijnHuizen, toegangLijst, toegangGeef, toegangWeg, kent, CODES } };
};
