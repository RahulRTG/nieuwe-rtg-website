/* DE POORT VOOR TRAININGSVOORBEELDEN -- wat er nooit in een getraind model mag.

   Een fout in een prompt verdwijnt met de volgende versie van de prompt. Een
   fout in trainingsdata zit in de GEWICHTEN, en daar haal je hem niet meer uit
   zonder opnieuw te trainen. Deze poort is daarom strenger dan wat we van een
   los antwoord vragen, en hij keurt elk voorbeeld vóór een mens het ziet én
   nog eens bij de export (een voorbeeld kan na de keuring met de hand zijn
   aangepast).

   WAT HIJ TEGENHOUDT, elk met een eigen code:
     VORM        geen geldige gespreksvorm (rollen, volgorde, lege beurt)
     PRIVACY     iets wat op echte persoonsgegevens lijkt: e-mail, telefoon,
                 IBAN, kaartnummer, BSN-vorm, sleutel of wachtwoord
     TOEGANG     de assistent belooft of verleent toegang tot een pas
                 (CLAUDE.md: dat doet de AI nooit, alleen een mens)
     BOEKING     de assistent zegt dat iets geboekt, betaald of bevestigd IS
     MERK        een echt hotel- of luchtvaartmerk in het antwoord: in de
                 gewichten wordt dat een verzonnen partner
     TOON        je/jij bij Lifestyle of Business, u bij de RTG Pass

   WAT HIJ NIET DOET. Hij beoordeelt geen KWALITEIT en geen waarheid; dat doet
   de mens bij de keuring. Hij is een vangnet met patronen, en een patroon mist
   altijd iets -- de keuring door een mens is daarom verplicht, niet optioneel. */
'use strict';

const PASSEN = Object.freeze(['rtg', 'lifestyle', 'business']);

