/* ZET EEN NIEUWE RONDE EEN OUDE KEUZE OVER EEN NIEUWERE HEEN? (hoort bij ./volgorde.js)

   Een verzoek botste en liep nog een keer. Er zijn dan twee paren: wat het de vorige keer las en schreef, en wat het
   nu las en schrijft. Daartussen legde iemand iets vast. Drie dingen zijn dan te zien, per veld:

   - WAT DE ANDER NIET AANRAAKTE staat er nu net zo als toen. Daar valt niets te verdringen.
   - WAT OPNIEUW BEREKEND IS ziet er anders uit dan de vorige keer: een teller die verder telt, een voorraad die zakt.
     Dat verzoek keek naar wat er nu staat, en dat is goed.
   - WAT PRECIES HETZELFDE IS als de vorige keer, terwijl er intussen iets anders stond, kwam uit het verzoek zelf: de
     tekst van zonet, over de tekst van nu. Dat is de oude keuze over de nieuwe.

   IN EEN LIJST gaat het om de rijen. Rijen met een `id` worden per rij vergeleken. In een lijst zonder id's mag niet
   weg zijn wat de ander erbij zette, en niet terug zijn wat hij eraf haalde. Ook daar telt alleen wat blind herhaald
   wordt: zet het verzoek een rij neer die het de vorige keer niet schreef, dan rekende het opnieuw. Zo verkopen twee
   kassa's tegelijk dezelfde maat, en telt de voorraad gewoon twee keer af.

   EEN RIJ DIE DE ANDER ERBIJ ZETTE EN DIE NU WEG IS, is alleen verdrongen als het verzoek zelf een lijst meebracht
   (`metLijst`). Zonder lijst haalde het weg wat er nu staat: een rekening splitsen neemt ook het toetje mee dat er net
   bij kwam. */
'use strict';

const { isDeepStrictEqual: gelijk } = require('node:util');

const kaart = v => !!v && typeof v === 'object' && !Array.isArray(v);
const metId = l => l.every(r => kaart(r) && (typeof r.id === 'string' || typeof r.id === 'number'));
const opId = l => new Map((Array.isArray(l) ? l : []).filter(kaart).map(r => [r.id, r]));
/* Een rij als tekst, met de velden op naam. In een Set, want alles met alles vergelijken duurt bij een lange lijst seconden. */
const vast = v => (kaart(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, vast(v[k])])) : Array.isArray(v) ? v.map(vast) : v);
const alsSet = l => new Set((Array.isArray(l) ? l : []).map(r => JSON.stringify(vast(r))));

/* Brengt dit verzoek een lijst of een kaart mee, ook als tekst? Zonder lijf weten we het niet, en dan telt het als ja. */
const metLijst = lijf => !kaart(lijf) || Object.values(lijf).some(v => (v && typeof v === 'object') || (typeof v === 'string' && /^\s*[[{]/.test(v)));

/* `las`/`schreef` zijn van de vorige keer, `leest`/`schrijft` van nu. */
function overschrijft(las, schreef, leest, schrijft, lijst = true) {
  if (gelijk(leest, schrijft) || gelijk(las, leest)) return false;
  if (!lijst && las === undefined && schrijft === undefined && kaart(leest)) return false;
  if (kaart(leest) && kaart(schrijft)) {
    const a = kaart(las) ? las : {}, b = kaart(schreef) ? schreef : {};
    return [...new Set([...Object.keys(leest), ...Object.keys(schrijft)])]
      .some(k => overschrijft(a[k], b[k], leest[k], schrijft[k], lijst));
  }
  if (Array.isArray(leest) && Array.isArray(schrijft)) {
    if (metId(leest) && metId(schrijft)) {
      const [a, b, c, d] = [las, schreef, leest, schrijft].map(opId);
      return [...new Set([...c.keys(), ...d.keys()])].some(k => overschrijft(a.get(k), b.get(k), c.get(k), d.get(k), lijst));
    }
    const [a, b, c, d] = [las, schreef, leest, schrijft].map(alsSet);
    if ([...d].some(r => !c.has(r) && !b.has(r))) return false;   // opnieuw berekend
    return (lijst && [...c].some(r => !a.has(r) && !d.has(r))) || [...a].some(r => !c.has(r) && d.has(r));
  }
  return gelijk(schreef, schrijft);
}

const uit = json => (typeof json === 'string' ? JSON.parse(json) : undefined);

/* Twee wijzigingen van dezelfde collectie, zoals ./verzoekwijziging.js ze geeft. */
module.exports = (vorige, nu, lijst) => overschrijft(uit(vorige.basisJson), uit(vorige.waardeJson), uit(nu.basisJson), uit(nu.waardeJson), lijst);
module.exports.overschrijft = overschrijft;
module.exports.metLijst = metLijst;
