'use strict';
const { HANDELINGEN, beschikbareHandelingen } = require('./handeling-lijst');

// Lezen is geen nieuwe uitvoering. Ook een ontbrekende bon bewijst niet dat
// niets gebeurd is: oude bonnen kunnen geen planId dragen of al verlopen zijn.
module.exports = (g, body, res) => {
  const gericht = Object.hasOwn(body, 'planId');
  if (gericht && (typeof body.planId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,120}$/.test(body.planId)))
    return res.status(400).json({ error: 'Een geldig voornemen is vereist.' });
  const mag = recht => g.directie || g.rechten.includes(recht);
  const eigen = bon => bon.lidId === (g.l ? g.l.id : null);
  const bonnen = (g.w.actiebonnen || []).filter(bon => {
    if (!Object.hasOwn(HANDELINGEN, bon.handeling) ||
        !mag(HANDELINGEN[bon.handeling].recht)) return false;
    if (gericht) return eigen(bon) && bon.planId === body.planId;
    return eigen(bon) || g.directie || g.rechten.includes('werkruimte');
  });
  res.json({ ok: true, aantal: bonnen.length, bonnen: bonnen.slice(0, 200),
    kan: beschikbareHandelingen(g),
    ...(gericht ? { uitkomst: bonnen.length ? 'vastgelegd' : 'onbekend' } : {}),
    let: 'Alleen actiebonnen binnen uw actuele toegang. Geen bon gevonden betekent niet dat niets is uitgevoerd. Controleer het dossier voordat u opnieuw handelt.' });
};
