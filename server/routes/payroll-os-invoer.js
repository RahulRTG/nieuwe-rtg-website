/* Payroll OS, routes (deelbestand): DE INVOER VAN EEN LOONRUN, en wie er bericht
   over krijgt. Gedeeld door openen en corrigeren (./payroll-os-run.js), zodat een
   correctie uit precies dezelfde bronnen wordt opgebouwd als de run zelf: de klok,
   de contracten, het verlof. Registreert zelf geen routes. */
'use strict';

module.exports = (kern) => {
  const { payrollOS, accounts, notifySupplier } = kern;

  /* WIE UIT DIENST IS, HEEFT NOG RECHT OP ZIJN LAATSTE STROOK. listStaff geeft
     alleen wie nu actief is; iemand die halverwege de maand wegging en van de
     lijst is gehaald, viel zo uit de run van zijn laatste maand. Daarom ook
     iedereen met een contract bij deze zaak; samenstellen kijkt per periode of er
     dagen in dienst waren en slaat de rest over. */
  function opzetVoor(code, periode, b) {
    const personeel = accounts.listStaff(code).map(m => ({ id: m.id, naam: m.name }));
    const bekend = new Set(personeel.map(p => String(p.id)));
    for (const sid of payrollOS.contracten.staffIdsVan(code)) {
      if (bekend.has(String(sid))) continue;
      const m = typeof accounts.getStaffByIdAny === 'function' ? accounts.getStaffByIdAny(Number(sid)) : null;
      if (m && String(m.supplier_code || code).toUpperCase() !== String(code).toUpperCase()) continue;
      personeel.push({ id: m ? m.id : Number(sid), naam: (m && m.name) || ('Oud-medewerker ' + sid), uitDienst: true });
    }
    const opzet = payrollOS.samenstellen.stel({ code, periode, personeel,
      toeslagen: b && b.toeslagen, leeftijdsgroep: b && b.leeftijdsgroep });
    return Object.assign(opzet, { code, periode });
  }

  function opzetCorrectie(oud) {
    const opzet = opzetVoor(oud.code, oud.periode, {});
    const er = new Set(opzet.regels.map(r => r.staffId));
    for (const s of oud.stroken) if (!er.has(s.staffId))
      opzet.regels.push({ staffId: s.staffId, naam: s.naam, contract: s.contract, invoer: [], gewerkteUren: 0 });
    return opzet;
  }

  /* Meteen nalopen: een run zonder bevindingenlijst nodigt uit om hem over te
     slaan. De contracten gaan mee, zodat "loon zonder contract" echt gemeten
     wordt en niet als vals alarm afgaat (zie kern/payroll/controles.js).

     HET DIENSTVERBAND (ARBEID.md par. 7a, besluit 1): wie een strook krijgt zonder
     lopend dienstverband bij de entiteit van deze zaak, komt als bevinding in de
     run. Het concern beslist; de naam wordt pas hier opgehaald, binnen een try,
     zodat een ontbrekende of weigerende grens de run nooit breekt. */
  function loopNa(runId, opzet) {
    try {
      const toets = kern.dienstverbandToets({ zaak: opzet.code, periode: opzet.periode,
        personeel: opzet.regels.map(r => { const st = accounts.getStaffById(r.staffId);
          return { id: r.staffId, naam: r.naam, memberId: st && st.member_id != null ? st.member_id : null }; }) });
      for (const b of (toets.bevindingen || [])) opzet.bevindingen.push(b);
    } catch (e) {
      opzet.bevindingen.push({ soort: 'dienstverband_niet_getoetst', ernst: 'laag', eigenaar: 'administrateur',
        uitleg: 'Het dienstverband kon voor deze run niet worden getoetst.' });
    }
    const vorige = payrollOS.run.lijst(opzet.code).find(x => x.periode !== opzet.periode && x.stand === 'definitief');
    return payrollOS.controles.loop(payrollOS.run.haal(runId), {
      urenBevindingen: opzet.bevindingen, contracten: opzet.contracten,
      vorigeRun: vorige ? payrollOS.run.haal(vorige.id) : null });
  }

  /* De manager is aan zet, en hoort dat. Alleen managers: loon is niet van het team. */
  const vraagManager = (code, run) => notifySupplier(code, { icon: 'cijfers', title: run.correctieVan ? 'Loon: correctie nakijken' : 'Loonrun nakijken',
    body: 'De loonrun van ' + run.periode + (payrollOS.vervanger.vrijeManager(payrollOS.run.haal(run.id)) ? ' wacht op uw goedkeuring.'
      : ' wacht op een handtekening. U staat er zelf in, dus iemand anders moet tekenen.') + ' U vindt hem bij Personeel.', alleenVoor: { staffId: null } });

  /* Definitief: de manager weet dat het rond is, en ieder zijn eigen strook. */
  function meldKlaar(run) {
    notifySupplier(run.code, { icon: 'cijfers', title: 'Loonrun definitief', body: 'De loonrun van ' + run.periode + ' is definitief.', alleenVoor: { staffId: null } });
    notifySupplier.medewerkers(run.code, run.stroken.map(s => [s.staffId, { icon: 'cijfers', title: 'Uw loonstrook staat klaar',
      body: (run.correctieVan ? 'Er is een correctie op uw loonstrook van ' : 'Uw loonstrook van ') + run.periode + (run.correctieVan ? '.' : ' is definitief.') }]));
  }

  /* De btw op een dienst van RTG aan deze zaak. Heeft een mens die vastgelegd, dan die; een
     Nederlandse zaak 21 procent. Voor elk ander land is het nog onbekend: null. */
  function dienstBtw(zaak) {
    const a = kern.zaakAbonnement && kern.zaakAbonnement.verkoopafspraak.afspraakVan(zaak.code);
    if (a) return a.btwProfiel;
    return String((zaak.settings && zaak.settings.land) || 'NL').toUpperCase() === 'NL' ? 'nl-21' : null;
  }

  return { dienstBtw, opzetVoor, opzetCorrectie, loopNa, vraagManager, meldKlaar };
};
