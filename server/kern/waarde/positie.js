/* Het betekenisbeeld van een waarderekening. Classificatie en het actuele
   plafond worden gelezen; registreren en boeken blijven bij hun eigenaren. */
'use strict';
const { KLASSEN, ONBEKEND } = require('./klassen');

/* Welke rekeningen zijn een waardepositie? De extern-rekeningen NIET: die zijn
   de tegenkant van het dubbel boekhouden (daar staat de echte kaartbetaling of
   payout tegenover) en mogen juist negatief staan. Een plafond of een
   beleidstoets daarop zou het grootboek laten klemmen op zijn eigen sluitpost. */
function klasseVan(rek) {
  const r = String(rek || '');
  if (r.startsWith('lid:')) return 'PERSONAL_FUNDED';
  if (r.startsWith('partner:')) return 'PARTNER_SETTLEMENT';
  /* Een uitgegeven positie hoort altijd geregistreerd te zijn -- ./uitgifte.js
     maakt de registratie en de rekening in dezelfde handeling. Staat er toch
     eentje zonder, dan is dat een fout, en dan valt hij terug op ONBEKEND: de
     strengste klasse, niet op "geen regels" en ook niet op de klasse van een
     gewone wallet. Sinds die laatste uitbetaalbaar is, zou dat een onbekende
     positie stilzwijgend uitbetaalbaar maken. Wat we niet kennen, kan niets. */
  if (r.startsWith('waarde:')) return ONBEKEND;
  return null;
}

function maakPositie({ posities, plafondBron }) {
  /* De positie van een rekening. Staat er niets geregistreerd, dan volgt de
     klasse uit de naam van de rekening -- zo hoeven de duizenden bestaande
     wallets niet eerst een registratie te krijgen om onder een plafond te
     vallen. Een lege registratie mag nooit "geen regels" betekenen. */
  function positie(rek) {
    const eigen = posities()[rek];
    const klasse = (eigen && KLASSEN[eigen.klasse]) ? eigen.klasse : klasseVan(rek);
    if (!klasse) return null;
    /* Het plafond van de PERSOONLIJKE wallet komt uit de koppeling als die er is;
       de rest van de spec blijft de tabel. Een kapotte bron mag het plafond nooit
       OPENEN, dus een onbruikbare waarde valt terug op de tabel. */
    let spec = KLASSEN[klasse];
    const walletPlafondBron = plafondBron();
    if (klasse === 'PERSONAL_FUNDED' && walletPlafondBron) {
      const v = Math.round(Number(walletPlafondBron()));
      if (Number.isFinite(v) && v > 0) spec = Object.assign({}, spec, { plafondCenten: v });
    }
    return { rek, klasse, spec,
      uitgever: (eigen && eigen.uitgever) || null,
      eigenaar: (eigen && eigen.eigenaar) || (rek.startsWith('lid:') ? rek.slice(4) : null),
      beleid: (eigen && eigen.beleid) || {},
      vervaltOp: (eigen && Number.isFinite(eigen.vervaltOp)) ? eigen.vervaltOp : null,
      sinds: (eigen && eigen.sinds) || null, geregistreerd: !!eigen };
  }

  return positie;
}
module.exports = { klasseVan, maakPositie };
