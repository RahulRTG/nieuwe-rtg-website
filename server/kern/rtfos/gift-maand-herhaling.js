/* Foundation OS, deel "gift-maand-herhaling": hetzelfde verzoek nog eens
   (./gift-maand.js). Een dubbeltik tekent geen tweede machtiging, en nog eens op
   stoppen drukken na een weggevallen verbinding is gelukt en geen foutmelding.

   DE SLEUTEL STAAT OP DE AFSPRAAK en niet in een aparte bewaarlaag: die zou het
   antwoord kopieren, met de naam op de rekening erin, en die kopie overleeft het
   wissen van een account (vergeet() in ./gift-maand.js). */
'use strict';

module.exports = (ctx, { lijst, beeld, niet }) => {
  const { naarCenten } = ctx;
  const eerder = (ik, veld, sleutel) =>
    (sleutel && lijst().find(a => a.codenaam === ik && a[veld] === sleutel)) || null;

  /* null als dit een nieuw verzoek is. De sleutel hoort bij bedrag en stad. */
  function gezet(ik, b, sleutel) {
    const a = eerder(ik, 'idem', sleutel);
    if (!a) return null;
    if (a.centen !== naarCenten(b.euro) || a.stad !== b.stad)
      return { status: 409, error: 'Deze herhaalsleutel hoort bij een andere maandgift.' };
    return Object.assign({ ok: true, herhaald: true, maandgift: beeld(a), vervangen: null },
      a.weg === 'machtiging' ? niet : {},
      { zegt: [a.actief ? 'Deze maandgift stond al vast.' : 'Deze maandgift loopt niet meer.'] });
  }

  /* Gaat VOOR het zoeken naar een lopende afspraak: een late tweede keer mag
     nooit een nieuwere maandgift stoppen. */
  function gestopt(ik, sleutel) {
    const a = eerder(ik, 'stopIdem', sleutel);
    return a && { ok: true, herhaald: true, maandgift: beeld(a), zegt: ['Deze maandgift was al gestopt.'] };
  }

  return { gezet, gestopt };
};
