/* De commerciële kantoorbeelden: partnerwerving en het bereik van de Salon.
   Alleen de bestaande lezers worden doorgegeven; identiteitstoegang blijft bij afdelingen. */
'use strict';
module.exports = ({ d, lijst, tel, recent }) => ({
    sales: { naam: 'Sales', icoon: 'grafiek', missie: 'Nieuwe partners en hardware-omzet binnenhalen.',
      kpis: () => [
        ['Open partner-aanvragen', tel(lijst(d().partnerApplications).filter(a => a.status === 'nieuw'))],
        ['Winkelbestellingen open', tel(lijst(d().winkelBestellingen).filter(o => o.status === 'nieuw'))],
        ['Partners aangesloten', tel(d().suppliers)],
        ['Bestellingen deze week', recent(d().winkelBestellingen, 'at', 7)]
      ],
      lijsten: () => [
        { titel: 'Winkelbestellingen om op te volgen', items: lijst(d().winkelBestellingen).filter(o => o.status === 'nieuw').slice(0, 8).map(o => o.aantal + 'x ' + o.productNaam + ' voor ' + o.company + ' (' + o.contactName + ')') },
        { titel: 'Nieuwe partner-aanvragen', items: lijst(d().partnerApplications).filter(a => a.status === 'nieuw').slice(0, 8).map(a => a.company + ' (' + a.type + ', ' + a.city + ')') }
      ] },
    marketing: { naam: 'Marketing', icoon: 'megafoon', missie: 'De Salon laten bruisen en de passen laten groeien.',
      kpis: () => [
        ['Salon-posts totaal', tel(d().posts)],
        ['Posts deze week', recent(d().posts, 'at', 7)],
        ['Verhalen live', tel(d().stories)],
        ['Clips online', tel(d().clips)],
        ['Podium-kanalen', tel(d().podiumKanalen)],
        ['Theater-videos', tel(d().theaterVideos)]
      ],
      lijsten: () => [
        { titel: 'Nieuwste Salon-posts', items: lijst(d().posts).slice(0, 8).map(p => (p.author || p.codename || 'iemand') + ': ' + String(p.text || p.tekst || '').slice(0, 60)) }
      ] },

});
