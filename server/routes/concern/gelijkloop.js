/* Concern (deelmodule): UIT DIENST, EN DE DEUR VAN DE ZAAK.

   Het dienstverband eindigt in RTG Concern, de toegang bij de zaak. Deze route toont wie
   er aan de ene kant weg is en aan de andere kant nog niet (kern/concern/gelijkloop.js),
   en laat de eigenaar die tweede stap per persoon zetten. Er gaat niets vanzelf mee:
   een einddatum sluit geen deur, en een gesloten deur beeindigt geen dienstverband. */
'use strict';
module.exports = (kern, hulp) => {
  const { app, auth, concern, accounts, findSupplier } = kern;
  const { mijn, stuur, nietGevonden } = hulp;

  const teamVan = (code) => {
    const zaak = findSupplier(code), naam = (zaak && zaak.name) || code;
    return accounts.staffVanZaakOoit(code).map(st => ({ id: st.id, naam: st.name, zaak: naam,
      memberId: st.member_id, actief: !!st.active }));
  };
  const standVan = (e, req) => concern.concernGelijkloop(e, teamVan, req.session.key);

  app.post('/api/concern/toegang', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    stuur(res, standVan(e, req));
  });

  app.post('/api/concern/toegang/intrek', auth, async (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    const b = req.body || {}, code = String(b.code || '').toUpperCase();
    const p = standVan(e, req).nogToegang.find(x => x.code === code && x.staffId === Number(b.staffId));
    if (!p) return stuur(res, { status: 409, error: 'Deze persoon heeft hier geen toegang meer, of het dienstverband loopt nog.' });
    if (p.zelf) return stuur(res, { status: 409, error: 'Dit bent u zelf. Laat een andere manager van ' + p.zaak + ' uw plek sluiten.' });
    const { uitTeam } = require('../supplier/werving/uit-team')(kern, kern.personeelsUitnodiging);
    try { await uitTeam(findSupplier(code), accounts.getStaffById(p.staffId), { name: 'De werkgever (RTG Concern)', role: 'manager', manager: true, staffId: null }); }
    catch (f) { console.error('[concern-toegang] veilige verwerking mislukt'); return stuur(res, { status: 503, error: 'De toegang kon niet veilig worden gesloten. Probeer het opnieuw.' }); }
    stuur(res, standVan(e, req));
  });

  /* Wie uit dienst gaat, hoort het zelf. Een dienstverband staat op een ledensleutel of
     op een codenaam (kern/concern/employment-wie.js); onbekend is geen fout. */
  async function meldEinde(emp) {
    try {
      const p = String(emp.persoon || '');
      const key = p.startsWith('user-') ? p : ((await kern.keyVanCodenaam(p)) || {}).key;
      const ent = concern.entiteitVind(emp.entiteit);
      if (key) kern.notify(key, { icon: '\u{1F4BC}', title: 'Uw dienstverband eindigt', body: 'Bij ' +
        ((ent && concern.entiteitBeeld(ent).naam) || 'uw werkgever') + ' per ' + emp.tot + '. Klopt dit niet? Neem contact op met uw werkgever.' });
    } catch (f) { console.error('[concern-toegang] bericht niet bezorgd'); }
  }
  return { meldEinde };
};
