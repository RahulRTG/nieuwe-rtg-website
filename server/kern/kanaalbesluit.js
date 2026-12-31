/* HET BESLUIT OVER EEN KANAAL, voor RTG Podium en RTG Theater samen.

   Een medewerker keurt een aangemeld kanaal goed of weigert het. Een keer: over
   een kanaal dat niet meer wacht is al besloten, en een tweede klik mag de maker
   geen tweede bericht sturen. Weigeren vraagt een reden, want die leest de maker.

   EN DE WEG TERUG. Een geweigerd kanaal was een doodlopend eind: de maker kon het
   niet aanpassen en ook geen nieuw kanaal beginnen. Hij past het nu aan en meldt
   het opnieuw aan; daarna kijkt er weer een mens. Een kanaal dat na een melding is
   weggehaald gaat niet langs deze weg maar langs het bezwaar (./moderatie-bezwaar.js). */
'use strict';

function besluitVast(k, { besluit, reden }, { schoon, nu }) {
  if (!['goedgekeurd', 'geweigerd'].includes(besluit)) return { status: 400, error: 'Besluit is goedgekeurd of geweigerd.' };
  if (k.status !== 'wacht') return { status: 409, error: 'Over dit kanaal is al besloten.' };
  const uitleg = schoon(reden, 300);
  if (besluit === 'geweigerd' && uitleg.length < 4) return { status: 400, error: 'Schrijf op waarom; de maker leest uw reden.' };
  k.status = besluit; k.beslistAt = nu();
  if (besluit === 'geweigerd') k.weigerReden = uitleg; else delete k.weigerReden;
  return null;
}

/* Wat de maker leest, met een link naar zijn kanaal. */
const besluitBericht = (k, huis) => k.status === 'goedgekeurd'
  ? 'Uw kanaal "' + k.naam + '" is goedgekeurd. ' + (huis === 'podium' ? 'U kunt live.' : 'U kunt publiceren.')
  : 'Uw kanaal "' + k.naam + '" is niet goedgekeurd: ' + k.weigerReden + ' U kunt het aanpassen en opnieuw aanmelden.';

const magOpnieuw = (k) => !!k && k.status === 'geweigerd' && !k.weggehaald;
function opnieuwAan(k, velden, { nu }) {
  Object.assign(k, velden, { status: 'wacht', at: nu() });
  delete k.weigerReden; delete k.beslistAt;
}

module.exports = { besluitVast, besluitBericht, magOpnieuw, opnieuwAan };
