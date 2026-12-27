/* Reisinformatie (deelmodule): haal ik het, wat zijn mijn rechten, en wie helpt mij?
   Bij een reis met overstappen hangt dat ook af van de rest van de reis
   (./reisinfo-reis zegt hoe die ervoor staat). Puur; een overstap die niet meer kan
   heet nooit "krap", en zolang er iets misgaat staat er nooit dat er niets te vragen
   is. Een trein, bus of boot heeft een vervoerder en geen airline. */
'use strict';

const BORD = 'Bord van RTG Airport', OPGAVE = 'De opgave van de vervoerder, niet live', TIJDEN = 'De tijden die de vervoerders opgaven', BOEKING = 'Uw boeking bij RTG';
const EU = 'EU-regels voor vliegreizigers (261/2004), uitleg van RTG en geen besluit', LANG = 120;
const nl = d => String(d).split('-').reverse().join('-');
const VRAAG = 'Haal ik het?';
const tekort = (...rij) => rij.find(o => o && o.teKort);
const naam = x => x.v.nummer + ' van ' + x.van + ' naar ' + x.naar, bronVan = v => (v.soort === 'elders' ? OPGAVE : BORD);
/* Kiezen kan alleen als er bij de order iets te kiezen staat. */
const kies = (lijst, wie, terug) => (lijst === undefined || (lijst && lijst.length) ? 'Kies bij uw order een andere ' + (terug ? 'terugreis' : 'verbinding') + '.' : 'Vraag de ' + wie + ' wat er mogelijk is.');

function opTijd({ a, eerst, rit = 'vlucht', wie = 'airline', bron = BORD, weg, af, geland, vertrokken, voorbij, stil, elders, security, overstap, voor, schrap, alternatieven, mis = tekort(voor, overstap) }) {
  if (weg) return a('op-tijd', VRAAG, 'zeker', 'Deze ' + rit + ' gaat niet door.', bron);
  if (af) return a('op-tijd', VRAAG, 'zeker', 'Deze boeking is geannuleerd.', BOEKING);
  if (geland && !overstap) return a('op-tijd', VRAAG, 'zeker', 'Deze vlucht is al geland.', bron);
  if (schrap) return a('op-tijd', VRAAG, 'zeker', naam(schrap) + ' gaat niet door.', bronVan(schrap.v), kies(alternatieven, wie, eerst));
  if (mis) return a('op-tijd', VRAAG, 'verwachting', mis.terug ? 'Uw heenreis komt waarschijnlijk te laat aan voor uw terugreis.' : 'U haalt de overstap in ' + mis.plaats + ' waarschijnlijk niet meer.', TIJDEN, kies(alternatieven, wie, eerst || mis.terug));
  if (stil) return a('op-tijd', VRAAG, 'onbekend', stil, BORD);
  const plek = overstap && 'In ' + overstap.plaats + ' heeft u ' + overstap.minuten + ' minuten om over te stappen; wij rekenen met minstens ' + overstap.minimaal + '.';
  const ervoor = voor && !voorbij && !geland && !vertrokken && 'U heeft hiervoor ' + voor.minuten + ' minuten in ' + voor.plaats + '; wij rekenen met minstens ' + voor.minimaal + '.';
  const krap = (overstap && overstap.krap) || (ervoor && voor.krap) ? 'Dit is krap. Kijk bij uw order of er een andere verbinding is.' : '';
  const open = elders || vertrokken ? [] : (security || []).filter(f => f.open && f.id !== 'fp').map(f => f.wachtMinuten);
  if (open.length) return a('op-tijd', VRAAG, 'verwachting', 'De controle duurt nu ongeveer ' + Math.min(...open) + ' minuten. ' + (ervoor || 'Uw reis naar de luchthaven kennen we hier niet.') + (plek ? ' ' + plek : ''),
    'Wachttijd van security, RTG Airport', krap || 'Reken ook tijd voor inchecken en lopen.');
  const bekend = [ervoor, plek].filter(Boolean).join(' ');
  if (bekend) return a('op-tijd', VRAAG, 'verwachting', bekend, TIJDEN, krap);
  if (voorbij) return a('op-tijd', VRAAG, 'verwachting', 'Volgens de opgegeven tijd is deze ' + rit + ' al vertrokken.', bron);
  if (vertrokken) return a('op-tijd', VRAAG, 'onbekend', 'Deze vlucht is vertrokken. Wat er daarna komt, kennen we niet.', bron);
  return a('op-tijd', VRAAG, 'onbekend', 'Dat weten we nog niet: er is geen actuele wachttijd.', elders ? 'Geen bron' : 'Wachttijd van security, RTG Airport');
}

/* Er kan meer tegelijk spelen, zoals een late vlucht en daardoor een gemiste overstap.
   Dan staat het er allebei, met de voorzichtigste van de standen. */
