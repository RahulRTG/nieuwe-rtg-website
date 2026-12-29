/* Expliciete migratietoepassing via de bestaande collectiepoort, geen route.
   De eigenaar levert bron, veldkluis en transactionele opslag. Een voorstel is
   proceslokaal; de ontvangst wordt samen met de kandidaat duurzaam opgeslagen.
   Geen publiek wijzigbare kandidaat of automatisch rollbackpad.
   PostgreSQL en herstel van volledige back-ups vragen aparte kwalificatie. */
'use strict';
const { randomUUID, createHash } = require('node:crypto');
const { isDeepStrictEqual: gelijk } = require('node:util');
const { voorbereiden } = require('./intakemigratie');
const contractVan = require('../../db/collectie-contract');
module.exports = ({ opslag, bewerkCollectie, kluisje, store }) => {
  if (!['json', 'sqlite'].includes(store)) throw new Error('Migratie-opslag nog niet gekwalificeerd.');
  if (!opslag || opslag.domein !== 'kern/care' || opslag.bezit.careIntake !== 'lijst' || opslag.bezit.careIntakeMigraties !== 'kaart' ||
      typeof bewerkCollectie !== 'function') throw new Error('Care-opslagpoort ontbreekt.');
  const type = { careIntake: opslag.bezit.careIntake, careIntakeMigraties: opslag.bezit.careIntakeMigraties };
  const hash = rijen => createHash('sha256').update(JSON.stringify(rijen)).digest('hex');
  const bekend = ['BRON_ONTBREEKT','BRON_GEWIJZIGD','NACONTROLE_VERSCHIL','POORT_ONBEVESTIGD','ONTVANGST_ONTBREEKT','ONTVANGST_VERSCHIL'];
  const afgewezen = (e, fase) => ({ ok: false, code: bekend.includes(e?.code) ? e.code : 'OPSLAG_ONBEVESTIGD', fase });
  const contract = contractVan(type, () => {});
  const fout = code => Object.assign(new Error('Migratie niet bevestigd.'), { code });
  function plan(snapshot) {
    let bron;
    try { contract.controleer('careIntake', snapshot); bron = structuredClone(snapshot); }
    catch (_) { return { ok: false, code: 'ONGELDIGE_BRON' }; }
    const voorstel = voorbereiden(bron, kluisje);
    if (!voorstel.ok) return voorstel;
    const kandidaat = voorstel.kandidaat;
    const ontvangstId = randomUUID();
    const ontvangst = { versie: 1, kandidaatHash: hash(kandidaat), omgezet: voorstel.rapport.omgezet };
    // Alleen het rapport verlaat de sluiting. Een aanroeper kan de inhoud die
    // later wordt gecommit niet wijzigen via een teruggegeven object.
    return { ok: true, ontvangstId, rapport: structuredClone(voorstel.rapport), toepassen: async () => {
      let fase = 'commit', herhaald = false, uitgevoerd = false, gecontroleerd = false;
      try {
        await bewerkCollectie(type, (waarden, ctx) => {
          if (!ctx.bestaat.careIntake) throw fout('BRON_ONTBREEKT');
          const eerder = waarden.careIntakeMigraties[ontvangstId];
          if (Object.hasOwn(waarden.careIntakeMigraties, ontvangstId) && !gelijk(eerder, ontvangst)) throw fout('ONTVANGST_VERSCHIL');
          const nu = waarden.careIntake;
          herhaald = gelijk(nu, kandidaat);
          if (!herhaald && !gelijk(nu, bron)) throw fout('BRON_GEWIJZIGD');
          if (!herhaald) waarden.careIntake = structuredClone(kandidaat);
          waarden.careIntakeMigraties[ontvangstId] = structuredClone(ontvangst);
          uitgevoerd = true;
        }, { duurzaam: true });
        if (!uitgevoerd) throw fout('POORT_ONBEVESTIGD');
        fase = 'controle';
        // Opnieuw via dezelfde autoritatieve poort, niet via een RAM-projectie.
        // Tussentijdse wijzigingen blijven staan: nooit de kandidaat terugzetten.
        await bewerkCollectie(type, (waarden, ctx) => {
          if (!ctx.bestaat.careIntake || !gelijk(waarden.careIntake, kandidaat))
            throw fout('NACONTROLE_VERSCHIL');
          if (!gelijk(waarden.careIntakeMigraties[ontvangstId], ontvangst)) throw fout('ONTVANGST_VERSCHIL');
          gecontroleerd = true;
        }, { duurzaam: true });
        if (!gecontroleerd) throw fout('POORT_ONBEVESTIGD');
        return { ok: true, herhaald, omgezet: voorstel.rapport.omgezet, bevestigd: true };
      } catch (e) {
        return afgewezen(e, fase);
      }
    } };
  }
  // Een ontvangst is een interne commitreferentie, geen toestemmingsbewijs of
  // onafhankelijk auditbewijs. Herstel schrijft nooit een oude kandidaat terug.
  async function herstel(ontvangstId) {
    if (typeof ontvangstId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ontvangstId))
      return { ok: false, code: 'ONGELDIGE_ONTVANGST', fase: 'herstel' };
    let uit;
    try {
      await bewerkCollectie(type, (waarden, ctx) => {
        const r = waarden.careIntakeMigraties[ontvangstId];
        if (!ctx.bestaat.careIntakeMigraties || !r) throw fout('ONTVANGST_ONTBREEKT');
        if (!gelijk(Object.keys(r).sort(), ['kandidaatHash','omgezet','versie']) || r.versie !== 1 ||
            !Number.isSafeInteger(r.omgezet) || r.omgezet < 0 || typeof r.kandidaatHash !== 'string')
          throw fout('ONTVANGST_VERSCHIL');
        if (!ctx.bestaat.careIntake || hash(waarden.careIntake) !== r.kandidaatHash)
          throw fout('NACONTROLE_VERSCHIL');
        uit = { ok: true, herhaald: true, omgezet: r.omgezet, bevestigd: true };
      }, { duurzaam: true });
      if (!uit) throw fout('POORT_ONBEVESTIGD');
      return uit;
    } catch (e) { return afgewezen(e, 'herstel'); }
  }
  return { plan, herstel };
};
