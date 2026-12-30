/* Vijf lees-/voorstelroutes. De bestaande domeineigenaar houdt de schrijfdeur;
   een profiel, vergelijking of kandidaat-capability is geen activering. */
'use strict';

const op = '2026-12-08';
const afgetekend = { door: 'Codex: handlers, bronlezers en gerichte toetsen beoordeeld; geen menselijke externe acceptatie', op };
const lees = (mutatieId, toegang, gemeten, nagekeken) => ({
  mutatieId, herkomst: 'mens', semantiek: { klasse: 'idempotent' }, toegang,
  stand: 'NOT_APPLICABLE', bewijs: { gemeten, op },
  nagekeken: 'Codex, ' + op + ': ' + nagekeken, afgetekend
});

const CONTRACTEN = {
  'POST /api/bedrijf/keuzes': {
    mutatieId: 'bedrijf.keuzes', herkomst: 'mens', semantiek: { klasse: 'idempotent' }, stand: 'NOT_APPLICABLE',
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte',
      uitleg: 'werkPoort bindt het lid aan zijn werkruimte; het objectregister laat alleen soorten toe waar zijn rol het recht op heeft.' },
    bewijs: { op: '2026-12-30', gemeten: 'test/werkkeuzes.test.js: de stand is voor en na elke soort gelijk, er wordt niets bewaard en een herhaling ' +
      'geeft hetzelfde; over HTTP geven een vreemde werkruimte en een ontbrekend recht 403 en 404.' },
    nagekeken: 'Claude Code, 2026-12-30: bedrijf/keuzes.js leest de rijen uit het objectregister en geeft nieuwe objecten met id, titel en sub. ' +
      'Geen save, bestand, bericht of externe aanroep. De gedeelde werkpoort behoudt haar operationele teller.',
    afgetekend: { door: 'Claude Code, handler gelezen en de stand voor en na gemeten', op: '2026-12-30' } },
  'POST /api/bedrijf/bedrijfsprofiel': lees('bedrijf.bedrijfsprofiel',
    { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte',
      uitleg: 'Actief persoonlijk account, gekoppeld WorkOS-lid en onafhankelijk Concern-eigendom of vestigingsbeheer.' },
    'test/bedrijfsprofiel.test.js en test/concern-bedrijfsprofiel.test.js vergelijken bronobjecten voor/na projectie. ' +
      'test/werk-bedrijfsprofiel.e2e.js meet actuele eigen, vreemde, begrensde en ingetrokken toegang via HTTP en browser.',
    'bedrijf/bedrijfsprofiel.js leest de gebonden werkruimte en Concern-vestigingen. concern/bedrijfsprofiel.js en ' +
      'werkvormen.profielVan bouwen nieuwe projecties, zonder dossier, bestand of bericht te schrijven. ' +
      'De gedeelde werkpoort behoudt haar bestaande operationele organisatieteller.'),
  'POST /api/bedrijf/regels/simulatie': lees('bedrijf.regels.simulatie',
    { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte', uitleg: 'werkPoort vereist actueel werkruimtebeheer.' },
    'test/werkregels.test.js: simulatie laat de regelstand gelijk; verouderde versie, vreemde werkruimte en onbevoegde rol weigeren. ' +
      'test/regelvoorstel.test.js bewaakt de ongewijzigde bron bij voorstelvergelijking.',
    'bedrijf/regelsimulatie.js rekent via regelsVoor en de tijdelijke kopie van regelvoorstel.projecteer. ' +
      'Geen publicatie, handtekening, goedkeuring, bestand of externe aanroep. De gedeelde werkpoort behoudt haar operationele teller.'),
  'POST /api/concern/vestiging/zaakvoorstel': lees('concern.vestiging.zaakvoorstel',
    { klasse: 'OBJECT_SCOPED', objectVeld: 'vestiging', uitleg: 'mijnVestiging en beheertZaak toetsen beide actuele domeinrechten.' },
    'test/concern-bedrijfsprofiel.test.js vergelijkt vestiging en zaken voor/na koppelvoorstel; ' +
      'test/concern-routes.e2e.js weigert vreemde vestiging en onbevoegde zaak en bindt de actuele bronversie.',
    'routes/concern/vestiging.js vraagt alleen vestigingZaakVoorstel. kern/concern/vestiging.js vergelijkt nieuwe ' +
      'profielobjecten en roept vestigingUnit of vestigingUnitLos niet aan. Geen bronmutatie, bestand, bericht of activatie.'),
  'POST /api/supplier/werkvormen/voorstel': lees('supplier.werkvormen.voorstel',
    { klasse: 'AUTHENTICATED', uitleg: 'supplierAuth bindt de eigen zaak; de handler vereist bovendien req.actor.manager.' },
    'test/werkvormen-voorstel.test.js vergelijkt database en zaak voor/na en weigert extra autoriteitsvelden. ' +
      'test/werkvormen.test.js toetst dezelfde managerroute en vreemde/verouderde profielen over HTTP.',
    'routes/regering.js verwijdert alleen taaltransportmetadata. kern/werkvormen-voorstel.js vergelijkt profielVan op ' +
      'een tijdelijke zaak/settings-kopie. Geen save, bestand, bericht, rechtentoekenning of operationele activering.')
};

module.exports = { CONTRACTEN };
