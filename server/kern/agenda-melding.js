/* Berichten over een gedeelde afspraak: uitgenodigd, gewijzigd, vervallen, en het
   antwoord terug naar de organisator.

   BEWAARD EN LIVE. Het live signaal (sse) ververst een scherm dat openstaat; wie de
   app dicht had, hoorde vroeger niets. De afspraak ligt al vast als dit loopt: een
   bericht dat niet lukt maakt de handeling niet ongedaan (notify.vast). Alleen
   codenamen, zoals overal in de agenda. */
'use strict';
module.exports = ({ notify, sseToCustomer }) => {
  const dag = (d) => String(d || '').split('-').reverse().join('-');
  const wanneer = (i) => dag(i.datum) + (i.tijd ? ' om ' + i.tijd : '');
  const TEKST = {
    uitnodiging: (b) => ['Uitnodiging: ' + b.titel, b.van + ' nodigt u uit op ' + wanneer(b) + '. Zeg ja of nee in uw agenda.'],
    verplaatst: (b) => ['Verplaatst: ' + b.titel, 'De nieuwe tijd is ' + wanneer(b) + '. Kunt u dan ook? Zeg opnieuw ja of nee in uw agenda.'],
    gewijzigd: (b) => ['Gewijzigd: ' + b.titel, 'De afspraak van ' + wanneer(b) + ' is aangepast.'],
    vervallen: (b) => ['Vervallen: ' + b.titel, 'De afspraak van ' + wanneer(b) + ' gaat niet door.'],
    antwoord: (b) => [b.codenaam + (b.ja ? ' komt' : ' komt niet'), b.titel + ', ' + wanneer(b) + '.']
  };
  /* lijst: [[ledensleutel, bericht], ...]; `kind` kiest de tekst. */
  return async function meldAgenda(lijst) {
    for (const [key, b] of lijst) { try { sseToCustomer(key, 'agenda', b); } catch (e) { /* geen open scherm */ } }
    if (!notify || !notify.vast) return;
    try {
      await notify.vast(lijst.filter(([, b]) => TEKST[b.kind]).map(([key, b]) => {
        const [title, body] = TEKST[b.kind](b);
        return [key, { icon: 'agenda', title, body }];
      }));
    } catch (e) { console.error('[agenda] bericht niet bewaard:', e.message); }
  };
};
