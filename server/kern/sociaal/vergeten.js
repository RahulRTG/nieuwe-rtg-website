/* De vriendenlaag (deelmodule): VERGETEN (AVG art. 17), gevraagd door
   ../vergeten/eigenladen.js.

   EEN VERBINDING IS VAN TWEE, en zonder de een is er geen. Zij bleef staan, en in de
   vriendenlijst van de ander stond daarna "user-37" waar zijn codenaam hoorde. Zij gaat dus
   weg, ook als het verzoek nog openstond. Een blokkade ook, in beide richtingen: er is niemand
   meer om tegen te houden, en een sleutel wordt nooit opnieuw uitgegeven.

   EEN MELDING VAN MISBRUIK (reports) BLIJFT. Die is van het kantoor en verloopt na twee jaar
   (server/bewaarbeleid-operationeel.js). Zijn contactpin gaat in ../vergeten/eigen.js, zijn
   snaps in ../vergeten/bytes.js.

   EEN MAATREGEL (gedragsmaatregelen) GAAT WEG. Die ging over wat dit account mocht, en dat
   account is er niet meer. */
'use strict';
module.exports = ({ db }) => function sociaalVergeet(key) {
  const S = require('./opslag')({ db });
  const vanHem = { connections: (c) => c.a === key || c.b === key, blocks: (b) => b.door === key || b.doel === key,
    gedragsmaatregelen: (m) => m.key === key };
  // het bezwaar dat een ouder over een melding schreef (../moderatie-gezin.js) is wel van hem
  if (S.aanwezig(['reports']).length) for (const r of S.lijst('reports')) if (r && r.gezin && r.gezin.aan === key) {
    delete r.gezin.aan;
    if (r.dossier && r.dossier.bezwaar) r.dossier.bezwaar.tekst = '';
  }
  for (const naam of S.aanwezig(Object.keys(vanHem))) {
    const rijen = S.lijst(naam);
    if (rijen.some((r) => r && vanHem[naam](r))) S.zet(naam, rijen.filter((r) => !r || !vanHem[naam](r)));
  }
};
