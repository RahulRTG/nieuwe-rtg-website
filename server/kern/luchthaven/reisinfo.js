/* REISINFORMATIE: zes vragen die een reiziger op een reisdag heeft, met per
   antwoord hoe zeker het is, waar het vandaan komt en van wanneer het is
   (docs/luchtvaart-systeem.md, module Passenger Journey).

   DRIE STANDEN EN GEEN VIERDE. `zeker` is alleen wat een RTG-bron zelf heeft
   vastgelegd, `verwachting` is een uitkomst die nog kan schuiven, en
   `onbekend` is een echt antwoord: "weten we nog niet", met wat u dan wel kunt
   doen. Een bron die achterloopt wordt onbekend en niet stilletjes herhaald:
   staat een vlucht na zijn vertrektijd nog op "gepland", dan weet het bord het
   niet meer, en dan zegt dit scherm dat ook.

   Leest alleen en bezit niets. Er is geen externe luchtvaartbron: dit gaat
   over vluchten van de eigen luchthaven, en dat staat in het antwoord. */
'use strict';

const klok = require('../../lib/klok');
const tz = require('../tijdzone');
const { opTijd, rechten, BORD, nl } = require('./reisinfo-overstap');
const ACHTER_MS = 30 * 60 * 1000;

/* De vertrektijd als moment. `vlucht.tijd` is een klokuur waar de vertraging
   al in zit en verspringt over middernacht zonder nieuwe datum; daarom eerst
   terug naar het geplande uur en dan de minuten erbij. */
function vertrek(v) {
  const [u, m] = v.tijd.split(':').map(Number);
  const extra = v.vertraging ? v.vertraging.minuten : 0;
  const gepland = (((u * 60 + m - extra) % 1440) + 1440) % 1440;
  const zone = v.zone || undefined, moment = tz.moment(v.datum, gepland + extra, zone);
  return { gepland: tz.hhmmIn(tz.moment(v.datum, gepland, zone), zone), nu: tz.hhmmIn(moment, zone),
    datum: tz.datumIn(moment, zone), moment, extra };
}

