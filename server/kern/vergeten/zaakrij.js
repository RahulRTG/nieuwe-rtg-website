/* Vergeten, deelbestand "zaakrij": DE REGELS VOOR EEN RIJ BIJ EEN ZAAK.

   Wat gaat er uit een bestelling, een boeking of een tafel, en loopt hij nog?
   Alleen rekenwerk op een rij; ./bestellingen.js weet welke rijen er zijn en wie het
   moet horen. */
'use strict';

const klok = require('../../lib/klok');
const heelnaam = require('../../lib/heelnaam');

const { WEG } = heelnaam;
/* Alleen wat ECHT klaar is staat hier: een status die wij niet kennen telt als
   lopend. Een bericht te veel is minder erg dan een allergie die stil wegvalt.
   'aangekomen' staat er dus niet bij: die gast zit aan tafel en moet nog eten. */
const KLAAR = new Set(['geserveerd', 'opgehaald', 'bezorgd', 'afgerond', 'voltooid', 'uitgecheckt', 'ingeleverd', 'gearriveerd',
  'geweigerd', 'afgewezen', 'ingetrokken', 'terugbetaald', 'geannuleerd', 'retour', 'verlopen', 'no-show', 'wacht-op-betaling']);
/* En wat al geweest is, vraagt niemand meer op: een oude tafel blijft vaak op
   'bevestigd' staan. Twee dagen speling, zodat geen enkele tijdzone nog vandaag
   heeft. Zonder datum telt het als lopend, tenzij de aanroeper een terugval geeft:
   een bestelling zonder tijdstip is voor meteen, een klus zonder dag nog niet. */
function loopt(rij, terugval) {
  if (KLAAR.has(rij.status)) return false;
  const dag = Date.parse(String(rij.datum || rij.vertrek || rij.tot || rij.plannedFor || rij.wanneer || terugval || '').slice(0, 10));
  return !(Number.isFinite(dag) && dag < klok.nu() - 2 * 864e5);
}

/* Een tafel op twee namen (kern/vonk/payment.js: "A & B"). De ander komt gewoon,
   dus alleen de naam van dit lid gaat eruit. */
const namen = naam => String(naam || '').split(' & ');
const samenMet = (naam, codenaam) => !!codenaam && namen(naam).length > 1 && namen(naam).includes(codenaam);
const zonderNaam = (naam, codenaam) => namen(naam).map(n => n === codenaam ? WEG : n).join(' & ');

/* Notities die een motor schreef en geen mens; kern/vakwerk zoekt erop terug. */
const VAN_MOTOR = /^(Vaste afspraak RT-|Akkoord op offerte OF-)[0-9A-F]+$/;
const SOS_LEEG = /^Noodsignaal( op zee)?$/;

/* Het zorgprofiel en de vrije tekst van een rij eruit. Zegt of er iets stond. */
function kaal(rij, velden) {
  let stond = !!rij.zorg;
  delete rij.zorg;
  for (const veld of velden) if (rij[veld]) { stond = true; rij[veld] = ''; }
  return stond;
}
// ook het bezorgpunt: ./positie.js komt alleen bij wat in het werkgeheugen staat
const kaalOrder = o => { if (o.geo) o.geo = null; for (const n of o.nietThuis || []) n.notitie = null; return kaal(o, ['allergyNote']); };
function kaalBoeking(b) {
  let stond = kaal(b, VAN_MOTOR.test(String(b.note || '')) ? [] : ['note']);
  // een SOS bij huur of charter: dat het gebeurde blijft, de woorden en de plek niet
  for (const s of b.sos || []) {
    if (s.bericht && !SOS_LEEG.test(s.bericht)) { stond = true; s.bericht = 'Noodsignaal'; }
    delete s.lat; delete s.lng;
  }
  // de dienstnaam van een offerte is de omschrijving die het lid schreef
  const d = b.service;
  if (d && /^offerte-/.test(String(d.id)) && /^Offerte: /.test(String(d.name))) { stond = true; d.name = 'Offerte'; }
  return stond;
}
/* HET LID LOS VAN DE RIJ, na de termijn (../../opzet/vergeetlos.js). Zijn sleutel en zijn codenaam
   staan daarna nergens meer in, ook niet in een herhaalsleutel of een regel tekst. De sleutel wordt
   WEG en geen null: zonder klantsleutel valt de transactielaag terug op de pas (`customerTier`), en
   dan hoorde de rij ineens bij een ander. Het nummer en de rest van de administratie blijven.
   Geeft terug of er iets veranderde. */
function losVanLid(rij, key) {
  const naam = heelnaam(rij.customerCodename || rij.codenaam);
  const sleutel = new RegExp('(?<![\\p{L}\\p{N}])' + String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'gu');
  let n = 0;
  const loop = (x) => {
    for (const k of Object.keys(x)) {
      if (typeof x[k] === 'string') {
        const w = naam.zonder(x[k], WEG).replace(sleutel, WEG);
        if (w !== x[k]) { x[k] = w; n++; }
      } else if (x[k] && typeof x[k] === 'object') loop(x[k]);
    }
  };
  loop(rij);
  return n > 0;
}
// per collectie van de transactielaag: wat eruit gaat
const KAAL = { orders: kaalOrder, boekingen: kaalBoeking };

module.exports = { WEG, loopt, samenMet, zonderNaam, kaal, KAAL, losVanLid };
