/* De twee abonnementskamers. Leest bestaande aantallen en open verificaties;
   de accountopslag en de toegangscontrole blijven bij hun huidige eigenaar. */
'use strict';
module.exports = ({ d, lijst, tel, recent, ledenGeteld, verificatiesOpen }) => ({
    consumentenAbo: { naam: 'Consumenten-abonnementen', icoon: 'pas', missie: 'Elke pas kloppend: van aanvraag en ballotage tot verlenging en afscheid.', naamInzage: true,
      kpis: () => [
        ['Leden in de gids', ledenGeteld()],
        ['Verificaties in behandeling', verificatiesOpen().length],
        ['Cadeaukaarten actief', tel(lijst(d().giftcards).filter(g => !g.verzilverd))],
        ['RTG Pay grootboek (7d)', recent(d().payBoekingen, 'at', 7)],
        ['Vonk-profielen', tel(d().vonk)]
      ],
      lijsten: () => [
        { titel: 'Verificaties om te beoordelen (op codenaam; echte naam via de kluis hieronder)', items: verificatiesOpen().slice(0, 8).map(u => (u.codename || 'lid') + ' (' + (u.tier || 'pas') + ')') },
        { titel: 'Verder kijken', items: ['De pasprijzen zet de boardroom in de geld-regie; de voorwaarden volgen live.'] }
      ] },
    partnerAbo: { naam: 'Partner-abonnementen', icoon: 'rendezvous', missie: 'Elke zaak op het juiste plan, met eerlijke vergoedingen en groeiende samenwerkingen.', naamInzage: true,
      kpis: () => [
        ['Partners aangesloten', tel(d().suppliers)],
        ['Open partner-aanvragen', tel(lijst(d().partnerApplications).filter(a => a.status === 'nieuw'))],
        ['Synergie-deals actief', tel(lijst(d().synergie).filter(s => s.status === 'actief'))],
        ['Pakketten verkocht', tel(d().synergieKopen)],
        ['Genres open', Object.keys(d().supplierTypes || {}).length]
      ],
      lijsten: () => [
        { titel: 'Partners per genre', items: (() => {
          const per = {};
          for (const s of lijst(d().suppliers)) { const g = s.type || 'overig'; per[g] = (per[g] || 0) + 1; }
          return Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([g, n]) => g + ': ' + n);
        })() },
        { titel: 'Actieve Synergie-deals', items: lijst(d().synergie).filter(s => s.status === 'actief').slice(0, 8).map(s => String(s.titel || s.naam || s.id)) }
      ] },

});
