/* Demopersoneel voor overheid, luchthaven en grensdienst. Uitsluitend data;
   de bestaande demopoort blijft bij de opstart van personeelsaccounts. */
module.exports = {
  GEMEENTE: [['Nuria Prats', 'manager', 'Gemeentebalie'], ['Hugo Serra', 'staff', 'Buitendienst']],
  // het rijk: een behandelaar (beoordeelt toeslagen/uitkeringen/bezwaren) en een baliemedewerker
  RIJK: [['Sander de Vries', 'manager', 'Behandeling & beleid'], ['Fatima El Amrani', 'staff', 'Rijksbalie']],
  // RTG Airport: de hele operatie op een rooster (vluchtleiding, gate, platform, toren, bagage, security)
  LUCHT: [['Eva Duarte', 'manager', 'Operations control'], ['Joan Mari', 'staff', 'Gate & boarding'],
    ['Sofia Ledesma', 'staff', 'Platform & de draai'], ['Ruben Tosca', 'staff', 'Toren (verkeersleiding)'],
    ['Paula Riera', 'staff', 'Bagagekelder'], ['Omar Bellver', 'staff', 'Security-filter']],
  // de Brigade RTG Airport (Koninklijke Marechaussee): grensbalie, patrouille en incidenten
  KMAR: [['Iris Kortenaer', 'manager', 'Brigadecommandant'], ['Timo Schenk', 'staff', 'Grensbalie'],
    ['Lena Verwey', 'staff', 'Patrouille'], ['Ruud Klaassen', 'staff', 'Doorlaatpost & incidenten']],
  // de sportclub: bestuur, technische staf, kantine, veldbeheer en de poort

};
