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
const { opTijd, rechten, hulp, BORD, OPGAVE, BOEKING, nl } = require('./reisinfo-overstap');
const ACHTER_MS = 30 * 60 * 1000, LOOPT = ['gepland', 'inchecken', 'boarding', 'onderweg'];

/* De vertrektijd als moment. `vlucht.tijd` is een klokuur waar de vertraging
   al in zit en verspringt over middernacht zonder nieuwe datum; daarom eerst
   terug naar het geplande uur en dan de minuten erbij. Die minuten zijn echte
   minuten: in de nacht dat de klok verspringt telt de klok er een uur naast. */
function vertrek(v) {
  const w = v.vertraging || {}, extra = w.minuten || 0, oud = w.gepland || v.tijd;
  const zone = v.zone || undefined, plan = tz.moment(v.datum, (oud.slice(0, 2) * 60 + +oud.slice(3, 5) - (w.gepland ? 0 : extra % 1440) + 1440) % 1440, zone), moment = new Date(plan.getTime() + extra * 60000);
  return { gepland: tz.hhmmIn(plan, zone), nu: tz.hhmmIn(moment, zone), datum: tz.datumIn(moment, zone), moment, extra };
}

/* Loopt ons bord achter? Een reis elders staat er niet op en heeft geen bord. */
const achterOp = (v, moment) => v.soort !== 'elders' && LOOPT.includes(v.status) && moment - vertrek(v).moment.getTime() > ACHTER_MS;

/* Puur: alle invoer komt binnen, zodat een toets elk geval kan narekenen. `reis` is
   hoe de rest van de reis ervoor staat (./reisinfo-reis). */
