/* Het gesloten veldcontract voor een App Store-overdracht. Leest en toont
   uitsluitend waarden; bezit geen overdrachten, sessies of afleverbevoegdheid. */
'use strict';

/* DE GESLOTEN LIJST. `wereld` is waar het veld vandaan komt (WERELDEN.md),
   `vorm` bepaalt hoe streng hij wordt gelezen, en `uitleg` is wat het lid leest
   naast de waarde. Een veld erbij is een besluit en geen invulveld. */
const VELDEN = {
  bedrag:         { wereld: 'geld',    vorm: 'getal',  label: 'bedrag',           uitleg: 'een bedrag in euro' },
  btwTarief:      { wereld: 'geld',    vorm: 'getal',  label: 'btw-tarief',       uitleg: 'het percentage btw' },
  bestemming:     { wereld: 'reizen',  vorm: 'tekst',  label: 'bestemming',       uitleg: 'de plaats waar u heen gaat', gevoelig: true },
  duurDagen:      { wereld: 'reizen',  vorm: 'getal',  label: 'aantal dagen',     uitleg: 'hoe lang u weg bent' },
  aantalPersonen: { wereld: 'sociaal', vorm: 'getal',  label: 'aantal personen',  uitleg: 'met hoeveel mensen' },
  datum:          { wereld: 'overal',  vorm: 'datum',  label: 'datum',            uitleg: 'de dag waar het over gaat' },
  tot:            { wereld: 'overal',  vorm: 'datum',  label: 'tot en met',       uitleg: 'de laatste dag van het tijdvak' }
};

const DAG = /^\d{4}-\d{2}-\d{2}$/;

/* Leest wat een aanroeper aanbiedt. Geeft { velden } of { fout }. Een onbekend
   veld is een FOUT en wordt niet genegeerd: negeren betekent dat een aanroeper
   denkt iets mee te geven wat nooit aankomt. */
function leesVelden(ruw) {
  if (!ruw || typeof ruw !== 'object' || Array.isArray(ruw)) return { fout: 'Geef een object met velden mee.' };
  const namen = Object.keys(ruw);
  if (!namen.length) return { fout: 'Er zijn geen velden meegegeven. Zonder waarden is er niets over te dragen.' };
  if (namen.length > 6) return { fout: 'Een handeling draagt hooguit zes velden. Meer is geen handeling maar een profiel.' };
  const uit = {};
  for (const n of namen) {
    // Alleen eigen catalogusvelden; Object.prototype is geen overdrachtscontract.
    const v = Object.prototype.hasOwnProperty.call(VELDEN, n) ? VELDEN[n] : null;
    if (!v) return { fout: 'Het veld "' + n + '" bestaat niet. Er zijn er ' + Object.keys(VELDEN).length + ': ' + Object.keys(VELDEN).join(', ') + '.' };
    const w = ruw[n];
    if (v.vorm === 'getal') {
      const g = Number(w);
      if (!Number.isFinite(g) || g < 0 || g > 1e9) return { fout: 'Het veld "' + n + '" is een getal van 0 tot 1000000000.' };
      uit[n] = g;
    } else if (v.vorm === 'datum') {
      const d = String(w || '').slice(0, 10);
      if (!DAG.test(d)) return { fout: 'Het veld "' + n + '" is een datum als jjjj-mm-dd.' };
      uit[n] = d;
    } else {
      const t = String(w == null ? '' : w).trim().slice(0, 60);
      if (!t) return { fout: 'Het veld "' + n + '" is leeg.' };
      /* GEEN IDENTIFICATOR. Deze weg draagt getallen, datums en plaatsnamen. Wat
         op een e-mailadres, telefoonnummer of iban lijkt, komt er niet door --
         niet omdat het scherm het niet zou tonen, maar omdat een app van derden
         langs deze weg nooit iets krijgt waarmee hij een mens kan vinden. */
      if (/@|\+?\d{9,}|[A-Z]{2}\d{2}[A-Z0-9]{10,}/i.test(t)) {
        return { fout: 'Het veld "' + n + '" lijkt een contactgegeven of rekeningnummer te bevatten. Deze weg draagt alleen waarden waarmee niemand te vinden is.' };
      }
      uit[n] = t;
    }
  }
  return { velden: uit };
}

/* Hoe een waarde eruitziet voor een mens. Dat gebeurt HIER en niet in het
   scherm: dezelfde waarde wordt op meer dan een plek getoond, en een bedrag dat
   op het ene scherm "184.5" heet en op het andere "184,50" is twee waarheden
   over hetzelfde getal. */
function tekstVan(naam, waarde) {
  if (naam === 'bedrag') return 'EUR ' + Number(waarde).toFixed(2).replace('.', ',');
  if (naam === 'btwTarief') return Number(waarde) + '%';
  if (naam === 'duurDagen') return Number(waarde) + (Number(waarde) === 1 ? ' dag' : ' dagen');
  if (naam === 'aantalPersonen') return Number(waarde) + (Number(waarde) === 1 ? ' persoon' : ' personen');
  return String(waarde);
}

/* Wat het LID te zien krijgt: elk veld met zijn label, zijn uitleg en de waarde
   voluit. Geen samenvatting en geen "en 3 andere gegevens" -- wie bevestigt,
   hoort alles te zien waar hij ja op zegt. */
function toonbaar(velden) {
  return Object.keys(velden || {}).map(n => ({
    veld: n, label: VELDEN[n].label, uitleg: VELDEN[n].uitleg,
    wereld: VELDEN[n].wereld, gevoelig: !!VELDEN[n].gevoelig,
    waarde: velden[n], tekst: tekstVan(n, velden[n])
  }));
}

module.exports = { VELDEN, leesVelden, tekstVan, toonbaar };
