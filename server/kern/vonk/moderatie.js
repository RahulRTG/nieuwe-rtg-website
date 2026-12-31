/* RTG Vonk, deelbestand "moderatie": een melding over een lid staat ook in de wachtrij van de
   Ledenbalie (../moderatie-media.js). Dezelfde capability als de eigen lijst van het kantoor
   (routes/vonk.js), en alleen codenamen. Een vastgelopen teruggave hoort hier niet: dat is
   geld en staat bij de betaalkamer. `gelezen` geeft de lade van Vonk zonder hem aan te maken. */
'use strict';
const policy = require('../connection-policy');
module.exports = ({ db, gelezen }) => {
  const mag = () => policy.beslis({ actor: 'office', product: 'vonk', capability: 'connection.safety.report.read', state: {} }).allow;
  const meldingen = () => ((gelezen() || {}).meldingen || []).filter(m => m && m.soort !== 'teruggave' && (m.status === 'open' || m.besluit));
  require('../moderatie-bronnen')(db).set('vonk', { naam: 'Vonk', scherm: '/apps/vonk.html', persoon: true,
    rijen: () => (mag() ? meldingen() : []), idVan: m => m.id,
    item: mid => { const m = meldingen().find(x => x.id === mid); return m ? { codenaam: m.over, tekst: m.reden } : null; },
    klaar: m => { m.status = 'opgelost'; } });
};
