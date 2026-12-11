/* Een proef meet een gekozen uitkomst, nooit de kwaliteit van een mens.
   Alleen handmatige verklaringen; bronverwijzingen worden niet opgehaald.
   Geen causaal of statistisch oordeel en geen impliciete groei-belofte. */
'use strict';

const EENHEDEN = ['aanvragen', 'opdrachten', 'verkopen', 'euro', 'uren', 'minuten', 'werken', 'inschrijvingen'];
const GRENS = 'Vergelijking van zelf verklaarde standen; geen onafhankelijk bewijs, causaliteitsclaim of persoonsbeoordeling.';
const kopie = x => JSON.parse(JSON.stringify(x));
const fout = (error, status = 400) => ({ error, status });
const laatste = regels => [...new Map(regels.map(r => [r.id, r])).values()];
const vind = (regels, id) => regels.filter(r => r.id === id).at(-1);
const getal = (v, min = -1e12, max = 1e12) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const tekst = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const tijd = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v));

function controleDoel(b, nu) {
  if (!tekst(b.titel, 120) || !tekst(b.uitgangssituatie, 1200)) return fout('Beschrijf het doel en de uitgangssituatie.');
  if (!EENHEDEN.includes(b.meeteenheid) || !['minstens', 'hoogstens'].includes(b.richting)) return fout('Kies een meeteenheid en een vergelijkingsrichting.');
  if (!getal(b.streefwaarde) || !getal(b.capaciteitUren, 0.01, 1000)) return fout('Geef een eindige streefwaarde en beschikbare uren (meer dan 0, maximaal 1000).');
  const basis = b.uitgangswaarde == null ? null : b.uitgangswaarde;
  if (basis !== null && !getal(basis)) return fout('De uitgangswaarde is een getal of ontbreekt.');
  if (b.uitgangsbronref != null && !tekst(b.uitgangsbronref, 300)) return fout('Geef een geldige bronverwijzing voor de uitgangswaarde.');
  if (b.uitgangsdatum != null && (!tijd(b.uitgangsdatum) || Date.parse(b.uitgangsdatum) > nu)) return fout('De datum van de uitgangswaarde is ongeldig of ligt in de toekomst.');
  return { titel: b.titel.trim(), uitgangssituatie: b.uitgangssituatie.trim(), meeteenheid: b.meeteenheid,
    uitgangswaarde: basis, uitgangsbronref: b.uitgangsbronref ? b.uitgangsbronref.trim() : null,
    uitgangsdatum: b.uitgangsdatum ? new Date(b.uitgangsdatum).toISOString() : null,
    streefwaarde: b.streefwaarde, richting: b.richting, capaciteitUren: b.capaciteitUren, bron: 'zelf_verklaard' };
}

function controleProef(b, doel, nu) {
  if (!tekst(b.hypothese, 1000) || !tekst(b.aanpak, 1500) || !tekst(b.stopregel, 500)) return fout('Beschrijf de hypothese, aanpak en stopregel.');
  if (!tijd(b.start) || !tijd(b.einde)) return fout('Kies een begin en eind met tijdzone.');
  const start = Date.parse(b.start), einde = Date.parse(b.einde);
  // Eén minuut speling voor een formulier met minuten; geen achteraf bedachte proef.
  if (start < nu - 60000 || start > nu + 90 * 86400000 || einde <= start || einde - start > 90 * 86400000) return fout('Een proef begint nu of later, eindigt na de start en duurt maximaal 90 dagen.');
  if (!getal(b.maxUren, 0.01, doel.capaciteitUren)) return fout('De proef moet binnen de gekozen capaciteit passen.');
  if (!Number.isInteger(b.minimumWaarnemingen) || b.minimumWaarnemingen < 1 || b.minimumWaarnemingen > 100) return fout('Kies vooraf 1 tot 100 benodigde waarnemingen.');
  return { doelId: doel.id, doelVersie: doel.versie, hypothese: b.hypothese.trim(), aanpak: b.aanpak.trim(),
    start: new Date(start).toISOString(), einde: new Date(einde).toISOString(), maxUren: b.maxUren,
    minimumWaarnemingen: b.minimumWaarnemingen, stopregel: b.stopregel.trim(), methode: 'laatste_stand',
    gestoptOp: null, stopreden: null };
}

