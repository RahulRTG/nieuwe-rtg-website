/* De gekozen proef blijft in het creator-domein, geen Career-object of tweede
   grootboek. Revisies zijn append-only; elke proef verwijst naar de doelversie
   van het besluit. De bestaande opslagbundel bevestigt mutatie EN ontvangst. */
'use strict';

const { EENHEDEN, GRENS, kopie, fout, laatste, vind, tekst, controleDoel, controleProef, controleWaarneming, evalueer } = require('./creator-groei-contract');
const leeg = () => ({ schemaVersie: 1, versie: 0, doelen: [], proeven: [], waarnemingen: [], evaluaties: [], ontvangsten: [] });
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;

module.exports = function maakGroei({ save, crypto, bijeen, inBundel, ensure, isCreator, klok, opslag }) {
  const nu = () => Number(klok ? klok() : Date.now());
  const vast = typeof bijeen === 'function' ? require('../lib/duurzaam')({ save, bijeen,
    inBundel: () => typeof inBundel === 'function' && inBundel({ duurzaam: true }), bron: 'creator-groei' }) : null;
  const wachtrij = new Map();
  const eigenaar = s => opslag ? opslag.eigenaar(s) : s && s.code;
  const lees = s => (opslag ? opslag.lees(s) : s.creator && s.creator.groei) || leeg();
  const mag = (s, actor) => opslag ? (opslag.mag(s, actor) ? null : fout('Alleen het eigen account kan deze privéwerkruimte openen.', 403))
    : !s || !s.code || !isCreator(s) ? fout('Geen makersaccount.', 409)
      : !actor || actor.manager !== true ? fout('Alleen een manager kan het eigen proefdossier beheren.', 403) : null;
  const versie = (r, b) => !r ? fout('Niet gevonden in het eigen dossier.', 404)
    : b.verwachteVersie !== r.versie ? fout('De versie is gewijzigd. Lees het dossier opnieuw.', 409) : null;

  function groeiOverzicht(s, actor) {
    const nee = mag(s, actor); if (nee) return nee;
    const g = lees(s);
    return kopie({ schemaVersie: 1, versie: g.versie, beschikbaar: !!vast || !!opslag, grens: GRENS, meeteenheden: EENHEDEN,
      doelen: laatste(g.doelen), proeven: laatste(g.proeven), waarnemingen: laatste(g.waarnemingen), evaluaties: g.evaluaties });
  }
  function exportGroei(s, actor) {
    const nee = mag(s, actor); if (nee) return nee;
    // Geen andere partijen, sessies, namen, idem-sleutels of persoonsgegevenskluis.
    const g = lees(s);
    return kopie({ schemaVersie: 1, eigenaar: eigenaar(s), uitgevoerdOp: new Date(nu()).toISOString(), grens: GRENS,
      ondertekend: false, versie: g.versie, doelen: g.doelen, proeven: g.proeven,
      waarnemingen: g.waarnemingen, evaluaties: g.evaluaties,
      ontvangsten: g.ontvangsten.map(({ vingerafdruk, ...r }) => r) });
  }

  async function schrijf(soort, s, b, actor, werk) {
    const nee = mag(s, actor); if (nee) return nee;
    if (!vast && !opslag) return fout('Duurzame opslag is niet aangesloten; er is niets vastgelegd.', 503);
    if (!b || typeof b !== 'object' || Array.isArray(b) || typeof b.idem !== 'string' || !/^[a-zA-Z0-9._:-]{12,100}$/.test(b.idem)) return fout('Geef een idempotentiesleutel van 12 tot 100 tekens.');
    if (['eigenaar', 'door', 'bron', 'uitslag'].some(k => Object.hasOwn(b, k))) return fout('Eigenaarschap, herkomst en evaluatie worden door RTG bepaald.');
    const { idem, ...payload } = b;
    const sleutel = crypto.createHash('sha256').update(idem).digest('hex');
    const vingerafdruk = crypto.createHash('sha256').update(JSON.stringify(canon({ soort, payload }))).digest('hex');
    const owner = eigenaar(s), vorige = wachtrij.get(owner) || Promise.resolve();
    const mutatie = (oud, bewaar) => {
      const ontvangst = oud.ontvangsten.find(r => r.sleutel === sleutel);
      if (ontvangst) return ontvangst.vingerafdruk === vingerafdruk
        ? { ok: true, herhaald: true, ontvangst: kopie(ontvangst.uitkomst) }
        : fout('Deze idempotentiesleutel hoort bij een andere handeling.', 409);
      if (oud.ontvangsten.length >= 5000) return fout('De bewaarlimiet van dit proefdossier is bereikt. Exporteer het dossier; historie wordt niet stil verwijderd.', 409);
      const g = kopie(oud), at = new Date(nu()).toISOString();
      const nieuw = (p, inhoud, vorigeRij) => ({ ...inhoud, id: vorigeRij ? vorigeRij.id : p + crypto.randomBytes(12).toString('hex'),
        versie: vorigeRij ? vorigeRij.versie + 1 : 1, eigenaar: owner, at,
        door: opslag ? { soort: 'lid' } : { soort: 'manager', staffId: actor.staffId || null } });
      const uit = werk(g, nieuw, nu()); if (uit.error) return uit;
      g.versie++;
      const antwoord = { soort, id: uit.id, versie: uit.versie, dossierVersie: g.versie };
      g.ontvangsten.push({ sleutel, vingerafdruk, at, uitkomst: antwoord });
      bewaar(g);
      return { ok: true, herhaald: false, ontvangst: kopie(antwoord) };
    };
    const taak = vorige.catch(() => {}).then(() => opslag
      ? opslag.muteer(s, (oud, bewaar) => mutatie(oud || leeg(), bewaar))
      : vast.antwoord(() => mutatie(lees(s), g => { ensure(s).groei = g; })));
    wachtrij.set(owner, taak);
    try { return await taak; } finally { if (wachtrij.get(owner) === taak) wachtrij.delete(owner); }
  }

  function zetDoel(s, b, actor) {
    return schrijf('doel', s, b, actor, (g, nieuw, t) => {
      const oud = b.id ? vind(g.doelen, b.id) : null;
      if (b.id) { const nee = versie(oud, b); if (nee) return nee; if (!tekst(b.reden, 500)) return fout('Geef de reden van de nieuwe doelversie.'); }
      const inhoud = controleDoel(b, t); if (inhoud.error) return inhoud;
      const r = nieuw('cd', { ...inhoud, reden: oud ? b.reden.trim() : null }, oud);
      g.doelen.push(r); return r;
    });
  }
  function zetProef(s, b, actor) {
    return schrijf('proef', s, b, actor, (g, nieuw, t) => {
      if (b.actie === 'stop') {
        const oud = vind(g.proeven, b.id), nee = versie(oud, b); if (nee) return nee;
        if (oud.gestoptOp || t >= Date.parse(oud.einde)) return fout('Deze proef is al gestopt of afgelopen.', 409);
        if (!tekst(b.reden, 500)) return fout('Geef een stopreden.');
        const r = nieuw('cp', { ...oud, gestoptOp: new Date(t).toISOString(), stopreden: b.reden.trim() }, oud);
        g.proeven.push(r); return r;
      }
      if (b.actie && b.actie !== 'start') return fout('Onbekende proefhandeling.');
      const doel = vind(g.doelen, b.doelId);
      if (!doel) return fout('Doel niet gevonden in het eigen dossier.', 404);
      if (doel.versie !== b.doelVersie) return fout('Kies de actuele doelversie.', 409);
      if (laatste(g.proeven).some(p => p.doelId === doel.id && !p.gestoptOp && Date.parse(p.einde) > t)) return fout('Rond de lopende proef bij dit doel eerst af of stop haar.', 409);
      const inhoud = controleProef(b, doel, t); if (inhoud.error) return inhoud;
      const r = nieuw('cp', inhoud); g.proeven.push(r); return r;
    });
  }
  function zetWaarneming(s, b, actor) {
    return schrijf('waarneming', s, b, actor, (g, nieuw, t) => {
      const proef = vind(g.proeven, b.proefId);
      if (!proef) return fout('Proef niet gevonden in het eigen dossier.', 404);
      const oud = b.id ? vind(g.waarnemingen, b.id) : null;
      if (b.id) { const nee = versie(oud, b); if (nee) return nee;
        if (oud.proefId !== proef.id) return fout('Een correctie blijft bij dezelfde proef.', 409);
        if (!tekst(b.reden, 500)) return fout('Geef de reden van de correctie.'); }
      const inhoud = controleWaarneming(b, proef, t); if (inhoud.error) return inhoud;
      if (laatste(g.waarnemingen).some(w => w.proefId === proef.id && w.id !== b.id && w.waargenomenOp === inhoud.waargenomenOp)) return fout('Er is al een stand op dit meetmoment; corrigeer die versie.', 409);
      const r = nieuw('cw', { ...inhoud, reden: oud ? b.reden.trim() : null }, oud);
      g.waarnemingen.push(r); return r;
    });
  }
  function zetEvaluatie(s, b, actor) {
    return schrijf('evaluatie', s, b, actor, (g, nieuw, t) => {
      const proef = vind(g.proeven, b.proefId);
      if (!proef) return fout('Proef niet gevonden in het eigen dossier.', 404);
      const r = nieuw('ce', { proefId: proef.id, ...evalueer(g, proef, t) });
      g.evaluaties.push(r); return r;
    });
  }
  return { groeiOverzicht, exportGroei, zetDoel, zetProef, zetWaarneming, zetEvaluatie };
};
