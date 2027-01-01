'use strict';
const { bindContext } = require('../kern/consent');
// Eén antwoordgrens voor de Office-ingangen; de identiteit blijft bij iedere bron.
module.exports = stuur => async (req, res, fn, melding, veld = 'aiAuthority') => {
  const controle = bindContext({ get authority() { return req[veld]; } });
  const weiger = () => res.status(403).json({ error: melding });
  if (!await controle.actueel()) return weiger();
  try {
    const uit = await fn();
    return await controle.actueel() ? stuur(res, uit) : weiger();
  } catch (e) {
    if (e?.code === 'AI_BEVOEGDHEID_INGETROKKEN' || !await controle.actueel()) return weiger();
    throw e;
  }
};