function antwoorden({ b, v, security, wijzer, paspoortTot, moment, ...reis }) {
  const at = new Date(moment).toISOString(), t = vertrek(v);
  const a = (id, vraag, stand, antwoord, bron, doe) => ({ id, vraag, stand, antwoord, bron, doe: doe || '', at });
  const elders = v.soort === 'elders' || v.soort === 'aankomst', van = elders && v.verkoop && v.verkoop.vertrek ? v.verkoop.vertrek.plaats : null;
  const ov = v.wijze && v.wijze !== 'vlucht', rit = ov ? v.wijze : 'vlucht', bron = v.soort === 'elders' ? OPGAVE : BORD;
  const weg = v.status === 'geannuleerd', vertrokken = v.status === 'vertrokken', geland = ['geland', 'bagage-op-band', 'afgerond'].includes(v.status);
  const af = !weg && b.status === 'geannuleerd', ingecheckt = b.status === 'ingecheckt', achter = achterOp(v, moment), voorbij = v.soort === 'elders' && moment > t.moment.getTime();
  const later = t.extra ? ' Gepland was ' + t.gepland + '; ' + t.extra + ' minuten later door: ' + v.vertraging.reden + '.' : '';
  const klaar = weg ? 'Deze ' + rit + ' gaat niet door.' : af ? 'Deze boeking is geannuleerd.' : geland ? 'Deze vlucht is al geland.' : vertrokken ? 'Deze vlucht is vertrokken.' : '';
  const uit = [];

  if (paspoortTot && paspoortTot < t.datum)
    uit.push(a('mee', 'Mag ik mee?', 'zeker', 'Uw paspoort is op de vertrekdag verlopen (geldig tot ' + nl(paspoortTot) + ').',
      'De vervaldatum die u zelf invulde', 'Regel een nieuw paspoort en pas de datum in RTG aan.'));
  else if (klaar) uit.push(a('mee', 'Mag ik mee?', 'zeker', klaar, af ? BOEKING : bron));
  else if (wijzer && wijzer.ok)
    uit.push(a('mee', 'Mag ik mee?', 'verwachting', wijzer.naam + ': ' + wijzer.visum.tekst + '. ' +
      (paspoortTot ? 'Uw paspoort is geldig tot ' + nl(paspoortTot) + '.' : 'De geldigheid van uw paspoort kennen we niet.'),
    'Reiswijzer van RTG, een indicatie voor een Nederlands paspoort', 'Controleer de regels bij de overheid van uw bestemming. ' + (ov ? 'De vervoerder beslist of u mee mag.' : 'De airline beslist bij het inchecken.')));
  else uit.push(a('mee', 'Mag ik mee?', 'onbekend', 'Dat weten we nog niet: voor ' + v.bestemming + ' kennen we de regels niet.', 'Geen bron', 'Vraag het de ' + (ov ? 'vervoerder' : 'airline') + ' of het reisbureau.'));

  const vraag = 'Waar is mijn ' + rit + '?', zone = v.zone ? 'plaatselijke tijd' : 'Nederlandse tijd';
  if (weg) uit.push(a('vlucht', vraag, 'zeker', v.nummer + ' gaat niet door.', bron, 'Kijk hieronder wat u nu kunt doen.'));
  else if (geland) uit.push(a('vlucht', vraag, 'zeker', v.nummer + ' is geland.', BORD));
  else if (vertrokken) uit.push(a('vlucht', vraag, 'zeker', v.nummer + ' is vertrokken. Waar het toestel nu is, weten we niet.', BORD));
  else if (achter) uit.push(a('vlucht', vraag, 'onbekend', 'Dat weten we nog niet: de ' + (elders ? 'landingstijd' : 'vertrektijd') + ' van ' + t.nu + ' is voorbij, maar het bord is niet bijgewerkt.', BORD, 'Kijk op de borden in de hal' + (elders ? '.' : ' of vraag het bij gate ' + v.gate + '.')));
  /* Hij vertrekt niet van ons eigen veld: dan hebben we alleen de dienstregeling, en na die tijd niets meer. */
  else if (voorbij) uit.push(a('vlucht', vraag, 'onbekend', 'Dat weten we nog niet: de vertrektijd van ' + t.nu + ' (' + zone + ') is voorbij, en een live bron hebben we niet.', OPGAVE, 'Kijk ter plaatse op het bord of vraag het de vervoerder.'));
  else if (elders) uit.push(a('vlucht', vraag, 'verwachting', v.nummer + (v.soort === 'aankomst' ? ' landt volgens ons bord om ' + t.nu + ' op ' + nl(t.datum) + '.'
    : ' vertrekt ' + (t.extra ? 'naar verwachting' : 'volgens de dienstregeling') + ' om ' + t.nu + ' op ' + nl(t.datum) + (van ? ' uit ' + van : '') + ', ' + zone + '.') + later + (reis.gaat ? ' Vertrek' + (van ? ' uit ' + van : '') + ': ' + reis.gaat.tijd + ' op ' + nl(reis.gaat.datum) + (reis.gaat.nlTijd ? ', Nederlandse tijd.' : ', plaatselijke tijd.') : ''), bron, af ? '' : 'U checkt in bij de vervoerder zelf. Kijk ter plaatse op het bord.'));
  else uit.push(a('vlucht', vraag, 'verwachting', v.nummer + ' vertrekt naar verwachting om ' + t.nu + ' op ' + nl(t.datum) + ' van gate ' + v.gate + '.' + later, BORD,
    af ? '' : v.status === 'boarding' ? (ingecheckt ? 'Ga nu naar gate ' + v.gate + '.' : 'Het inchecken is gesloten. Ga naar de balie van de airline.') : ingecheckt ? '' : v.status === 'inchecken' ? 'U kunt nu inchecken.' : 'Inchecken is nog niet open.'));

  const k = b.koffers || [], KOFFER = { ingecheckt: 'ingeleverd', gesorteerd: 'gesorteerd', geladen: 'in het vliegtuig geladen', 'op-band': 'op de band', opgehaald: 'opgehaald', vermist: 'als vermist gemeld' };
  /* Een aankomst gaat niet door onze kelder, maar krijgt na de landing wel een band van ons. */
  const zonder = klaar || ingecheckt || v.status === 'boarding', opBand = v.soort === 'aankomst' && !weg && !af && (!geland || v.band);
  if (!k.length && opBand) uit.push(a('koffer', 'Waar is mijn koffer?', !geland ? 'onbekend' : v.status === 'geland' ? 'verwachting' : 'zeker',
    geland ? 'De koffers van deze vlucht ' + (v.status === 'afgerond' ? 'kwamen' : 'komen') + ' op band ' + v.band + '.' : 'Dat weten we pas na de landing. Dan noemt het bord de bagageband.', BORD,
    reis.overstap && reis.overstap.bagage === 'door' ? 'Stapt u over, dan gaat uw koffer meestal door. Controleer het label.' : v.status === 'afgerond' ? 'Heeft u uw koffer niet, meld u dan bij de bagagebalie.' : ''));
  else if (!k.length) uit.push(elders
    ? a('koffer', 'Waar is mijn koffer?', 'onbekend', 'Dat weten we niet: ' + (ov ? 'in een ' + v.wijze + ' houdt u uw bagage meestal zelf bij u.' : 'uw koffer gaat niet door onze bagagekelder.'), 'Geen bron', 'Vraag het de vervoerder.')
    : a('koffer', 'Waar is mijn koffer?', zonder ? 'zeker' : 'onbekend', zonder ? 'Bij ons heeft u geen koffer ingeleverd.' : 'Dat weten we pas na het inchecken.', 'Bagagekelder van RTG Airport'));
  else uit.push(a('koffer', 'Waar is mijn koffer?', 'zeker', k.map(x => x.tag + ': laatst ' + (KOFFER[x.status] || x.status) + (x.band ? ', band ' + x.band : '')).join('. ') + '.',
    'Bagagekelder van RTG Airport, laatste melding', k.some(x => x.status === 'vermist') ? 'Meld u bij de bagagebalie en houd uw kofferlabel bij de hand.' : ''));

  const stil = achter || reis.stil ? 'Dat weten we nog niet: het bord is ' + (achter ? '' : 'voor ' + reis.stil + ' ') + 'niet bijgewerkt.' : '';
  const s = { ...reis, a, v, t, ov, rit, wie: ov || reis.gemengd ? 'vervoerder' : 'airline', bron, weg, af, geland, vertrokken, voorbij, elders, security, stil };
  return uit.concat(opTijd(s), rechten(s), hulp(s));
}