/* Puur: alle invoer komt binnen, zodat een toets elk geval kan narekenen. */
function antwoorden({ b, v, security, wijzer, paspoortTot, alternatieven, moment, overstap, voor }) {
  const at = new Date(moment).toISOString(), t = vertrek(v);
  const a = (id, vraag, stand, antwoord, bron, doe) => ({ id, vraag, stand, antwoord, bron, doe: doe || '', at });
  const elders = v.soort === 'elders' || v.soort === 'aankomst', van = elders && v.verkoop && v.verkoop.vertrek ? v.verkoop.vertrek.plaats : null;
  const ov = v.wijze && v.wijze !== 'vlucht';
  const weg = v.status === 'geannuleerd', vertrokken = v.status === 'vertrokken';
  const achter = !weg && !vertrokken && moment - t.moment.getTime() > ACHTER_MS;
  const uit = [];

  if (paspoortTot && paspoortTot < t.datum)
    uit.push(a('mee', 'Mag ik mee?', 'zeker', 'Uw paspoort is op de vertrekdag verlopen (geldig tot ' + nl(paspoortTot) + ').',
      'De vervaldatum die u zelf invulde', 'Regel een nieuw paspoort en pas de datum in RTG aan.'));
  else if (wijzer && wijzer.ok)
    uit.push(a('mee', 'Mag ik mee?', 'verwachting', wijzer.naam + ': ' + wijzer.visum.tekst + '. ' +
      (paspoortTot ? 'Uw paspoort is geldig tot ' + nl(paspoortTot) + '.' : 'De geldigheid van uw paspoort kennen we niet.'),
    'Reiswijzer van RTG, een indicatie voor een Nederlands paspoort', 'Controleer de regels bij de overheid van uw bestemming. De airline beslist bij het inchecken.'));
  else uit.push(a('mee', 'Mag ik mee?', 'onbekend', 'Dat weten we nog niet: voor ' + v.bestemming + ' kennen we de regels niet.', 'Geen bron', 'Vraag het de airline of het reisbureau.'));

  const vraag = ov ? 'Waar is mijn ' + v.wijze + '?' : 'Waar is mijn vlucht?';
  if (weg) uit.push(a('vlucht', vraag, 'zeker', v.nummer + ' gaat niet door.', BORD, 'Kijk hieronder wat u nu kunt doen.'));
  /* Hij vertrekt niet van ons eigen veld: dan hebben we alleen de dienstregeling. */
  else if (elders) uit.push(a('vlucht', vraag, moment > t.moment.getTime() && v.soort === 'elders' ? 'onbekend' : 'verwachting',
    v.nummer + (v.soort === 'aankomst' ? ' landt volgens ons bord om ' + t.nu + ' op ' + nl(t.datum) + '.' : ' vertrekt volgens de dienstregeling om ' + t.nu + ' op ' + nl(t.datum) + (van ? ' uit ' + van : '') + (v.zone ? ', plaatselijke tijd.' : ', Nederlandse tijd.')),
    v.soort === 'aankomst' ? BORD : 'De opgave van de vervoerder, niet live', 'U checkt in bij de vervoerder zelf. Kijk ter plaatse op het bord.'));
  else if (vertrokken) uit.push(a('vlucht', vraag, 'zeker', v.nummer + ' is vertrokken. Waar het toestel nu is, weten we niet.', BORD));
  else if (achter) uit.push(a('vlucht', vraag, 'onbekend', 'Dat weten we nog niet: de vertrektijd van ' + t.nu + ' is voorbij, maar het bord is niet bijgewerkt.', BORD, 'Kijk op de borden in de hal of vraag het bij gate ' + v.gate + '.'));
  else uit.push(a('vlucht', vraag, 'verwachting', v.nummer + ' vertrekt naar verwachting om ' + t.nu + ' op ' + nl(t.datum) + ' van gate ' + v.gate + '.' +
    (t.extra ? ' Gepland was ' + t.gepland + '; ' + t.extra + ' minuten later door: ' + v.vertraging.reden + '.' : ''), BORD,
  v.status === 'boarding' ? 'Ga nu naar gate ' + v.gate + '.' : b.status === 'ingecheckt' ? '' : v.status === 'inchecken' ? 'U kunt nu inchecken.' : 'Inchecken is nog niet open.'));

  const k = b.koffers || [], KOFFER = { ingecheckt: 'ingeleverd', gesorteerd: 'gesorteerd', geladen: 'in het vliegtuig geladen', 'op-band': 'op de band', opgehaald: 'opgehaald', vermist: 'als vermist gemeld' };
  if (!k.length) uit.push(elders
    ? a('koffer', 'Waar is mijn koffer?', 'onbekend', 'Dat weten we niet: ' + (ov ? 'in een ' + v.wijze + ' houdt u uw bagage meestal zelf bij u.' : 'uw koffer gaat niet door onze bagagekelder.'), 'Geen bron', 'Vraag het de vervoerder.')
    : a('koffer', 'Waar is mijn koffer?', b.status === 'ingecheckt' ? 'zeker' : 'onbekend',
      b.status === 'ingecheckt' ? 'U heeft geen koffer ingeleverd.' : 'Dat weten we pas na het inchecken.', 'Bagagekelder van RTG Airport'));
  else uit.push(a('koffer', 'Waar is mijn koffer?', 'zeker', k.map(x => x.tag + ': laatst ' + (KOFFER[x.status] || x.status) + (x.band ? ', band ' + x.band : '')).join('. ') + '.',
    'Bagagekelder van RTG Airport, laatste melding', k.some(x => x.status === 'vermist') ? 'Meld u bij de bagagebalie en houd uw kofferlabel bij de hand.' : ''));

  uit.push(opTijd({ a, t, weg, vertrokken, elders, security, overstap, voor }));
  uit.push(rechten({ a, v, t, weg, voor }));

  const mist = !!((voor && voor.teKort) || (overstap && overstap.teKort));
  uit.push((weg || mist) && alternatieven && alternatieven.length
    ? a('hulp', 'Wie helpt mij?', 'zeker', 'U kunt zelf omboeken naar ' + alternatieven.map(x => x.nieuw || x).map(x => x.nummer + ' op ' + nl(x.datum) + ' om ' + x.tijd).join(', of ') + '.', BORD, 'Kies hieronder bij uw order een andere vlucht.')
    : a('hulp', 'Wie helpt mij?', 'zeker', weg || mist ? 'We zien nu geen andere vlucht waar u op past. De balie van de airline helpt u verder.' : (ov ? 'Op het station of in de haven helpt de vervoerder.' : 'Op de luchthaven helpt de balie van de airline.') + ' Vragen over uw hele reis kunt u aan het reisbureau stellen.', 'RTG'));
  return uit;
}

module.exports = (ctx) => {
  const { boardingPass, vind, L, publiek, reiswijzerVan, paspoortTotVan } = ctx;
  const probeer = fn => { try { return fn(); } catch (e) { return null; } };
  async function reisinfo(key, boekingId, orders) {
    const mijn = await boardingPass.mijnVeilig(key);
    const b = mijn.boekingen.find(x => x.id === String(boekingId || ''));
    if (!b) return { status: 404, error: 'Boeking niet gevonden.' };
    const v = vind(b.vluchtId);
    const order = (orders || []).find(o => o.reizigers.some(r => r.boekingen.includes(b.id)));
    const vb = order && [order.heen, order.terug].find(x => x && x.delen.some(d => d.id === v.id)), plek = vb ? vb.delen.findIndex(d => d.id === v.id) : -1, na = vb && vb.delen[plek + 1];
    return { ok: true, boekingId: b.id, vlucht: publiek(v), grens: 'Actuele informatie hebben we alleen van RTG Airport. Er is geen externe vluchtbron aangesloten.',
      antwoorden: antwoorden({ b, v, security: L().security, wijzer: probeer(() => reiswijzerVan(v.bestemming)),
        paspoortTot: probeer(() => paspoortTotVan(key)), alternatieven: order ? (vb === order.terug ? order.terugAlternatieven : order.alternatieven) : [], overstap: na && na.overstap, voor: vb && vb.delen[plek].overstap, moment: klok.nu() }) };
  }
  return { reisinfo };
};
module.exports.antwoorden = antwoorden;
module.exports.vertrek = vertrek;
