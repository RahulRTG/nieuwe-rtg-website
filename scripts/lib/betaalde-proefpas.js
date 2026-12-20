'use strict';

// Uitsluitend een bestaande pasfixture in de expliciet aangewezen lokale
// wegwerpdatabase. De helper weigert productie- en standaarddatamappen.
// De eigen API moet de pas daarna bevestigen; een lokale write is geen bewijs
// dat het gebruikte serverproces dezelfde accounttoestand leest.
module.exports = async function betaaldeProefpas({ dataDirectory, email, token, post }) {
  if (!dataDirectory || !email || !token || typeof post !== 'function')
    throw Error('Een betaalde proefpas vraagt een eigen testdatamap en proefsessie.');
  require('../../test/helper').maakBetaaldRtgTestaccount(dataDirectory, email);
  const me = await post('/api/auth/me', {}, token);
  if (me.status !== 200 || me.data?.user?.tier !== 'rtg' || me.data.user.email !== email)
    throw Error('De eigen server heeft de betaalde proefpas niet bevestigd.');
};
