/* Het bestaande overzicht van bedrijf en stichting in de werkplek.
   Tellingen lezen de actuele bronnen en bewaren geen tweede administratie. */
'use strict';
module.exports = ({ d, tel, open, lijst, euro }) => {
  /* De twee huizen. Elk levert zijn eigen cijfers en zijn eigen "wat loopt er",
     zodat een bezoeker meteen ziet waar dit huis vandaag mee bezig is. */
  const BEDRIJVEN = {
    rtg: {
      naam: 'Rahul Travel Group', kort: 'RTG', icoon: 'maison',
      aard: 'Het reisbedrijf: leden, partners en alles wat er onderweg geregeld wordt.',
      kantoor: '/apps/kantoren.html',
      cijfers: () => [
        ['Partners', tel(d().suppliers)],
        ['Bestellingen', tel(d().orders)],
        ['Boekingen', tel(d().boekingen)],
        ['Reserveringen', tel(d().reserveringen)],
        ['Ritten', tel(d().rides)],
        ['Facturen', tel(d().facturen)]
      ],
      loopt: () => [
        { titel: 'Bestellingen die nog open staan', aantal: open(d().orders) },
        { titel: 'Ritten onderweg', aantal: lijst(d().rides).filter(r => r && r.status && r.status !== 'klaar' && r.status !== 'geannuleerd').length },
        { titel: 'Sollicitaties in behandeling', aantal: lijst(d().applications).filter(a => a && a.status === 'open').length },
        { titel: 'Partner-aanmeldingen', aantal: lijst(d().partnerApplications).filter(a => a && a.status !== 'afgerond').length }
      ]
    },
    rtf: {
      naam: 'Rahul Travel Foundation', kort: 'RTF', icoon: 'rtf',
      aard: 'De stichting: 30% van elke bijdrage, de clubs in de steden en het onderzoekslab.',
      kantoor: '/apps/foundation/kantoor.html',
      cijfers: () => [
        ['Afdrachten', tel(d().fondsAfdrachten)],
        ['Opgehaald (euro)', euro(lijst(d().fondsAfdrachten).reduce((s, a) => s + (Number(a && a.bedrag) || 0), 0))],
        ['Clubs', tel(d().rtfClubs)],
        ['Steden', new Set(lijst(d().rtfClubs).map(c => c && c.stad).filter(Boolean)).size],
        ['Lab-projecten', tel(d().labProjecten)],
        ['Gezinnen', tel(d().gezinnen)]
      ],
      loopt: () => [
        { titel: 'Clubs die actief zijn', aantal: lijst(d().rtfClubs).filter(c => c && c.status === 'actief').length },
        { titel: 'Lab-projecten in proef of uitrol', aantal: lijst(d().labProjecten).filter(p => p && (p.fase === 'proef' || p.fase === 'uitrol')).length },
        { titel: 'Veiligheidstoetsen open', aantal: lijst(d().labProjecten).filter(p => p && (p.veiligheid || {}).status === 'open').length },
        { titel: 'Kamertaken open in het RTF-kantoor', aantal: Object.values(d().rtfKantoorTaken || {}).reduce((s, r) => s + lijst(r).filter(t => t && !t.af).length, 0) }
      ]
    }
  };

  return { BEDRIJVEN };
};
