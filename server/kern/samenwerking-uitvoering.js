'use strict';

/* Uitvoering blijft bij de bestaande samenwerking. Geen Career/Asset-tabel:
   versies leggen uitsluitend de afspraak van DEZE partijen vast. Media en
   facturen blijven verwijzingen naar hun eigen bron. Alle schrijvers zijn
   synchroon, zodat de route ze samen duurzaam kan vastleggen. */
module.exports = function maakUitvoering(ctx) {
  const { samenwerkingen, save, crypto, findSupplier, nu } = ctx;
  const kopie = x => JSON.parse(JSON.stringify(x));
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const fout = (error, status = 409) => ({ status, error });
  const leden = sw => [sw.vanCode, sw.naarCode, ...(sw.uitvoering?.team || [])
    .filter(x => x.status === 'aanvaard').map(x => x.code)];
  const lees = id => samenwerkingen().find(x => x.id === String(id || ''));
  const leeg = () => ({ revisie: 0, team: [], versies: [], leveringen: [], publicaties: [],
    intrekkingen: [], gebeurtenissen: [], herhalingen: [], factuurId: null });
  const acties = require('./samenwerking-afspraak')({ ...ctx, fout, leden, hash });
  const werk = require('./samenwerking-oplevering')({ ...ctx, fout, leden });

  function beeld(sw, code) {
    const u = sw.uitvoering || leeg();
    const v = u.versies.at(-1) || null;
    const iedereenAkkoord = !!v && leden(sw).every(p => v.akkoorden.some(a => a.code === p));
    const ingetrokken = u.intrekkingen.some(i => !v || i.versie === v.nummer);
    const levering = u.leveringen.filter(l => v && l.versie === v.nummer).at(-1);
    const geleverd = !!levering && levering.besluit?.actie === 'aanvaarden';
    const financiën = werk.financieel(sw);
    const redenen = [];
    if (!v) redenen.push('Leg eerst de afspraak vast.');
    else if (!iedereenAkkoord) redenen.push('Niet iedere deelnemer heeft deze versie aanvaard.');
    if (ingetrokken) redenen.push('Een deelnemer heeft deze uitvoering geblokkeerd; beoordeel de gevolgen buiten RTG afzonderlijk.');
    if (v && v.tot && v.tot <= nu()) redenen.push('De afgesproken gebruiksperiode is verlopen.');
    const geldig = redenen.length === 0;
    return {
      id: sw.id, titel: sw.bericht, revisie: u.revisie, mijnCode: code,
      deelnemers: leden(sw).map(p => ({ code: p, naam: findSupplier(p)?.name || p })),
      team: u.team, afspraak: v, versies: u.versies, leveringen: u.leveringen,
      publicaties: u.publicaties, intrekkingen: u.intrekkingen, gebeurtenissen: u.gebeurtenissen,
      financieel: financiën, gebruik: { beschikbaar: geldig && geleverd, redenen: geleverd ? redenen : [...redenen, 'De laatste oplevering is nog niet aanvaard.'],
        zegtNiet: 'Instemming van deelnemers is geen onafhankelijke verificatie van auteursrecht. Externe kopieën worden niet teruggehaald.' },
      fase: ingetrokken ? 'geblokkeerd' : !iedereenAkkoord ? 'afspraak' : !geleverd ? 'productie'
        : financiën.status === 'niet-van-toepassing' || financiën.status === 'ontvangst-verklaard' ? 'opgeleverd' : 'afrekening',
      vermogens: { uitnodigen: !v, afspraak: !u.factuurId,
        akkoord: !!v && !ingetrokken && !v.akkoorden.some(a => a.code === code),
        opleveren: geldig && v.uitvoerder === code && (!levering || levering.besluit?.actie === 'herzien'),
        beoordelen: geldig && !!levering && !levering.besluit && v.beoordelaar === code,
        publicatie: geldig && geleverd, intrekken: !!v && !ingetrokken,
        factuur: geldig && geleverd && v.bedragCenten > 0 && v.uitvoerder === code && !u.factuurId },
      nietGebouwd: ['Automatische publicatie op externe kanalen', 'Automatische royalty-uitbetaling', 'Onafhankelijke rechtenverificatie']
    };
  }

  function dossier(s, id) {
    const sw = lees(id);
    if (!sw || !leden(sw).includes(s.code)) return fout('Samenwerking niet gevonden.', 404);
    return { status: 200, dossier: kopie(beeld(sw, s.code)) };
  }
  function dossiers(s) {
    return { dossiers: samenwerkingen().filter(sw => sw.status === 'geaccepteerd' && leden(sw).includes(s.code))
      .map(sw => beeld(sw, s.code)),
    uitnodigingen: samenwerkingen().flatMap(sw => (sw.uitvoering?.team || [])
      .filter(x => x.code === s.code && x.status === 'uitgenodigd')
      .map(x => ({ id: sw.id, door: x.door, revisie: sw.uitvoering.revisie, titel: sw.bericht }))) };
  }
  function dossierActie(s, data) {
    const bron = lees(data.id);
    if (!bron || bron.status !== 'geaccepteerd') return fout('Aanvaard eerst het samenwerkingsvoorstel.', 404);
    const uitnodiging = bron.uitvoering?.team.find(x => x.code === s.code && x.status === 'uitgenodigd');
    if (!leden(bron).includes(s.code) && !(data.actie === 'deelname' && uitnodiging)) return fout('Samenwerking niet gevonden.', 404);
    const sleutel = String(data.idempotencyKey || '');
    if (!/^[a-zA-Z0-9:_-]{16,120}$/.test(sleutel)) return fout('Geef een geldige herhaalsleutel mee.', 400);
    const invoer = kopie(data); delete invoer.idempotencyKey;
    const vingerafdruk = hash({ actor: s.code, invoer });
    const u0 = bron.uitvoering || leeg();
    const vorig = u0.herhalingen.find(r => r.sleutel === sleutel && r.actor === s.code);
    if (vorig) return vorig.hash === vingerafdruk
      ? { status: 200, ok: true, herhaald: true, revisie: vorig.revisie }
      : fout('Deze herhaalsleutel hoort bij andere invoer.');
    if (!Number.isInteger(data.revisie) || data.revisie !== u0.revisie) return fout('De samenwerking is gewijzigd. Lees de huidige stand opnieuw.');
    if (u0.gebeurtenissen.length >= 500) return fout('Het dossier heeft de archiefgrens bereikt; niets is verwijderd.');
    const sw = kopie(bron); sw.uitvoering = kopie(u0);
    const u = sw.uitvoering;
    let r;
    if (data.actie === 'uitnodigen') {
      const code = String(data.code || '').toUpperCase();
      if (u.versies.length) return fout('Stel het team samen vóór de eerste afspraak.');
      if (!findSupplier(code) || leden(sw).includes(code)) return fout('Kies een andere bestaande zaak.', 400);
      if (u.team.some(x => x.code === code)) return fout('Deze partij is al uitgenodigd.');
      if (u.team.length >= 10) return fout('Tot tien extra deelnemers per productie.');
      u.team.push({ code, door: s.code, status: 'uitgenodigd', at: nu() });
    } else if (data.actie === 'deelname') {
      if (!uitnodiging || !['aanvaarden', 'afwijzen'].includes(data.keuze)) return fout('Geen geldige uitnodiging of keuze.', 400);
      if (u.versies.length) return fout('De afspraak is al vastgelegd.');
      Object.assign(u.team.find(x => x.code === s.code), { status: data.keuze === 'aanvaarden' ? 'aanvaard' : 'afgewezen', antwoordOp: nu() });
    } else {
      const actie = Object.hasOwn(acties, data.actie) ? acties[data.actie] : Object.hasOwn(werk, data.actie) ? werk[data.actie] : null;
      if (typeof actie !== 'function' || data.actie === 'financieel') return fout('Onbekende handeling.', 400);
      r = actie(sw, s, data);
      if (r?.error) return r;
    }
    u.revisie++;
    u.gebeurtenissen.push({ nr: u.revisie, actie: data.actie, actor: s.code, at: nu(), invoerHash: vingerafdruk });
    u.herhalingen.push({ sleutel, actor: s.code, hash: vingerafdruk, revisie: u.revisie });
    bron.uitvoering = u; save();
    return { status: 200, ok: true, revisie: u.revisie, naCommit: r?.naCommit };
  }
  function samenwerkingsAfschrift(s, id) {
    const r = dossier(s, id);
    if (r.error) return r;
    return { status: 200, vorm: 'rtg-samenwerking-afschrift/1', dossier: r.dossier,
      nietZegt: 'Niet digitaal ondertekend; dit afschrift is geen zelfstandig bewijs van auteursrecht of betaling.' };
  }
  return { dossier, dossiers, dossierActie, afschrift: samenwerkingsAfschrift };
};
