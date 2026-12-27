/* De uitgang `rtmail` bij een voorstel van een draaiboek (kern/marketing/draaiboeken.js).
   Deel van ./marketing-uitgangen.js.

   De goedkeuring van de manager IS hier het verzenden, aan precies de aangemelde leden
   die de balie op dat moment telde (`aanroep.ontvangers`), met de vaste afmeldregel
   eronder. Blijft er niemand over, dan gaat er niets weg. De reden zegt dan alleen dat:
   wie de regel en haar eigen klantenboek kent, leest in elke uitleg erbij een naam.

   HET AANTAL (MARKETING.md par. 3.3). Vallen er te weinig klanten binnen de regel of juist
   erbuiten, dan mag de zaak het aantal niet zien. Of dat zo is, wordt hier vastgesteld, op
   het moment van versturen en met hetzelfde klantenboek als de telling vooraf (tot en met
   gisteren), en reist mee met de mailing: op elk bericht, bij de kliks en op het voorstel.
   Wie later leest, hoeft de regel dus niet meer te kennen.

   DE NIEUWSBRIEF heeft een rem van zeven dagen, samen met de PR-kamer
   (kern/marketing/nieuwsbrief.js). Hier wordt hij opnieuw gevraagd: sinds het klaarzetten kan
   er daar een brief zijn verstuurd. En hier begint hij te lopen, maar alleen als er een
   brief weg is. */
'use strict';
const { AFMELDREGEL, aantalDicht, gisteren } = require('../../kern/marketing/draaiboeken');
const klein = require('../../kern/kleinaantal');
const nieuwsbrief = require('../../kern/marketing/nieuwsbrief');

module.exports = ({ zaakKanalen, mailDelen, db, save }) => (code, v, aanroep) => {
  const codenamen = (aanroep && Array.isArray(aanroep.ontvangers)) ? aanroep.ontvangers : [];
  if (!codenamen.length) return { error: 'er is op dit moment niemand om deze mail aan te sturen; er is niets verstuurd' };
  const brieven = v.regel.draaiboek === 'nieuwsbrief' ? nieuwsbrief({ db, save }) : null;
  const rem = brieven && brieven.rem(code);
  if (rem) return { error: rem.error };
  const dicht = aantalDicht(v.regel, zaakKanalen.klanten && zaakKanalen.klanten(code, gisteren())), delen = mailDelen(v.concept);
  const r = zaakKanalen.zaakpost(code, { onderwerp: delen.onderwerp, tekst: delen.tekst + '\n\n-- \n' + AFMELDREGEL, codenamen, ref: v.id, aantalDicht: dicht });
  if (r.error) return { error: r.error };
  if (!r.bezorgd) return { error: 'geen enkel bericht kon worden bezorgd' };
  if (brieven) brieven.verstuurd(code, { onderwerp: delen.onderwerp, aantal: r.bezorgd, door: (aanroep.actor && aanroep.actor.name) || null });
  return { ok: true, uitkomst: 'verstuurd via RTMAIL aan ' + klein.mailing(r.bezorgd, dicht).tekst,
    verwijzing: { soort: 'zaakpost', bezorgd: r.bezorgd, dicht } };
};
