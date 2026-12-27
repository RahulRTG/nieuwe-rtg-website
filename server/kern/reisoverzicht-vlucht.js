/* De vluchten in het reisoverzicht: heen, terug, en wat er bij een overstap nog
   geregeld moet worden (een nacht, of vervoer naar een andere luchthaven). Puur:
   leest een orderbeeld en zegt per regel hoe het ervoor staat. */
'use strict';

const { plusDagen } = require('./tijdzone');
const NA_DAGEN = 14;
/* Wie voor zes uur 's morgens landt, slaapt er de nacht ervoor. */
const nachtVan = aan => (aan.tijd < '06:00' ? plusDagen(aan.datum, -1) : aan.datum);
const eersteNacht = o => (o.heen && o.heen.aankomst ? nachtVan(o.heen.aankomst) : o.vlucht.landt || o.vlucht.datum);
/* De dagen van deze reis, met die van voor een wijziging erbij. */
function raam(o) {
  const d = (o.historie || []).flatMap(h => [h.vertrek, h.nacht, h.terug]).filter(Boolean).concat(o.vlucht.datum, eersteNacht(o), o.terug ? o.terug.datum : plusDagen(o.vlucht.datum, NA_DAGEN)).sort();
  return { van: d[0], tot: d[d.length - 1] };
}

const plaats = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const STAND = { actief: 'staat in RTG', 'vlucht-vervallen': 'gaat niet door', 'overstap-gemist': 'overstap wordt te kort', 'terugreis-gemist': 'niet meer te halen' };

const vliegt = vb => vb.delen.every(d => !d.wijze || d.wijze === 'vlucht');
function vluchtRijen(o) {
  const rij = (vb, stand, titel, bedrag) => ({ soort: 'vlucht', id: o.id, titel, datum: vb.datum, tijd: vb.tijd, nlTijd: !!(vb.delen && vb.delen[0].vertrek.nlTijd), stand: STAND[stand] || stand, signaal: stand === 'actief' ? 'vast' : 'let-op',
    wie: vb.delen && !vliegt(vb) ? 'De vervoerder' : 'De airline', bedrag: bedrag, bron: { soort: 'vluchtorder', id: o.id, beschikbaar: true }, betaald: 0, betaling: 'Oefenversie: er is niets afgerekend.', terug: 'Annuleer bij uw order; daar staat wat u volgens de voorwaarden terugkrijgt.', anders: [] });
  const terugDeel = o.terug ? (o.terugTotaal || 0) : 0;
  const uit = [rij(o.heen || o.vlucht, o.status, (o.heen && !vliegt(o.heen) ? 'Reis ' : 'Vlucht ') + o.vlucht.nummer + ' naar ' + o.vlucht.bestemming, o.totaal - terugDeel)];
  if (o.terug) uit.push(rij(o.terug, o.terugStatus, 'Terug met ' + o.terug.nummer + ' naar ' + o.terug.naar, terugDeel));
  return uit;
}
/* Elke overstap van de reis, met de nachten die u er bent: van de landing (voor
   zes uur 's morgens telt de nacht ervoor) tot de dag dat u verder reist. */
const overstappen = o => [['heen', o.heen], ['terug', o.terug]].flatMap(([kant, vb]) => (vb ? vb.delen : []).map((d, i) => {
  const aan = i ? vb.delen[i - 1].aankomst : null;
  return d.overstap ? { kant, d, s: d.overstap, tot: d.vertrek.datum, van: aan ? nachtVan(aan) : d.vertrek.datum } : null;
}).filter(Boolean));

/* Alleen wat nog openstaat: ligt de kamer of de rit er, dan staat die er zelf. Of het
   lid zijn eigen vervoer al regelde weten we niet; dat is een herinnering (`zelf`) en
   blijft niet voor altijd om aandacht vragen.
   Een kamer telt als hij de nacht zelf dekt, en niet pas begint als u weggaat. */
function overstapRijen(o, heel, los, stadVan = p => p) {
  const uit = [], basis = { signaal: 'let-op', stand: 'niet via RTG geregeld', wie: null, bedrag: null, betaald: 0, anders: [] };
  for (const { kant, d, s, van, tot } of overstappen(o)) {
    const merk = s.wissel && [s.plaats, s.wissel.van, s.wissel.naar].join('|');
    if (s.wissel && !(kant === 'heen' && heel && heel.onderdelen.some(x => x.wissel === merk && x.stand !== 'geannuleerd'))) uit.push(Object.assign({ soort: 'overstap', id: d.id + ':w', titel: 'Van ' + s.wissel.van + ' naar ' + s.wissel.naar, datum: tot, betaling: 'Dit vervoer regelt u zelf.' }, basis, { signaal: 'zelf' },
      heel && (heel.kaartjesNog || []).includes(merk) ? { stand: 'hoort niet meer bij uw reis', betaling: 'U heeft hiervoor nog kaartjes bij RTG Vervoer. Kijk of ze passen en regel de rest zelf.' } : {}));
    if (s.nacht && !los.some(x => x.soort === 'verblijf' && x.signaal !== 'let-op' && plaats(x.stad) === plaats(stadVan(s.plaats)) && x.datum <= van && x.tot >= tot))
      uit.push(Object.assign({ soort: 'overstap', id: d.id + ':n', titel: 'Nacht in ' + stadVan(s.plaats), datum: van, betaling: 'Kijk bij uw order welke hotels er zijn.' }, basis));
  }
  return uit;
}
module.exports = { plaats, vluchtRijen, overstappen, overstapRijen, eersteNacht, raam };