function rechten({ a, eerst, v, t, ov = v.wijze && v.wijze !== 'vlucht', wie = ov ? 'vervoerder' : 'airline', weg, af, voorbij, stil, overstap, voor, schrap, ook, onrust, alternatieven, mis = tekort(voor, overstap) }) {
  const r = [], zeg = (stand, antwoord, bron, doe) => r.push({ stand, antwoord, bron, doe });
  const bij = x => { const niet = x.v.status === 'geannuleerd'; zeg(niet ? 'zeker' : 'verwachting', niet ? naam(x) + ' gaat niet door.' : 'Voor ' + naam(x) + ' is ' + x.v.vertraging.minuten + ' minuten vertraging gemeld.', bronVan(x.v), 'Kijk bij de vragen over ' + x.v.nummer + ' wat uw rechten zijn.'); };
  const anders = () => zeg('onbekend', 'Voor een ' + v.wijze + ' gelden andere regels dan voor een vlucht. Die kennen we hier niet.', 'Geen bron', weg || t.extra ? 'Vraag het de vervoerder en bewaar uw bonnen.' : '');
  /* Of de EU-regels gelden, hangt af van de plek en de airline. Van een vlucht
     die niet bij ons vertrekt weten we dat niet zeker. */
  const mits = v.soort && v.soort !== 'vertrek' ? 'Als de EU-regels voor deze vlucht gelden: ' : '';
  const zin = s => (mits ? mits + s[0].toLowerCase() + s.slice(1) : s);
  if (weg && ov) anders();
  else if (weg) zeg('verwachting', zin('Bij een geschrapte vlucht vanaf een luchthaven in de EU kiest u in de regel tussen omboeken en geld terug. Of u ook een vergoeding krijgt, hangt af van de reden en van wanneer u het hoorde.'), EU, 'Vraag de airline om omboeken of geld terug, en bewaar uw bonnen.');
  else if (af) zeg('verwachting', 'Deze boeking is geannuleerd. Wat u terugkrijgt, hangt af van de voorwaarden van de ' + wie + '.', BOEKING, 'Vraag ernaar bij de ' + wie + ' of het reisbureau.');
  else {
    if (stil) zeg('onbekend', stil, BORD, 'Duurt het lang, vraag dan de ' + wie + ' wat u kunt krijgen.');
    else if (voorbij && !ov) zeg('onbekend', 'Dat weten we nog niet: we krijgen geen bericht hoe laat ' + v.nummer + ' echt vertrok.', OPGAVE, 'Duurt het lang, vraag dan de ' + wie + ' wat u kunt krijgen.');
    if (schrap) bij(schrap);
    else if (mis) zeg('verwachting', (mis.terug ? 'Uw terugreis' : 'De overstap in ' + (mis.waar || mis.plaats)) + (mis.beschermd ? ' is beschermd: de ' + wie + ' hoort u kosteloos een volgende verbinding te geven.' + (mis.deels ? ' Vluchten na een zelfstandige overstap vallen daar niet onder.' : '') : ' is zelfstandig: een nieuwe verbinding betaalt u in de regel zelf.'), 'De afspraken bij uw order',
      mis.beschermd ? kies(alternatieven, wie, eerst || mis.terug) : 'Vraag uw reisverzekering of dit gedekt is.');
    if (!ov && t.extra >= LANG) zeg('verwachting', zin('Bij een lange vertraging hoort u in de regel eten en drinken te krijgen; vanaf 2 tot 4 uur, afhankelijk van de afstand. Een vergoeding kan spelen als u 3 uur of later aankomt.'), EU, r.length ? 'Bewaar uw bonnen.' : 'Vraag het de airline en bewaar uw bonnen.');
    if (!r.length && ook && !(ov && t.extra)) bij(ook);
    if (!r.length && ov) anders();
    /* "Niets te vragen" alleen als de hele reis loopt zoals gepland. */
    const rustig = !t.extra && !onrust && ![voor, overstap].some(o => o && o.krap);
    if (!r.length) zeg(mits ? 'verwachting' : 'zeker', mits ? 'Bij ons is geen annulering of lange vertraging gemeld.' : 'Er is nu geen annulering of lange vertraging gemeld' + (rustig ? ', dus er is niets te vragen.' : '.'), bronVan(v));
  }
  const alle = (veld, tussen) => [...new Set(r.map(x => x[veld]).filter(Boolean))].join(tussen);
  return a('rechten', 'Wat zijn mijn rechten?', ['onbekend', 'verwachting', 'zeker'].find(s => r.some(x => x.stand === s)), alle('antwoord', ' '), alle('bron', '; '), alle('doe', ' '));
}

function hulp({ a, eerst, ov, wie = 'airline', weg, af, overstap, voor, schrap, alternatieven, mis = tekort(voor, overstap) }) {
  const id = ['hulp', 'Wie helpt mij?', 'zeker'], vast = !af && (weg || schrap || mis), terug = !weg && !schrap && mis && mis.terug;
  if (vast && eerst) return a(...id, 'Bij uw terugreis past nu geen andere heenreis. Kies bij uw order eerst een latere terugreis; daarna staan daar de vluchten die passen.', 'De verkoop van RTG');
  if (vast && alternatieven && alternatieven.length) {
    const naar = alternatieven.map(x => x.nieuw || x).map(x => x.nummer + ' op ' + nl(x.datum) + ' om ' + x.tijd + (x.nlTijd ? ' (NL-tijd)' : '')).join(', of ');
    return a(...id, 'U kunt ' + (terug ? 'uw terugreis' : 'zelf') + ' omboeken naar ' + naar + '.', 'De verkoop van RTG', kies(alternatieven, wie, terug));
  }
  const balie = wie === 'airline' || (weg && !ov) ? 'De balie van de airline' : 'De vervoerder';
  if (vast) return a(...id, (alternatieven ? 'We zien nu geen andere verbinding waar u op past. ' : '') + balie + ' helpt u verder.', 'RTG');
  return a(...id, (ov ? 'Op het station of in de haven helpt de vervoerder.' : 'Op de luchthaven helpt de balie van de airline.') + ' Vragen over uw hele reis kunt u aan het reisbureau stellen.', 'RTG');
}
module.exports = { opTijd, rechten, hulp, BORD, OPGAVE, BOEKING, LANG, nl };
