/* Brongebonden enterprisebeweringen. Ontbrekend bewijs blijft
   zichtbaar als ontbrekend; tenantstatus mag geen sterkere belofte afleiden. */
'use strict';
const { nu: klokNu } = require('../../lib/klok');
const kluis = require('../../kluis');
module.exports = ({ contract, herstelproef, levensloop, werkruimtesVan, ssoKoppelingen, backupStand, BACKUP_DAGEN, slaVoorwaarden }) => {
  /* ---------- de beweringen ----------
     Elke regel: wat er op een scherm zou mogen staan, en waaraan je vandaag
     ziet of dat waar is. Wie er een bijzet zonder `bron`, krijgt hem niet
     getoond -- dat is het hele punt van deze vorm. */
  function beweringen(t) {
    const c = contract.van(t.org);
    const hp = herstelproef ? herstelproef.laatsteGeslaagde(t.org) : null;
    const l = levensloop.stand(t.org);
    const ruimtes = werkruimtesVan(t);
    const journaalregels = ruimtes.reduce((n, w) => n + ((w.journaal || []).length), 0);
    const sso = ssoKoppelingen ? ssoKoppelingen.vind(t.org) : null;
    const bstand = backupStand();
    const back = bstand.er ? bstand.dag : null;
    const backVers = back && (klokNu() - Date.parse(back)) / 86400000 < BACKUP_DAGEN;
    const sla = slaVoorwaarden(t);
    const slaMist = sla.filter(v => !v.ja);

    return [
      { id: 'versleutelde-opslag', tekst: 'Versleutelde opslag', mag: kluis.AAN,
        bron: kluis.AAN ? 'RTG_ENC_KEY is gezet; opgeslagen gegevens gaan versleuteld naar schijf (AES-256-GCM)' : null,
        reden: kluis.AAN ? null : 'RTG_ENC_KEY staat niet gezet, dus de opslag is niet versleuteld. Dit is een omgevingsinstelling en geen productbelofte.' },

      { id: 'audit-spoor', tekst: 'Auditspoor', mag: journaalregels > 0,
        bron: journaalregels > 0 ? journaalregels + ' journaalregels over ' + ruimtes.length + ' werkruimte(s); wie het journaal leest staat er zelf in' : null,
        reden: journaalregels > 0 ? null : 'Er staat nog geen enkele journaalregel voor deze organisatie.' },

      { id: 'eigen-identiteitsprovider', tekst: 'Eigen identiteitsprovider (SSO)', mag: !!(sso && sso.actief),
        bron: sso && sso.actief ? 'een actieve OIDC-koppeling op ' + (sso.domeinen || []).length + ' domein(en)' : null,
        reden: sso ? (sso.actief ? null : 'de koppeling staat uit') : 'er is geen SSO-koppeling voor deze organisatie' },

      { id: 'lopend-contract', tekst: 'Commercieel contract', mag: !!(c && c.loopt),
        bron: c && c.loopt ? 'pakket ' + c.pakket + (c.tot ? ', tot ' + c.tot : ', voor onbepaalde tijd') : null,
        reden: c && c.loopt ? null : 'het contract is verlopen of nog niet gezet' },

      /* DE BACK-UP IS NAGEKEKEN EN NIET ALLEEN GETELD. Deze bewering stond op ja
         zodra er een MAP bestond die YYYY-MM-DD heette -- leeg, half
         weggeschreven of met een db.json van nul bytes maakte niet uit. Nu moet
         hij vers EN compleet zijn, en waar dat niet zo is staat er wat eraan
         mankeert. Zie server/backupstand.js. */
      { id: 'dagelijkse-backup', tekst: 'Dagelijkse back-up', mag: !!(backVers && bstand.compleet),
        bron: backVers && bstand.compleet ? 'dagback-up van ' + back + ', nagekeken: ' + bstand.reden : null,
        reden: !back ? 'er is geen dagback-up gevonden'
          : !backVers ? 'de laatste back-up is van ' + back + ' en dus ouder dan ' + BACKUP_DAGEN + ' dagen'
            : 'de back-up van ' + back + ' is niet compleet: ' + bstand.reden },

      /* DE UITVOER IS BEPROEFD, of hij is dat niet -- en dan staat er wat er
         ontbreekt. Dit is de enige bewering hier die een klant zelf kan laten
         ontstaan: hij drukt op de knop, de uitvoer wordt teruggelezen in een
         tijdelijke werkruimte en de catalogus gaat per soort naast de eerste.
         Wat het NIET is, staat in de bron: dit gaat over het exit-pad en niet
         over het terugzetten van de dagback-up van het platform. */
      { id: 'uitvoer-beproefd', tekst: 'Uitvoer teruggelezen en gecontroleerd', mag: !!(hp && hp.ok),
        bron: hp && hp.ok ? 'op ' + hp.proef.at.slice(0, 10) + ' teruggelezen: ' + hp.proef.soorten +
          ' soorten, ' + hp.proef.objecten + ' objecten, geen verschil. Dit bewijst het exit-pad, niet de platform-back-up.' : null,
        reden: hp && hp.ok ? null : (hp ? hp.reden : 'de herstelproef is hier niet beschikbaar') },

      /* Twee beweringen die met opzet ALTIJD nee zijn. Ze staan er juist
         daarom: weglaten leest als vergeten, en dan typt iemand ze een keer
         met de hand op een scherm. */
      { id: 'eigen-domein', tekst: 'Eigen domein', mag: false, bron: null,
        reden: 'Dit huis heeft geen externe hosting, geen certificaat-machinerie voor domeinen van derden en geen routering op hostnaam. Zie TAKEN.md 4.21.' },

      { id: 'sla', tekst: 'SLA met een boete', mag: slaMist.length === 0, bron: null,
        reden: slaMist.length === 0 ? null
          : 'Er is geen SLA. Er ontbreekt nog: ' + slaMist.map(v => v.wat).join(' en ') + '.',
        voorwaarden: sla }
    ];
  }

  return { beweringen };
};
