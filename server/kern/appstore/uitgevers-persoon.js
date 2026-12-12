/* Persoonsgebonden uitgeversidentiteit: één plek per mens, met een willekeurige
   publieke orgcode. Toelating, besluiten en opslag blijven bij uitgevers.js.
   De levende S-lezer wordt gedeeld; er is geen tweede register of snapshot. */
'use strict';

module.exports = ({ S, eigen, uitgeverAanvragen }) => {
  /* DE UITGEVERSPLEK VAN EEN MENS AANVRAGEN. Hij komt hier binnen en niet via
     uitgeverAanvragen(), om een reden: bij een ZAAK bestaat de organisatiecode
     al (het tenantregister kent hem), bij een MENS niet -- en hij mag ook niet
     uit de mens worden afgeleid. Zie uitgeverVanPersoon hieronder.

     Twee keer aanvragen levert dus geen tweede plek: er wordt eerst gekeken of
     deze mens er al een heeft, en anders wordt er een code gemaakt. */
  function uitgeverAanvragenPersoon({ persoonKey, naam, contact }) {
    const k = String(persoonKey || '');
    if (!k) return { status: 400, error: 'Er is geen sessie om deze uitgeversplek aan te hangen.' };
    const al = uitgeverVanPersoon(k);
    return uitgeverAanvragen({ org: al ? al.org : nieuweOrgcode(), naam, contact,
      soort: 'persoon', persoonKey: k });
  }

  /* Een WILLEKEURIGE code, en dat is de hele afweging. `publiekU.org` staat in
     de catalogus bij elke app; zou hij uit het account of de codenaam zijn
     gebouwd, dan is die publiek. Botsen kan in theorie: dan nog een keer. */
  function nieuweOrgcode() {
    for (let poging = 0; poging < 8; poging++) {
      const code = 'P-' + require('crypto').randomBytes(5).toString('hex').toUpperCase();
      if (!eigen(S().uitgevers, code)) return code;
    }
    /* Acht botsingen op tien willekeurige bytes gebeurt niet; als het toch
       gebeurt, is er iets anders stuk en dan is stil doorgaan het slechtste
       antwoord (LAT-regel 5). */
    throw new Error('Er kon geen vrije organisatiecode worden gemaakt.');
  }

  /* De uitgeversplek van een MENS, gezocht op de sleutel van zijn sessie. Niet
     op een afgeleide code: `publiekU.org` staat in de catalogus bij elke app, en
     een code die uit het account is gebouwd maakt dat account publiek -- dat is
     het codenaamontwerp omzeilen (CLAUDE.md). De orgcode is dus willekeurig, en
     de sleutel staat ernaast in de opslag. */
  function uitgeverVanPersoon(persoonKey) {
    const k = String(persoonKey || '');
    if (!k) return null;
    return Object.values(S().uitgevers).find(u => u.soort === 'persoon' && u.persoonKey === k) || null;
  }

  return { uitgeverAanvragenPersoon, uitgeverVanPersoon };
};
