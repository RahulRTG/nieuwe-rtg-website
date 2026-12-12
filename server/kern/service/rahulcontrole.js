/* Inzagebeeld van AI-handelingen; de router krijgt geen volledige zaakbak. */
'use strict';
module.exports = lees => () => lees().flatMap(z => (z.tijdlijn || [])
      .filter(r => r.wat === 'rahulTriage' || r.wat === 'rahulAdvies')
      .map(r => ({ zaak: z.id, wat: r.wat, at: r.at, door: r.door,
        versie: r.versie || (z.rahul && z.rahul.versie) || null,
        onderwerp: r.onderwerp || null, team: r.team || null, soort: r.soort || null })))
      .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 100);
