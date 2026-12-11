/* Verwoording van een gemeten Command-plan. De modelvrije tekst blijft
   beschikbaar; dit onderdeel kan geen runbook kiezen of uitvoeren. */
'use strict';
module.exports = ({ anthropic }) => {
  /* De zin die een mens leest. Deterministisch opgebouwd uit het plan, zodat
     hij nooit iets kan beweren wat er niet in staat. */
  function tekst(p) {
    if (!p.delen.length) return 'Ik vind op dit moment niets dat hierbij past en herstel vraagt. Dat is een uitslag, geen storing: er staan geen gevallen open in de runbooks die op deze vraag lijken.';
    const zinnen = [];
    for (const d of p.delen) {
      let z = d.totaal + ' × ' + d.naam.toLowerCase() + ' (' + d.type + ')';
      if (d.oorzaakVeld && d.oorzaken.length) {
        const top = d.oorzaken.slice(0, 3).map(o => o.aantal + ' door ' + d.oorzaakVeld + ' ' + o.waarde);
        const rest = d.oorzaken.slice(3).reduce((n, o) => n + o.aantal, 0);
        z += '. Oorzaken: ' + top.join(', ') + (rest ? ' en ' + rest + ' verspreid' : '');
      }
      zinnen.push(z);
    }
    const staart = p.veilig
      ? 'Ik kan ' + p.veilig + ' geval(len) veilig herstellen' + (p.uitzonderingen ? '; ' + p.uitzonderingen + ' vragen een menselijke beoordeling.' : '.')
      : (p.uitzonderingen ? 'Geen van deze gevallen mag ik zelf doen; ' + p.uitzonderingen + ' vragen een mens.' : 'Er valt nu niets te herstellen.');
    return zinnen.join('. ') + '. ' + staart;
  }

  /* De AI mag het mooier zeggen, en verder niets. Faalt hij, dan staat de
     eigen zin er nog -- daarom wordt die altijd eerst gezet. */
  async function verwoord(p) {
    if (!anthropic) return p.tekst;
    try {
      const r = await anthropic.messages.create({
        model: 'claude-sonnet-5', max_tokens: 320,
        system: 'U bent de operator van RTG Command. Schrijf de aangeleverde MEETUITSLAG in maximaal vier zakelijke Nederlandse zinnen, u-vorm, zonder opsmuk. Voeg NIETS toe wat er niet staat: geen oorzaken, aantallen, partners of merken die niet in de uitslag voorkomen. Beloof nooit dat u iets zult doen; het besluit ligt bij de medewerker.',
        messages: [{ role: 'user', content: 'Vraag: "' + p.vraag + '"\nMeetuitslag:\n' +
          JSON.stringify(p.delen.map(d => ({ wat: d.naam, totaal: d.totaal, oorzaakVeld: d.oorzaakVeld,
            oorzaken: d.oorzaken, veilig: d.veilig, uitzonderingen: d.mens + d.hulp })), null, 1) }]
      });
      const t = (r.content || []).filter(c => c.type === 'text').map(c => c.text).join(' ').trim();
      return t.length > 20 ? t : p.tekst;
    } catch (e) { return p.tekst; }
  }

  return { tekst, verwoord };
};
