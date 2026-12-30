/* WAAR EEN MELDING NAARTOE LEIDT. Een melding openen bracht een lid altijd naar
   het beginscherm; de bestelling, het gesprek of het verzoek waar hij over ging
   moest hij zelf zoeken.

   EEN REKENREGEL EN GEEN TWEEDE OPSLAG. De schrijver mag zelf een `link` meegeven
   (hij weet welke zaak het is); doet hij dat niet, dan volgt het scherm uit de
   scope die de melding toch al draagt. Dat gebeurt bij het lezen en bezorgen, dus
   ook meldingen van gisteren leiden ergens heen.

   ALLEEN INTERNE PADEN. `veiligPad` is de grens: een schermbestand onder /apps/,
   zonder host, zonder `..`. Alles daarbuiten is geen link. public/sw.js en
   public/shared/realtime.js toetsen hetzelfde nog eens aan hun kant.

   Weten we het niet, dan is het antwoord null en blijft de melding gewone tekst:
   liever geen link dan een verkeerde. Bij zorg en Rahul is het doel alleen het
   scherm, nooit wat er staat (lib/meldingsprojectie.js). */
'use strict';

const PAD = /^\/apps\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.html(?:\?[A-Za-z0-9_=&%.-]*)?(?:#[A-Za-z0-9_=&%.\/-]*)?$/;
const veiligPad = p => (typeof p === 'string' && p.length <= 200 && PAD.test(p) ? p : null);

const app = tab => '/apps/app.html#tab=' + tab;
/* Per scope het scherm van een lid. Tabbladen: 'terplaatse' draagt de lijsten
   #myOrders en #afsprakenList, 'betalen' de openstaande delen. */
const LID = {
  orders: app('terplaatse'), events: app('terplaatse'), live: app('terplaatse'),
  contract: app('terplaatse'), wachtlijst: app('terplaatse'), gchat: app('terplaatse'),
  pay: '/apps/pay.html', facturen: app('betalen'), splitsen: app('betalen'), prijsgarantie: app('terplaatse'),
  assets: app('assets'), privacy: app('reizen'), care: app('zorg'), fluister: app('ai'), chat: app('ai'),
  ontmoeting: app('salon'), salon: '/apps/salon.html', pulse: '/apps/pulse.html', media: '/apps/media.html',
  clips: '/apps/clips.html', theater: '/apps/theater.html', podium: '/apps/podium.html', vonk: '/apps/vonk.html',
  mobiliteit: '/apps/ov.html', ov: '/apps/ov.html', vluchten: '/apps/vluchten.html', wbw: '/apps/geld.html#wbw',
  lifestyle: '/apps/lifestyle.html#zaken', apply: app('salon'), vertegenwoordiging: '/apps/vertegenwoordiging.html',
  veiligheid: '/apps/veilig.html', democratie: '/apps/foundation/kwesties.html', mall: '/apps/mijnmall.html#aanvragen'
};
// binnen `orders` woont een kamer, een tafel en een reis op een eigen scherm
const LID_ICOON = { hotel: '/apps/hotels.html', sleutel: '/apps/hotels.html', table: '/apps/foodcourt.html', reisboek: '/apps/reisbureau.html' };
/* Schrijvers zonder scope, of met een gedeelde: hun vaste titel zegt welk scherm. */
const LID_TITEL = [
  [/^Melding vervallen$/, null], // van wie weg is (kern/vergeten/ledenbel.js): er is geen onderwerp meer
  [/^Rendez-vous/, '/apps/rendezvous.html'], [/^(Vonk$|Een vonk!|U koos hetzelfde|Tafel aangevraagd)/, '/apps/vonk.html'],
  [/^Genootschap/, '/apps/genootschap.html'], [/^De Salon/, '/apps/salon.html'], [/^Pulse/, '/apps/pulse.html'],
  [/^M\u00e9tier/, '/apps/geld.html#metier'], [/^Klankwerk/, '/apps/klankwerk.html'],
  [/^Ledenprijsgarantie/, app('terplaatse')], [/^(Identiteit geverifieerd|Verificatie afgewezen)/, '/apps/verificatie.html']
];

function doelVan(note) {
  if (!note || typeof note !== 'object') return null;
  if (veiligPad(note.link)) return note.link;
  const titel = String(note.title || '');
  for (const [re, pad] of LID_TITEL) if (re.test(titel)) return pad;
  if (note.scope === 'orders' && LID_ICOON[note.icon]) return LID_ICOON[note.icon];
  return (Object.prototype.hasOwnProperty.call(LID, note.scope) && LID[note.scope]) || null;
}

/* DE KANT VAN DE ZAAK: tabbladen van de werkplek (public/apps/leverancier). Haar
   meldingen dragen geen scope maar wel een vast icoon of een beperking. */
const werk = tab => '/apps/leverancier.html#tab=' + tab;
const ZAAK_ICOON = { table: werk('tafels'), hotel: werk('rooms'), agenda: werk('klussen'), berichten: werk('gchat'),
  rekening: werk('facturen'), logistiek: werk('orders'), pas: werk('paspoort'), slot: werk('paspoort'),
  ticket: werk('tickets'), bar: werk('tafels'), ster: werk('reviews'), '\u2b50': werk('reviews'), werk: werk('team'), zorg: werk('team'),
  parasol: werk('team'), rechterhand: '/apps/leverancier-aanvragen.html' };
const ZAAK_OVER = { reservering: werk('tafels'), klus: werk('klussen') };
const ZAAK_TITEL = [[/^Bestelling |^Nieuwe bestelling/, werk('orders')], [/^Rit /, werk('rides')], [/^Voorraad laag/, werk('voorraad')],
  [/^(Bezichtiging|Nieuw bod|Keyless)/, werk('vastgoed')], [/samenwerking|^Synergie|gekozen!|oproep/i, werk('samenwerking')],
  [/^(Proefrit|Koop)/, werk('verkoop')], [/^Paskamer|^Toegevoegd aan verlanglijst/, werk('retail')], [/^Contract /, werk('contract')],
  [/^(Deur geopend|Security)/, werk('doors')], [/bezorging/i, werk('bezorg')]];

function doelVoorZaak(note) {
  if (!note || typeof note !== 'object') return null;
  if (veiligPad(note.link)) return note.link;
  if (note.over && ZAAK_OVER[note.over.soort]) return ZAAK_OVER[note.over.soort];
  if (note.beperkt === 'werving') return werk('team');
  const titel = String(note.title || '');
  for (const [re, pad] of ZAAK_TITEL) if (re.test(titel)) return pad;
  return (Object.prototype.hasOwnProperty.call(ZAAK_ICOON, note.icon) && ZAAK_ICOON[note.icon]) || null;
}

/* De melding zoals een scherm hem krijgt: dezelfde, met een geldige link of zonder. */
function met(reken) {
  return note => {
    if (!note || typeof note !== 'object') return note;
    const link = reken(note);
    if (link === (note.link || null)) return note;
    const uit = Object.assign({}, note);
    if (link) uit.link = link; else delete uit.link;
    return uit;
  };
}

module.exports = { veiligPad, doelVan, doelVoorZaak, metDoel: met(doelVan), metDoelZaak: met(doelVoorZaak), LID, LID_ICOON, ZAAK_ICOON };
