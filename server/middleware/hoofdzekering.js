/* Onderhoudstoegang. Verifieert eigenaar en stroomticket voordat de
   onderhoudsstand kan worden gepasseerd; de registratievolgorde blijft in remmen. */
'use strict';
function hoofdzekering({ db, accounts, eigenaar, stroom = () => require('../kern/sessiestroom').actief() }) {
  const { zekeringGesprongen } = require('../techniek');
  /* Is dit token van de eigenaar? Eerst accounts.verifyToken (handtekening,
     verloop, intrekking), pas daarna telt wie het is. */
  const geverifieerd = (tok) => { try { return tok ? accounts.verifyToken(tok) : null; } catch (e) { return null; } };
  const isBaas = (u) => { try { return !!u && eigenaar.isEigenaar(accounts, u); } catch (e) { return false; } };
  const dicht = (req, res, next) => req.path.startsWith('/api/')
    ? res.status(503).json({ error: 'De app is in onderhoud. Probeer het later opnieuw.' }) : next();
  return (req, res, next) => {
    const z = db.data && db.data.techniek && db.data.techniek.zekeringen && db.data.techniek.zekeringen.onderhoud;
    /* zekeringGesprongen laat een tijdgebonden zekering hier vanzelf doven;
       de onderhouds-zekering is sinds de noodrem-ladder alleen nog handmatig
       (geen 'tot'), dus voor hem verandert er niets -- maar de lezing hoort
       overal dezelfde te zijn (een waarheid, een plek). */
    if (!zekeringGesprongen(z)) return next(); // normaal: stroom staat erop
    const p = req.path;
    if (p.startsWith('/api/techniek') || p === '/api/health' || p === '/api/ready') return next();
    /* Alleen uit de kop: een sessie in het adres wordt nergens meer aangenomen
       (een live-stroom opent met een stroomticket, kern/sessiestroom.js). */
    const kop = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    let u = null;
    try { u = kop ? accounts.verifyToken(kop) : null; } catch (e) { u = null; }
    if (isBaas(u)) return next(); // de eigenaar mag er wel bij
    /* DE STROOM VAN DE EIGENAAR. Een EventSource stuurt geen kop: hij opent met
       `?ticket=`, dat de eigenaar zelf (met zijn sessie in de kop, dus langs
       deze zekering) heeft opgehaald. Hier stond alleen de kop, en de stroom
       van de eigenaar kreeg in onderhoud 503 sinds de `?token=`-uitweg weg is.
       De zekering KIJKT naar het ticket zonder het te claimen
       (sessiestroom.kijk) en stelt dezelfde vraag aan de sessie die erin zit;
       de deur erachter claimt en toetst het zelf. Een ticket van iemand anders,
       een verlopen of een gebruikt ticket: dicht. Er komt GEEN sessie uit het
       adres terug -- `?token=` blijft overal geweigerd. */
    const ticket = req.query && typeof req.query.ticket === 'string' ? req.query.ticket : '';
    const dienst = ticket && p.startsWith('/api/') ? stroom() : null;
    if (!dienst || typeof dienst.kijk !== 'function') return dicht(req, res, next);
    Promise.resolve(dienst.kijk(ticket)).then(uit => {
      if (uit && isBaas(geverifieerd(uit.token))) return next();
      dicht(req, res, next);
    }, () => dicht(req, res, next));
  };
}
module.exports = { hoofdzekering };
