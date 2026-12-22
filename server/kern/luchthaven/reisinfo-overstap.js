/* Reisinformatie (deelmodule): haal ik het, en wat zijn mijn rechten? Bij een reis
   met overstappen hangt dat ook af van het stuk ervoor en het stuk erna. Puur; een
   overstap die niet meer kan heet nooit "krap", en zolang er iets misgaat staat er
   nooit dat er niets te vragen is. */
'use strict';

const BORD = 'Bord van RTG Airport', TIJDEN = 'De tijden die de vervoerders opgaven';
const EU = 'EU-regels voor vliegreizigers (261/2004), uitleg van RTG en geen besluit';
const nl = d => String(d).split('-').reverse().join('-');
const VRAAG = 'Haal ik het?';

function opTijd({ a, t, weg, vertrokken, elders, security, overstap, voor }) {
  const mis = [voor, overstap].find(o => o && o.teKort);
  if (weg) return a('op-tijd', VRAAG, 'onbekend', 'Deze vlucht gaat niet door.', BORD);
  if (mis) return a('op-tijd', VRAAG, 'verwachting', 'U haalt de overstap in ' + mis.plaats + ' waarschijnlijk niet meer.', TIJDEN, 'Kies bij uw order een andere verbinding.');
  const plek = overstap && 'In ' + overstap.plaats + ' heeft u ' + overstap.minuten + ' minuten om over te stappen; wij rekenen met minstens ' + overstap.minimaal + '.';
  const ervoor = voor && 'U heeft hiervoor ' + voor.minuten + ' minuten in ' + voor.plaats + '; wij rekenen met minstens ' + voor.minimaal + '.';
  const krap = (overstap && overstap.krap) || (voor && voor.krap) ? 'Dit is krap. Kijk bij uw order of er een andere verbinding is.' : '';
  const open = elders || vertrokken ? [] : (security || []).filter(f => f.open && f.id !== 'fp').map(f => f.wachtMinuten);
  if (open.length) return a('op-tijd', VRAAG, 'verwachting', 'De controle duurt nu ongeveer ' + Math.min(...open) + ' minuten. Uw reis naar de luchthaven kennen we hier niet.' + (plek ? ' ' + plek : ''),
    'Wachttijd van security, RTG Airport', krap || 'Reken ook tijd voor inchecken en lopen.');
  const bekend = [ervoor, plek].filter(Boolean).join(' ');
  if (bekend) return a('op-tijd', VRAAG, 'verwachting', bekend, TIJDEN, krap);
  return a('op-tijd', VRAAG, 'onbekend', vertrokken ? 'Deze vlucht is vertrokken. Wat er daarna komt, kennen we niet.' : 'Dat weten we nog niet: er is geen actuele wachttijd.', elders ? 'Geen bron' : 'Wachttijd van security, RTG Airport');
}

function rechten({ a, v, t, weg, voor }) {
  const id = ['rechten', 'Wat zijn mijn rechten?'];
  if (v.wijze && v.wijze !== 'vlucht') return a(...id, 'onbekend', 'Voor een ' + v.wijze + ' gelden andere regels dan voor een vlucht. Die kennen we hier niet.', 'Geen bron', weg || t.extra ? 'Vraag het de vervoerder en bewaar uw bonnen.' : '');
  if (voor && voor.teKort) return a(...id, 'verwachting', voor.beschermd ? 'Deze overstap is beschermd: de airline hoort u kosteloos op een volgende vlucht te zetten.'
    : 'Deze overstap is zelfstandig: een nieuwe vlucht betaalt u in de regel zelf.', 'De afspraken bij uw order', voor.beschermd ? 'Kies bij uw order een andere vlucht.' : 'Vraag uw reisverzekering of dit gedekt is.');
  /* Of de EU-regels gelden, hangt af van de plek en de airline. Van een vlucht
     die niet bij ons vertrekt weten we dat niet zeker. */
  const mits = v.soort && v.soort !== 'vertrek' ? 'Als de EU-regels voor deze vlucht gelden: ' : '';
  const zin = s => (mits ? mits + s[0].toLowerCase() + s.slice(1) : s);
  if (weg) return a(...id, 'verwachting', zin('Bij een geschrapte vlucht vanaf een luchthaven in de EU kiest u in de regel tussen omboeken en geld terug. Of u ook een vergoeding krijgt, hangt af van de reden en van wanneer u het hoorde.'), EU, 'Vraag de airline om omboeken of geld terug, en bewaar uw bonnen.');
  if (t.extra >= 120) return a(...id, 'verwachting', zin('Bij een lange vertraging hoort u in de regel eten en drinken te krijgen; vanaf 2 tot 4 uur, afhankelijk van de afstand. Een vergoeding kan spelen als u 3 uur of later aankomt.'), EU, 'Vraag het de airline en bewaar uw bonnen.');
  return a(...id, mits ? 'verwachting' : 'zeker', mits ? 'Bij ons is geen annulering of lange vertraging gemeld.' : 'Er is nu geen annulering of lange vertraging gemeld, dus er is niets te vragen.', mits ? 'De opgave van de vervoerder, niet live' : BORD);
}
module.exports = { opTijd, rechten, BORD, nl };
