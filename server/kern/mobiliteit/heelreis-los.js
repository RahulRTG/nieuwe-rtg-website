/* DE HELE REIS (deelmodule): loslaten wat er al lag, als een boeking niet doorging of
   bleef hangen.

   KAN HET NIET LOS, DAN STAAT ER WAAROM. Een vlucht waarvoor is ingecheckt of die al
   weg is, annuleert RTG niet. Dat verandert niet door te wachten: de rest gaat los, de
   vlucht blijft een gewone order van het lid, en dat leest hij erbij. Weten we het niet
   (een storing), dan heet de reis `herstel` en kan het later nog eens. */
'use strict';

const BEZIG_MS = 2 * 60 * 1000;

module.exports = ({ heelStap, klok, zet, zetDeel }) => {
  const rest = r => { const d = r.onderdelen.find(x => x.stand === 'blijft'); return d ? 'De rest is losgelaten, uw vlucht niet. ' + d.uitleg : null; };

  /* Achterstevoren. Van een onderdeel dat op `bezig` bleef staan (een uitval) vragen we
     eerst of het er is. Weten we dat niet zeker, dan blijft het `bezig`. */
  async function terug(session, r) {
    let open = 0;
    for (const d of r.onderdelen.slice().reverse()) {
      if (!['klaar', 'bezig', 'vast'].includes(d.stand)) continue;
      let er = {}, uit;
      try {
        if (d.stand === 'bezig') er = await heelStap.zoek(session, r, d);
        uit = er.niets ? { ok: true } : er.error ? er : await heelStap.laatLos(session, r, Object.assign(d, er.vast));
      } catch (e) { uit = { error: 'loslaten lukte niet' }; }
      if (uit.error) open++;
      if (!uit.error || d.ref) await zetDeel(r.id, d.id, Object.assign({}, er.vast, uit.blijft ? { uitleg: uit.blijft } : {}, { stand: uit.error ? 'vast' : uit.blijft ? 'blijft' : 'los' }));
    }
    return zet(r.id, x => { x.status = open ? 'herstel' : 'mislukt'; });
  }

  /* Een boeking die bleef hangen alsnog netjes loslaten. Is dat al gebeurd en viel alleen
     het antwoord weg, dan is het nog steeds goed. */
  async function heelLoslaten(session, rid) {
    const r = await zet(rid, () => {}), klaar = x => Object.assign({ ok: true, id: rid }, rest(x) ? { blijft: rest(x) } : {});
    if (!r || r.key !== session.key) return { status: 404, error: 'Reis niet gevonden.' };
    if (r.status === 'mislukt') return Object.assign(klaar(r), { herhaald: true });
    if (r.status === 'bezig' && klok() - r.sinds < BEZIG_MS) return { status: 409, error: 'Deze reis wordt nog geboekt. Probeer het over twee minuten opnieuw.' };
    if (!['bezig', 'herstel'].includes(r.status)) return { status: 409, error: 'Bij deze reis valt niets los te laten.' };
    const na = await terug(session, r);
    return na.status === 'herstel' ? { status: 503, error: 'Nog niet alles is teruggedraaid. Probeer het later opnieuw.' } : klaar(na);
  }
  return { terug, rest, heelLoslaten };
};
