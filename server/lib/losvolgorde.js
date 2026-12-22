/* EEN LIJST WAARVAN DE PLEK NIETS ZEGT.

   Krijgen twee lijsten bij elke stem allebei een regel, dan hoort de derde regel
   van de ene bij de derde van de andere. Wie ze naast elkaar legt, weet wat
   iedereen antwoordde, ook als er nergens een naam bij staat. Een regel die los
   hoort te staan van een mens, komt daarom op een willekeurige plek.

   Willekeurig is hier crypto.randomInt. Een reeks uit Math.random is na een paar
   uitkomsten vooruit te rekenen, en dan is de volgorde dat ook.

   GRENS. Dit helpt tegen wie de lijst leest, en niet tegen wie hem voor EN na
   een antwoord leest: die ziet wat erbij kwam. */
'use strict';

const { randomInt } = require('crypto');

function legErtussen(lijst, regel) {
  lijst.splice(randomInt(lijst.length + 1), 0, regel);
  return lijst;
}

/* Een lijst die al op volgorde stond: elke regel er een voor een weer tussen.
   In een nieuwe lijst, zodat de aanroeper hem in een keer neerzet. */
const schud = (lijst) => lijst.reduce((los, regel) => legErtussen(los, regel), []);

module.exports = { legErtussen, schud };
