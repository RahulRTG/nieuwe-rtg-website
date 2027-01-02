/* VERSE ONDERWERPEN VOOR DE MEETWERELD: per domein een object dat langs de gewone route ontstaat, vlak voordat de
   route wordt gemeten. Vers, omdat een eerdere route hetzelfde onderwerp kan hebben gesloten.
   Een maker geeft { lijf, rol? } terug, of { fout } met het antwoord van de server: nooit stil een leeg lijf. */
'use strict';

const weigering = (wat, u) => ({ fout: wat + ' (' + (u ? u.status : 0) + '): ' + ((u && u.data && u.data.error) || 'geen herkenbaar antwoord') });

/* Een keten van stappen waarvan de eerste weigering het antwoord is. */
function keten(post) {
  return async (wat, pad, lijf, token, haal) => {
    const u = await post(pad, lijf, token), goed = u.status >= 200 && u.status < 300;
    /* Een 409 die het bestaande object noemt, wijst gewoon aan wat er al ligt. */
    const id = goed || u.status === 409 ? haal(u.data || {}) : null;
    if (!id) throw Object.assign(new Error(wat), { antwoord: weigering(wat, u) });
    return id;
  };
}

const MAKERS = [
  /* Een servicezaak: van een gewoon lid (het kantoor behandelt hem), of van de zaak zelf aan de zaakkant. */
  { raakt: pad => /^\/api\/((office|supplier)\/)?service\//.test(pad), maak: async ({ stap, tokenVoor, nr, pad }) => {
    const zaak = pad.startsWith('/api/supplier/');
    const id = await stap('servicezaak', zaak ? '/api/supplier/service/open' : '/api/service/open', { onderwerp: 'bestelling',
      titel: 'Een vraag over een bestelling', tekst: 'De levering is nog niet aangekomen.', idem: 'meetwereld-service-' + nr },
      tokenVoor(zaak ? 'supplier' : 'member'), d => (d.zaak && d.zaak.id) || d.id);
    return { lijf: { id, zaakId: id, zaak: id } };
  } },
  /* Een bureauzaak: het Lifestyle-lid vertelt een wens, het kantoor vindt hem op zijn bord. */
  { raakt: pad => pad.startsWith('/api/office/bureau/lus'), maak: async ({ stap, tokenVoor, nr }) => {
    const id = await stap('wens van het lid', '/api/member/bureau/lus/intake', { sleutel: 'meetwereld-bureauzaak-' + nr, speelruimteMin: 30,
      zin: 'Diner in Amsterdam morgen om 20:00 voor twee, geen noten' }, tokenVoor('member-signature'), d => d.zaak && d.zaak.id);
    const key = await stap('bord van het bureau', '/api/office/bureau', {}, tokenVoor('kantoor-op-naam'),
      d => ((d.zaken || []).find(z => z.id === id) || {}).key);
    return { lijf: { id, key }, rol: 'kantoor-op-naam' };
  } },
  /* Een tafel met een gerecht dat de keuken nog moet maken. */
  { raakt: pad => /^\/api\/supplier\/horeca\/(pas|gang|keuken|rekening\/regel|gast)\//.test(pad), maak: async ({ stap, tokenVoor, nr, pad }) => {
    const zaak = tokenVoor('supplier');
    const rekeningId = await stap('rekening', '/api/supplier/horeca/rekening/open', { tafel: 'meet-' + nr, gasten: 2 }, zaak, d => d.rekening && d.rekening.id);
    const regelId = await stap('gerecht', '/api/supplier/horeca/rekening/regel', { rekeningId, naam: 'Proefgerecht', prijs: 12, aantal: 1, gang: 1, station: 'keuken' },
      zaak, d => d.regel && d.regel.id);
    const lijf = { rekeningId, regelId, gang: 1 };
    if (!pad.includes('/pas/')) return { lijf: { ...lijf, stand: 'gestart' } };
    /* De pas pakt alleen een complete gang op, en loslaten kan pas als iemand hem heeft. */
    await stap('gang vrijgeven', '/api/supplier/horeca/gang/vrij', lijf, zaak, d => d.ok);
    await stap('gerecht klaar', '/api/supplier/horeca/keuken/stand', { ...lijf, stand: 'klaar' }, zaak, d => d.ok);
    if (!pad.endsWith('/pak')) await stap('gang oppakken', '/api/supplier/horeca/pas/pak', lijf, zaak, d => d.ok);
    return { lijf };
  } },
  /* Een loonrun van de zaak waarvan de proef een sessie heeft. Alleen over 2026 ligt er een regelpakket, dus na
     twaalf keer komt een maand terug en wijst de route de run aan die er al staat. */
  { raakt: pad => /^\/api\/(office|supplier)\/payroll\//.test(pad), maak: async ({ stap, tokenVoor, nr, pad }) => {
    const periode = '2026-' + String(nr % 12 + 1).padStart(2, '0');
    const runId = await stap('loonrun', '/api/office/payroll/run/open', { code: 'MERIDIAAN', periode }, tokenVoor('kantoor-op-naam'), d => (d.run && d.run.id) || d.runId);
    return { lijf: { runId, periode, code: 'MERIDIAAN' }, rol: pad.startsWith('/api/supplier/') ? 'zaak:MERIDIAAN' : undefined };
  } }
];

function maakOnderwerpen({ post, tokenVoor }) {
  let nr = 0;
  const stap = keten(post);
  return async pad => {
    const m = MAKERS.find(x => x.raakt(pad));
    if (!m) return null;
    try { return await m.maak({ stap, tokenVoor, nr: ++nr, pad }); }
    catch (e) { return e.antwoord || { fout: e.message }; }
  };
}

module.exports = { maakOnderwerpen, MAKERS };
