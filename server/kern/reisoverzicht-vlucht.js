/* De vluchten in het reisoverzicht: heen, terug, en wat er bij een overstap nog
   geregeld moet worden (een nacht, of vervoer naar een andere luchthaven). Puur:
   leest een orderbeeld en zegt per regel hoe het ervoor staat. */
'use strict';

const plaats = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const STAND = { actief: 'staat in RTG', 'vlucht-vervallen': 'gaat niet door', 'overstap-gemist': 'overstap wordt te kort' };

const vliegt = vb => vb.delen.every(d => !d.wijze || d.wijze === 'vlucht');
function vluchtRijen(o) {
  const rij = (vb, stand, titel, bedrag) => ({ soort: 'vlucht', id: o.id, titel, datum: vb.datum, tijd: vb.tijd, stand: STAND[stand] || stand, signaal: stand === 'actief' ? 'vast' : 'let-op',
    wie: vb.delen && !vliegt(vb) ? 'De vervoerder' : 'De airline', bedrag, betaald: 0, betaling: 'Oefenversie: er is niets afgerekend.', terug: 'Annuleer bij uw order; daar staat wat u volgens de voorwaarden terugkrijgt.', anders: [] });
  const terugDeel = o.terug ? (o.terugTotaal || 0) : 0;
  const uit = [rij(o.heen || o.vlucht, o.status, (o.heen && !vliegt(o.heen) ? 'Reis ' : 'Vlucht ') + o.vlucht.nummer + ' naar ' + o.vlucht.bestemming, o.totaal - terugDeel)];
  if (o.terug) uit.push(rij(o.terug, o.terugStatus, 'Terug met ' + o.terug.nummer + ' naar ' + o.terug.naar, terugDeel));
  return uit;
}
/* Alleen wat nog openstaat: ligt de kamer of de rit er, dan staat die er zelf. */
function overstapRijen(o, heel, los) {
  const uit = [], basis = { signaal: 'let-op', stand: 'nog niet geregeld', wie: null, bedrag: 0, betaald: 0, anders: [] };
  for (const [kant, vb] of [['heen', o.heen], ['terug', o.terug]]) for (const d of vb ? vb.delen : []) {
    const s = d.overstap; if (!s) continue;
    const merk = s.wissel && [s.plaats, s.wissel.van, s.wissel.naar].join('|');
    if (s.wissel && !(kant === 'heen' && heel && heel.onderdelen.some(x => x.wissel === merk && x.stand !== 'geannuleerd'))) uit.push(Object.assign({ soort: 'overstap', id: d.id + ':w', titel: 'Van ' + s.wissel.van + ' naar ' + s.wissel.naar, datum: d.vertrek.datum, betaling: 'Dit vervoer regelt u zelf.' }, basis));
    if (s.nacht && !los.some(x => x.soort === 'verblijf' && x.signaal !== 'let-op' && plaats(x.stad) === plaats(s.plaats) && x.datum <= d.vertrek.datum && x.tot >= d.vertrek.datum))
      uit.push(Object.assign({ soort: 'overstap', id: d.id + ':n', titel: 'Nacht in ' + s.plaats, datum: d.vertrek.datum, betaling: 'Kijk bij uw order welke hotels er zijn.' }, basis));
  }
  return uit;
}
module.exports = { plaats, vluchtRijen, overstapRijen };
