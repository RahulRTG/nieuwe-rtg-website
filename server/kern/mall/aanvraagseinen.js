'use strict';
/* WIE AAN ZET IS, HOORT HET. Een aanvraag, een reactie, een keuze en een afronding
   stonden alleen in een lijst die iemand zelf moest openen. Hier gaan de opgeslagen
   meldingen uit, pas nadat de handeling vastligt: een melding die mislukt draait de
   handeling niet terug. Een herhaalde opdracht komt hier niet langs (`gedaan`).

   Het verloop hoort er ook bij: drie dagen voor het einde hoort het lid het, en bij
   het einde nog eens. Loopt mee in de uurronde van het huis, geen eigen klok. */
const levensloop = require('./aanvraag-acties');
const huisklok = require('../../lib/klok').nu;
const VOORAF_DAGEN = 3, MAX_ZAKEN = 50, DAG = 86400000;

const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const dagVan = at => { const [, m, d] = new Date(at).toLocaleDateString('sv', { timeZone: 'Europe/Amsterdam' }).split('-').map(Number); return d + ' ' + MAANDEN[m - 1]; };

module.exports = (ctx, api) => {
  /* De eigen woorden van het lid gaan NIET mee in een melding: een vraag kan over zijn
     gezondheid of gezin gaan, en een melding staat op een balie en een slotscherm. */
  const kort = a => 'de aanvraag van ' + dagVan(a.bij || a.at) + ((a.plek && a.plek.stad) ? ' (' + a.plek.stad + ')' : '');
  const passend = a => api.passend(a).filter(s => !(ctx.verborgen && ctx.verborgen(s)));

  async function stuur(leden, dezeZaken) {
    try {
      if (leden.length && ctx.notify && ctx.notify.vast) await ctx.notify.vast(leden);
      if (dezeZaken.length && ctx.notifySupplier && ctx.notifySupplier.vast) await ctx.notifySupplier.vast(dezeZaken);
    } catch (e) { console.warn('[mall-aanvraag] de handeling staat vast, de melding niet:', (e && e.message) || e); }
  }
  const lidpost = (a, title, body) => (a.key ? [[a.key, { icon: 'store', title, body, scope: 'orders' }]] : []);
  const zaakpost = (code, title, body) => [[code, { icon: 'store', title, body }]];

  function berichten(naam, args, a) {
    if (naam === 'plaats') return [[], passend(a).slice(0, MAX_ZAKEN).flatMap(s => zaakpost(s.code, 'Nieuwe vraag in de Mall', a.codename + ' zet een vraag uit in uw vak' + ((a.plek && a.plek.stad) ? ' (' + a.plek.stad + ')' : '') + '. Reageer als u dit kunt leveren.'))];
    const actie = args[2];
    if (naam === 'zaakActie') {
      const zaak = args[0].name;
      return [({
        reageer: lidpost(a, 'Reactie op uw aanvraag', zaak + ' reageerde op ' + kort(a) + '. Bekijk en kies in Mijn Mall.'),
        aanvaard: lidpost(a, zaak, zaak + ' neemt ' + kort(a) + ' in behandeling.'),
        afronden: lidpost(a, zaak, 'Er staat een antwoord bij ' + kort(a) + '. U leest het in Mijn Mall.'),
        teruggeven: lidpost(a, zaak, 'De zaak kan ' + kort(a) + ' niet uitvoeren. Zij staat weer open voor andere zaken.')
      })[actie] || [], []];
    }
    const gekozen = levensloop.eigenaar(a);
    if (actie === 'kies') return [[], (a.reacties || []).filter(r => !r.ingetrokken).flatMap(r => r === gekozen
      ? zaakpost(r.code, 'U bent gekozen', a.codename + ' koos u voor ' + kort(a) + '. Neem de aanvraag in behandeling of geef haar terug.')
      : zaakpost(r.code, 'Een andere zaak is gekozen', a.codename + ' koos voor ' + kort(a) + ' een andere zaak.'))];
    if (['sluit', 'wijzig', 'heropen'].includes(actie)) {
      const wat = { sluit: 'is ingetrokken.', wijzig: 'is gewijzigd; reageer opnieuw als u dit kunt leveren.', heropen: 'staat weer open; reageer opnieuw als u dit kunt leveren.' }[actie];
      return [[], (a.reacties || []).filter(r => actie !== 'sluit' || !r.ingetrokken).slice(0, MAX_ZAKEN).flatMap(r => zaakpost(r.code, 'Aanvraag in de Mall', a.codename + ': ' + kort(a) + ' ' + wat))];
    }
    return [[], []];
  }

  /* Na de vastlegging. Zonder meldingsweg (een losse proef) blijft het antwoord wat
     het was, en synchroon. Anders wacht het antwoord op de vastgelegde melding. */
  function na(naam, args, r) {
    if (!r || !r.gedaan) return r;
    const { gedaan, ...uit } = r;
    if (!ctx.notify || !ctx.notifySupplier) return uit;
    const a = api.rijen().find(x => x.id === gedaan);
    const [leden, dezeZaken] = a ? berichten(naam, args, a) : [[], []];
    return stuur(leden, dezeZaken).then(() => uit);
  }

  /* Voor het kantoor: open vragen zonder reactie, oudste eerst, met hoeveel zaken
     er passen. Nul passende zaken betekent dat er niemand is om op te wachten. */
  function kantoorbeeld() {
    return api.onbeantwoord().slice().sort((x, y) => String(x.at).localeCompare(String(y.at))).slice(0, 100).map(a => ({
      id: a.id, wat: a.wat, codenaam: a.codename, plek: a.plek && a.plek.stad, verdieping: a.verdieping, at: a.at,
      dagen: Math.max(0, Math.floor((huisklok() - Date.parse(a.at)) / DAG)), passendeZaken: passend(a).length }));
  }

  function verloopAanvragen(tijd) {
    let n = 0;
    for (const a of api.rijen()) {
      if (!a || a.status !== 'open' || !a.key) continue;
      const over = Date.parse(a.at) + levensloop.DAGEN_GELDIG * DAG - (tijd || huisklok());
      const fase = over <= 0 ? 'verlopen' : over <= VOORAF_DAGEN * DAG ? 'bijna' : null;
      if (!fase || (a.sein && a.sein.van === a.at && (a.sein.fase === fase || a.sein.fase === 'verlopen'))) continue;
      a.sein = { van: a.at, fase }; n++;
      if (ctx.notify) ctx.notify(a.key, { icon: 'store', scope: 'orders', title: fase === 'bijna' ? 'Uw aanvraag loopt bijna af' : 'Uw aanvraag is verlopen',
        body: kort(a).replace(/^d/, 'D') + (fase === 'bijna' ? ' loopt over ' + Math.max(1, Math.ceil(over / DAG)) + ' dag(en) af.' : ' is verlopen.') + ' In Mijn Mall kunt u haar ' + (fase === 'bijna' ? 'bekijken, wijzigen of intrekken.' : 'opnieuw openen.') });
    }
    if (n) ctx.save();
    return n;
  }
  return { na, kantoorbeeld, verloop: verloopAanvragen };
};