function controleWaarneming(b, proef, nu) {
  if (!getal(b.waarde) || !getal(b.bestedeUren, 0, 10000)) return fout('Geef een eindige stand en het totaal bestede aantal uren.');
  if (!tekst(b.bronref, 300) || !tijd(b.waargenomenOp)) return fout('Elke waarneming heeft een bronverwijzing en tijdstip nodig.');
  const t = Date.parse(b.waargenomenOp), grens = Math.min(Date.parse(proef.einde), proef.gestoptOp ? Date.parse(proef.gestoptOp) : Infinity);
  if (t > nu || t < Date.parse(proef.start) || t > grens) return fout('Het meetmoment valt buiten de proef of ligt in de toekomst.');
  if (b.toelichting != null && (typeof b.toelichting !== 'string' || b.toelichting.length > 1200)) return fout('De toelichting mag maximaal 1200 tekens bevatten.');
  return { proefId: proef.id, waarde: b.waarde, bestedeUren: b.bestedeUren, bronref: b.bronref.trim(),
    waargenomenOp: new Date(t).toISOString(), toelichting: (b.toelichting || '').trim(), bron: 'zelf_verklaard' };
}

function evalueerMakersproef(g, proef, nu) {
  const doel = g.doelen.find(d => d.id === proef.doelId && d.versie === proef.doelVersie);
  const waarnemingen = laatste(g.waarnemingen).filter(w => w.proefId === proef.id)
    .sort((a, b) => a.waargenomenOp.localeCompare(b.waargenomenOp) || a.id.localeCompare(b.id));
  const slot = waarnemingen.at(-1), redenen = [];
  if (!doel || doel.uitgangswaarde === null || !doel.uitgangsbronref || !doel.uitgangsdatum) redenen.push('uitgangsbewijs_ontbreekt');
  if (doel && doel.uitgangsdatum && Date.parse(doel.uitgangsdatum) > Date.parse(proef.start)) redenen.push('uitgangsmeting_na_start');
  if (nu < Date.parse(proef.einde)) redenen.push('looptijd_niet_afgelopen');
  if (proef.gestoptOp) redenen.push('proef_voortijdig_gestopt');
  if (waarnemingen.length < proef.minimumWaarnemingen) redenen.push('te_weinig_waarnemingen');
  if (waarnemingen.some(w => w.bestedeUren > proef.maxUren)) redenen.push('urenlimiet_overschreden');
  // Een einduitkomst vraagt een als zodanig verklaarde stand op het einde.
  // Zo krijgt een gunstige tussenstand geen eindconclusie omdat de klok doorliep.
  if (!slot || slot.waargenomenOp !== proef.einde) redenen.push('eindstand_ontbreekt');
  const gehaald = doel && slot && (doel.richting === 'minstens' ? slot.waarde >= doel.streefwaarde : slot.waarde <= doel.streefwaarde);
  return { regelversie: 1, uitslag: redenen.length ? 'onvoldoende_bewijs' : gehaald ? 'streefwaarde_gehaald' : 'streefwaarde_niet_gehaald',
    redenen, grens: GRENS, bron: 'zelf_verklaard', methode: 'laatste_stand',
    meeteenheid: doel ? doel.meeteenheid : null, uitgangswaarde: doel ? doel.uitgangswaarde : null,
    streefwaarde: doel ? doel.streefwaarde : null, laatsteWaarde: slot ? slot.waarde : null,
    verschil: doel && slot && doel.uitgangswaarde !== null ? Number((slot.waarde - doel.uitgangswaarde).toFixed(8)) : null,
    vergelekenOp: new Date(nu).toISOString(), bronVersie: g.versie,
    bronnen: { doel: doel ? { id: doel.id, versie: doel.versie } : null,
      proef: { id: proef.id, versie: proef.versie }, waarnemingen: waarnemingen.map(w => ({ id: w.id, versie: w.versie })) } };
}

module.exports = { EENHEDEN, GRENS, kopie, fout, laatste, vind, tekst, controleDoel, controleProef, controleWaarneming, evalueer: evalueerMakersproef };