module.exports = (ctx) => {
  const { boardingPass, vind, L, publiek, reiswijzerVan, paspoortTotVan } = ctx;
  const { reisVan } = require('./reisinfo-reis');   // pas hier: ./verbinding leest `vertrek` uit dit bestand
  const probeer = fn => { try { return fn(); } catch (e) { return null; } };
  async function reisinfo(key, boekingId, orders) {
    const id = String(boekingId || ''), b = (await boardingPass.mijnVeilig(key, id)).boekingen.find(x => x.id === id);
    if (!b) return { status: 404, error: 'Boeking niet gevonden.' };
    const v = vind(b.vluchtId);
    const order = (orders || []).find(o => o.reizigers.some(r => r.boekingen.includes(b.id))), moment = klok.nu();
    return { ok: true, boekingId: b.id, vlucht: publiek(v), grens: 'Actuele informatie hebben we alleen van RTG Airport. Er is geen externe bron aangesloten.',
      antwoorden: antwoorden({ b, v, security: L().security, wijzer: probeer(() => reiswijzerVan(v.bestemming)),
        paspoortTot: probeer(() => paspoortTotVan(key)), moment, ...reisVan(L(), order, v.id, moment) }) };
  }
  return { reisinfo };
};
module.exports.antwoorden = antwoorden;
module.exports.vertrek = vertrek;
module.exports.achterOp = achterOp;
