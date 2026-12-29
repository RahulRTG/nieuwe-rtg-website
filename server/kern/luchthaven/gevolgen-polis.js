/* Wat zegt de verzekeraar over deze wijziging? Een regel in het overzicht van
   gevolgen (./gevolgen), met alleen zijn eigen antwoord (kern/reispolis). RTG
   beslist nooit over de dekking: kennen we het antwoord niet, dan staat dat er.

   DE POLIS HOORT BIJ DE DAG VAN DE HEENREIS (`reisdag`), ook als de terugreis
   verandert: zo zoekt kern/reispolis hem ook als het lid een vraag stuurt.

   ALLEEN "KLOPT" ALS HET LID NIETS ZELF BETAALT. Betaalt hij iets, of kennen we
   een deel van de kosten niet, dan hoort de regel bij "kijk dit na", met de
   woorden van de verzekeraar erbij. */
'use strict';

const geld = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
const POST = { rit: 'uw vervoer', verblijf: 'een andere kamer' };

/* `w` is de wijziging zoals ./gevolgen haar kent; `kosten` is wat het verzetten
   van de ritten nu kost en wat elke andere kamer scheelt, of null als dat niet
   te lezen was. */
module.exports = ({ polisVan }) => function verzekering(key, w, kosten) {
  const { orderId, versie, oud, nieuw, verschil } = w;
  const rij = { soort: 'verzekering', titel: 'Uw reisverzekering', van: null, tijd: null, link: null, uitkomst: 'nakijken' };
  let p = null, kapot = false; try { p = polisVan().voorReis(key, { orderId, versie, vluchtId: nieuw && nieuw.id, datum: w.reisdag || oud.datum, verschil, rit: kosten.rit, kamers: kosten.kamers }); } catch (e) { kapot = true; }
  if (!p) return Object.assign(rij, { uitleg: kapot ? 'We konden uw reisverzekering nu niet lezen. Vraag het uw verzekeraar.'
    : 'RTG kent uw reisverzekering niet. Vraag uw verzekeraar of de wijziging gedekt is.' });
  Object.assign(rij, { titel: 'Reisverzekering bij ' + p.verzekeraar, polis: { stand: p.stand } });
  if (p.veranderd) return Object.assign(rij, { uitleg: 'De prijs is veranderd sinds uw vraag. Vraag het opnieuw.' });
  if (p.onleesbaar.length) return Object.assign(rij, { uitleg: 'We konden de kosten van ' + p.onleesbaar.map(k => POST[k]).join(' en ') + ' nu niet lezen. Daarom weten we niet of het antwoord van uw verzekeraar nog klopt.' });
  const u = p.uitkomst;
  if (!u) return Object.assign(rij, { uitleg: p.stand === 'open' ? 'Uw vraag ligt bij de verzekeraar. Wacht liever op het antwoord voordat u akkoord geeft.'
    : p.stand === 'antwoord' || !nieuw ? 'Over deze keuze heeft uw verzekeraar niets gezegd. Bel hem om het te vragen.' : 'U kunt vooraf vragen wat er gedekt is.' });
  const klaar = !u.zelf && !u.onbekend.length;
  return Object.assign(rij, { uitkomst: klaar ? 'klopt' : 'nakijken', uitleg: 'Extra kosten ' + geld(u.totaal) + '. De verzekeraar zegt ' + geld(u.vergoed) + ' toe; u betaalt zelf ' + geld(u.zelf) + '.' +
    (u.verblijf ? ' Van de extra kosten is ' + geld(u.verblijf) + ' voor een andere kamer. Dat geldt alleen als u die kamer aanzet.' : '') +
    (u.onbekend.length ? ' Onbekend en niet meegeteld: de kosten van ' + u.onbekend.map(k => POST[k]).join(' en ') + '.' : '') +
    (u.vergoed && u.rechtstreeks ? ' Hij wil de zaken rechtstreeks betalen.' : '') + (klaar ? '' : ' De verzekeraar schrijft: ' + u.toelichting) });
};
