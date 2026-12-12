'use strict';

/* Toelaten en schorsen is een besluit van RTG. De aanvraag en identiteit blijven
   bij uitgevers.js; gevolgen voor apps lopen via de bestaande intrekking. */
module.exports = function maakUitgeversBesluit({ S, save, nu, boek, uitgever, publiekU, intrekkenApp, STATUS_UITGEVER }) {
  /* De mens van RTG beslist. `door` is wie er tekent en gaat mee het journaal in;
     een besluit zonder naam is een besluit dat niemand heeft genomen. */
  function uitgeverBesluit({ org, besluit, reden, door, doorKey }) {
    const u = uitgever(org);
    if (!u) return { status: 404, error: 'Deze uitgever bestaat niet.' };
    if (!STATUS_UITGEVER.includes(besluit) || besluit === 'aangevraagd') return { status: 400, error: 'Een besluit is toegelaten, geweigerd of geschorst.' };
    const wie = String(door || '').trim().slice(0, 80);
    if (!wie) return { status: 400, error: 'Zet je naam erbij: een besluit over een uitgever hoort een mens te hebben genomen.' };
    if (besluit !== 'toegelaten' && String(reden || '').trim().length < 5) return { status: 400, error: 'Een weigering of schorsing draagt een reden; die krijgt de uitgever te lezen.' };
    u.status = besluit;
    u.reden = besluit === 'toegelaten' ? null : String(reden || '').trim().slice(0, 400);
    u.besloten = { door: wie, at: nu() };
    /* Een geschorste uitgever verliest zijn etalage onmiddellijk. Zou dat pas bij
       de volgende publicatie gebeuren, dan blijft een app van een partij waar we
       net afscheid van namen gewoon draaien bij de leden. */
    let gevallen = 0;
    if (besluit !== 'toegelaten') {
      for (const a of Object.values(S().apps)) {
        if (a.org !== u.org || !a.live) continue;
        // Dezelfde weg als afzonderlijk intrekken: tijdlijn en teruggaverecht
        // horen ook bij een schorsing. Er bestaat geen tweede intrekimplementatie.
        const r = intrekkenApp({ sleutel: a.sleutel, door: wie, doorKey,
          reden: 'de uitgever is ' + besluit + ': ' + u.reden });
        if (!r.ok) return r;
        gevallen++;
      }
    }
    boek('uitgever-' + besluit, u.org, wie, { reden: u.reden, appsGevallen: gevallen, intern: doorKey ? { doorKey } : null });
    save();
    return { status: 200, ok: true, uitgever: publiekU(u), appsGevallen: gevallen };
  }

  return { uitgeverBesluit };
};
