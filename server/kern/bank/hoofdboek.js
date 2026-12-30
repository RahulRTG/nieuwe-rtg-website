/* HET HOOFDBOEK: één beeld van al het geld van één juridische entiteit (BANKINGOS.md par. 6a).

   RTG Pay en RTG Rekening zijn twee DEELBOEKEN met elk hun eigen regels. Los van elkaar
   kunnen ze allebei sluiten terwijl er tussen hen in geld kwijt is, en geen van beide zegt
   hoeveel er van klanten is. Dat zijn de twee vragen die dit hoofdboek beantwoordt.

   HET BOEKT NIETS en bewaart niets. De deelboeken blijven de enige plek waar geld beweegt en
   de enige plek waar een saldo staat; een derde boek ernaast zou zelf weer kunnen afwijken.

   DE KLASSEN volgen het bezit en niet de naam. `extern:tegoed` heet "buiten", maar is geld van
   klanten dat RTG vasthoudt. Een rekening die hier niet is ingedeeld, telt nergens stil mee:
   ze staat in `onbekend` en dan klopt het hoofdboek niet.

   WAT DIT NIET ZEGT: of het geld ook echt bij een partner staat. `buitenCenten` is wat daar
   volgens de boeken hoort te staan. Het echte saldo komt van de partner, en die is er nog niet. */
'use strict';
const KLASSEN = Object.freeze({
  klant: 'Van klanten', krediet: 'Uitgeleend aan klanten', eigen: 'Van RTG',
  derden: 'Voor derden', buiten: 'Hoort bij de betaalpartner', brug: 'Tussen de twee deelboeken' });
const VAST = { __proto__: null,
  'extern:tegoed': 'klant', 'extern:treasury': 'eigen', 'extern:vonk-rtg': 'eigen', 'extern:emissie': 'eigen', 'extern:krediet': 'eigen',
  'extern:foundation': 'derden', 'extern:belastingdienst': 'derden',
  'extern:oplaad': 'buiten', 'extern:kaart': 'buiten', 'extern:kaartbetaling': 'buiten', 'extern:sepa': 'buiten',
  'extern:uitbetaald': 'buiten', 'extern:connect-onderweg': 'buiten' };
const BRUG = { pay: 'extern:bank', bank: 'extern:pay' };
/* Een overgang is twee boekingen. In motorstand zit daar een netwerkaanroep tussen. */
const RUST_MS = 60000;

function klasse(boek, rek, centen, isRekening) {
  if (rek === BRUG[boek]) return 'brug';
  if (VAST[rek]) return VAST[rek];
  if (rek.startsWith('rtg:')) return 'eigen';
  if (boek === 'pay' && /^(lid|partner|waarde):/.test(rek)) return 'klant';
  if (boek === 'bank' && isRekening(rek)) return centen < 0 ? 'krediet' : 'klant';
  return null;
}
/* Per kenmerk moeten de twee helften samen nul zijn. Boekingen van voor het kenmerk zijn niet
   per stuk te koppelen; die bewaakt het saldo van de brug. Is een lijst op haar maximum, dan
   kan de andere helft er al af zijn gevallen, en dan telt alleen wat beide lijsten nog dekken. */
function openOvergangen(boeken, nu) {
  const vanaf = Math.max(...Object.values(boeken).map(b => b.vol && b.regels.length ? b.oudsteAt || 0 : 0));
  const per = new Map(); let zonderKenmerk = 0;
  for (const [boek, b] of Object.entries(boeken)) for (const r of b.regels) {
    if (!String(r.ref || '').startsWith('brug:')) { zonderKenmerk++; continue; }
    const x = per.get(r.ref) || { ref: r.ref, centen: 0, at: r.at, bedragCenten: r.centen, boeken: [] };
    x.centen += r.naar === BRUG[boek] ? r.centen : -r.centen; x.at = Math.max(x.at, r.at);
    if (!x.boeken.includes(boek)) x.boeken.push(boek); per.set(r.ref, x);
  }
  return { zonderKenmerk, open: [...per.values()].filter(x => x.centen && x.at >= vanaf && nu - x.at > RUST_MS) };
}
function stand({ pay, bank, isRekening, nu }) {
  const boeken = { pay, bank }, som = Object.fromEntries(Object.keys(KLASSEN).map(k => [k, 0])), deel = {}, onbekend = [];
  for (const [naam, b] of Object.entries(boeken)) {
    deel[naam] = 0;
    for (const [rek, ruw] of Object.entries(b.saldi)) {
      const c = Math.round(ruw || 0); if (!c) continue; deel[naam] += c;
      const k = klasse(naam, rek, c, isRekening); if (k) som[k] += c; else onbekend.push({ boek: naam, rekening: rek, centen: c });
    }
  }
  const o = openOvergangen(boeken, nu), buiten = -som.buiten;
  return { klopt: !deel.pay && !deel.bank && !som.brug && !onbekend.length && !o.open.length,
    deelboeken: deel, klantCenten: som.klant, kredietCenten: -som.krediet, eigenCenten: som.eigen, derdenCenten: som.derden,
    buitenCenten: buiten, brugCenten: som.brug, onbekend, openOvergangen: o.open, overgangenZonderKenmerk: o.zonderKenmerk,
    // meer van klanten dan er buiten hoort te staan: dan is klantgeld uitgeleend, uitgegeven of uit eigen emissie
    nietGedektCenten: Math.max(0, som.klant - buiten) };
}
/* Wat een deelboek aan het hoofdboek laat zien: zijn saldi en alleen de regels van de brug. */
function deelbeeld(boek, saldi, regels, max) {
  return { saldi, vol: regels.length >= max, oudsteAt: regels.length ? regels[regels.length - 1].at : 0,
    regels: regels.filter(r => r.van === BRUG[boek] || r.naar === BRUG[boek]) };
}
module.exports = { KLASSEN, klasse, stand, deelbeeld, RUST_MS };
