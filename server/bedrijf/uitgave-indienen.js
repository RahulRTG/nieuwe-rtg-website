'use strict';
const EENHEID = require('../kern/geld/eenheid');
const projectRef = require('./uitgave-project');
module.exports = ({ schoon, nu, rid, log, crypto }, toon) => (g, b) => {
  const fout = (error, status = 400) => ({ error, status });
  if (g.directie || !g.l.id || g.alleenLezen || g.l.extern)
    return { ...fout('Een uitgave dient een bevoegd lid met een eigen sleutel in, niet het beheer-token.', 403), recht: 'geld' };
  const omschrijving = schoon(b.omschrijving, 160), begunstigde = schoon(b.begunstigde, 80);
  const centen = EENHEID.naarCenten(Number(b.bedrag)) || 0;
  if (!omschrijving || !begunstigde) return fout('Een uitgave heeft een omschrijving en een begunstigde.');
  if (!(centen > 0) || !Number.isSafeInteger(centen)) return fout('Een uitgave heeft een geldig bedrag boven nul, in euro.');
  const hash = s => crypto.createHash('sha256').update(s).digest('hex');
  const inhoud = { omschrijving, begunstigde, centen, factuur: schoon(b.factuur, 40) || null,
    afdeling: schoon(b.afdeling, 40) || null, land: (schoon(b.land, 2) || '').toUpperCase() || null,
    iban: String(b.iban || '').replace(/\s/g, '').toUpperCase(),
    contractId: b.contractId || null, contractVersie: b.contractVersie || null,
    projectId: b.projectId || null, leveranciersTaakId: b.leveranciersTaakId || null };
  const gekoppeld = !!(b.projectId || b.leveranciersTaakId);
  // Actuele rechten worden ook bij een herhaling opnieuw getoetst.
  if (gekoppeld && !['project', 'klant'].every(r => g.rechten.includes(r)))
    return { ...fout('Een opdracht koppelen vraagt klant- en projectrechten.', 403), recht: 'project+klant' };
  if (b.contractId && !g.rechten.includes('recht')) return { ...fout('Een contract koppelen vraagt contractrechten.', 403), recht: 'recht' };
  if (b.idem !== undefined && (typeof b.idem !== 'string' || !/^[\w-]{16,100}$/.test(b.idem))) return fout('De herhaalsleutel is ongeldig.');
  const sleutel = b.idem ? hash(g.l.id + '|' + b.idem) : null, vinger = hash(JSON.stringify(inhoud));
  const oud = sleutel && Object.values(g.w.uitgaven || {}).find(u => u.herhaal?.sleutel === sleutel);
  if (oud) {
    // Bonnen van vóór de contractkoppeling bevatten deze twee velden nog niet.
    // Alleen dezelfde contractloze inhoud mag die oude ontvangst hernemen.
    const { contractId, contractVersie, ...zonderContract } = inhoud;
    const dezelfdeBon = oud.herhaal.vinger === vinger || (!contractId && !contractVersie &&
      !oud.contractId && !oud.contractBronVersie && oud.herhaal.vinger === hash(JSON.stringify(zonderContract)));
    return dezelfdeBon ? { ok: true, uitgave: toon(g.w, oud), herhaald: true }
      : fout('Deze herhaalsleutel hoort bij andere gegevens.', 409);
  }
  const ref = projectRef(g, b, centen); if (ref.error) return ref;
  const contract = require('./contract-beheer-kern').uitgaveRef(g, b); if (contract.error) return contract;
  const dubbel = require('./uitgave-bewaking').dubbel(g.w, inhoud);
  if (dubbel) return { ...fout('Deze factuur bij deze rekening of dit contract is al ingediend. Controleer het oorspronkelijke dossier.', 409), uitgaveId: dubbel.id };
  const u = { id: rid(5), omschrijving, begunstigde, factuur: inhoud.factuur,
    waardeCenten: centen, afdeling: inhoud.afdeling, land: inhoud.land,
    iban: /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(inhoud.iban) ? inhoud.iban : null,
    door: { lidId: g.l.id, naam: g.l.naam }, at: nu(), goedkeuringen: [], betaald: null, ...ref, ...contract };
  if (sleutel) u.herhaal = { sleutel, vinger };
  (g.w.uitgaven || (g.w.uitgaven = {}))[u.id] = u;
  log(g.w, g.l, 'uitgave-ingediend', u.id, (centen / 100).toFixed(2));
  const t = toon(g.w, u);
  return { ok: true, uitgave: t,
    let: 'Ingediend. Nodig: goedkeuring namens ' + t.ontbreekt.join(' en ') + ', door een ander dan u. Er is niets betaald.' };
};
