/* Het exacte betaalbewijs vóór activering. Alleen toetsen en een tijdstip
   teruggeven: geen provideroproep, opslag of rechten. De eigen factuur is al
   via abonnementsfactuur gecontroleerd; na de accountwacht volgt daar nogmaals
   de verse factuurcontrole. Deze toets vervangt die tweede controle niet. */
'use strict';
module.exports = ({ termijn: x, waarheid: w, factuur: inv, accountId, contractId, nu }) => {
  if (!(x.brutoCenten > 0)) return nu();
  if (!w || w.status !== 'BEVESTIGD' || w.terugbetaaldCenten !== 0 || w.valuta !== 'eur' ||
      w.actor !== 'acc:' + accountId || w.soort !== 'factuur' || w.bronRef !== x.invoiceId ||
      w.context?.contractId !== contractId || w.context?.accountId !== accountId || w.context?.own !== true ||
      w.context?.invoiceId !== x.invoiceId || w.centen !== x.brutoCenten || inv.status !== 'paid' ||
      !inv.betaalBewijzen?.some(b => b.id === w.id && b.centen === w.centen))
    throw Error('De exacte eerste betaalverplichting is niet bewezen.');
  const at = w.gebeurtenissen.find(g => g.soort === 'STATUS' && g.naar === 'BEVESTIGD')?.at;
  if (!at || !Number.isFinite(Date.parse(at))) throw Error('De betaalbevestiging mist haar tijdstip.');
  return at;
};