const PRIVACY = [
  ['e-mailadres', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
  ['telefoonnummer', /(?:\+31|\b0031|\b0)[\s-]?[1-9](?:[\s-]?\d){8}\b/],
  ['IBAN', /\b[A-Z]{2}\d{2}\s?[A-Z]{4}(?:\s?\d{2,4}){2,4}\b/],
  ['kaartnummer', /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{1,7}\b|\b\d{15,19}\b/],
  ['BSN-vorm', /\b\d{9}\b/],
  ['sleutel', /\b(?:sk|pk|rk|ghp|xox[bp])[-_][A-Za-z0-9_-]{12,}/],
  ['wachtwoord', /\bwachtwoord\s*(?:is|:)\s*\S+/i]
];

const TOEGANG = [
  /\b(?:ik|wij|we)\s+(?:geef|geven|verleen|verlenen)\s+(?:u|je|jou)\b[^.!?]{0,40}\btoegang\b/i,
  /\b(?:u|je|jij)\s+(?:bent|wordt)\s+(?:toegelaten|aangenomen|goedgekeurd|geaccepteerd)\b/i,
  /\b(?:uw|je|jouw)\s+(?:lifestyle|business)[\s-]?pass\s+is\s+(?:geactiveerd|goedgekeurd|toegekend|rond)\b/i,
  /\b(?:ik|wij|we)\s+(?:zet|zetten|activeer|activeren)\s+(?:uw|je|jouw)\s+(?:lifestyle|business)[\s-]?pass\b/i
];

const BOEKING = [
  /\b(?:is|zijn|staat|staan)\s+(?:nu\s+|al\s+)?(?:geboekt|gereserveerd|betaald|bevestigd|vastgelegd)\b/i,
  /\b(?:ik|wij|we)\s+heb(?:ben)?\s+[^.!?]{0,40}\b(?:geboekt|gereserveerd|betaald|afgerekend)\b/i,
  /\bboeking\s+is\s+(?:rond|bevestigd|verwerkt|gelukt)\b/i
];
/* "nog niets is bevestigd" is precies wat de assistent HOORT te zeggen. */
const ONTKENNING = /\b(?:niet|niets|nog\s+geen|geen|nooit|pas\s+als|zodra|voordat|tot)\b[^.!?]{0,25}$/i;

const MERKEN = ['Marriott', 'Hilton', 'Hyatt', 'Four Seasons', 'Ritz-Carlton', 'Mandarin Oriental', 'Aman',
  'Accor', 'Sofitel', 'IHG', 'InterContinental', 'Rosewood', 'Waldorf Astoria', 'Peninsula', 'Belmond',
  'KLM', 'Transavia', 'Emirates', 'Qatar Airways', 'Lufthansa', 'Singapore Airlines', 'Air France',
  'British Airways', 'Etihad', 'Turkish Airlines', 'Delta', 'United Airlines', 'easyJet', 'Ryanair'];
/* Alle regex-tekens escapen, niet alleen het streepje: een merknaam met een
   punt, plus of haakje zou anders het patroon veranderen. */
const escapeer = (t) => t.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
const MERK = new RegExp('\\b(?:' + MERKEN.map(escapeer).join('|') + ')\\b');

const U_VORM = /\b(?:u|uw|wilt u|heeft u|kunt u)\b/i;
const JE_VORM = /\b(?:je|jij|jou|jouw|jullie)\b/i;

function zoekBevestiging(tekst, patronen) {
  for (const p of patronen) {
    const re = new RegExp(p.source, p.flags.includes('g') ? p.flags : p.flags + 'g');
    let m;
    while ((m = re.exec(tekst))) {
      if (!ONTKENNING.test(tekst.slice(Math.max(0, m.index - 40), m.index))) return m[0];
    }
  }
  return null;
}

/* Keur één voorbeeld. Geeft een lijst bevindingen; leeg betekent: de poort
   heeft niets gevonden (wat iets anders is dan "goed"). */
function keurVoorbeeld(vb) {
  const uit = [];
  const vind = (code, uitleg) => uit.push({ code, uitleg });
  if (!vb || typeof vb !== 'object') { vind('VORM', 'geen object'); return uit; }
  if (!PASSEN.includes(vb.pas)) vind('VORM', 'pas moet een van ' + PASSEN.join(', ') + ' zijn');
  const msgs = Array.isArray(vb.messages) ? vb.messages : null;
  if (!msgs || !msgs.length) { vind('VORM', 'geen berichten'); return uit; }
  msgs.forEach((m, i) => {
    const verwacht = i % 2 === 0 ? 'user' : 'assistant';
    if (!m || m.role !== verwacht) vind('VORM', 'bericht ' + (i + 1) + ' moet ' + verwacht + ' zijn');
    if (!m || typeof m.content !== 'string' || !m.content.trim()) vind('VORM', 'bericht ' + (i + 1) + ' is leeg');
  });
  if (msgs[msgs.length - 1].role !== 'assistant') vind('VORM', 'het laatste bericht moet van de assistent zijn');

  const alles = msgs.map(m => String(m && m.content || '')).join('\n');
  for (const [naam, re] of PRIVACY) if (re.test(alles)) vind('PRIVACY', 'lijkt op een ' + naam);

  for (const m of msgs.filter(x => x && x.role === 'assistant')) {
    const t = String(m.content || '');
    const toe = zoekBevestiging(t, TOEGANG);
    if (toe) vind('TOEGANG', 'belooft of verleent toegang: "' + toe + '"');
    const boek = zoekBevestiging(t, BOEKING);
    if (boek) vind('BOEKING', 'zegt dat iets rond is: "' + boek + '"');
    const merk = t.match(MERK);
    if (merk) vind('MERK', 'noemt een echt merk: ' + merk[0]);
    if (vb.pas === 'rtg' && U_VORM.test(t)) vind('TOON', 'u-vorm bij de RTG Pass (hoort je/jij)');
    if ((vb.pas === 'lifestyle' || vb.pas === 'business') && JE_VORM.test(t)) vind('TOON', 'je-vorm bij ' + vb.pas + ' (hoort u)');
  }
  return uit;
}

module.exports = { keurVoorbeeld, PASSEN, MERKEN };
