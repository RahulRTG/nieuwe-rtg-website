/* Een ingelezen waarde houdt haar zekerheid, leesmethode en herkomst bij zich.
   Beide documentlezers gebruiken dezelfde veldvorm. */
'use strict';
const veld = (waarde, zekerheid, hoe, uitleg, extra) =>
  Object.assign({ waarde, zekerheid, hoe, uitleg }, extra || {});
module.exports = { veld };
