/* RTG Vracht, DE ONTVANGER. De expediteur had een bord en de klant een code, maar
   nergens een scherm, geen bericht, en geen antwoord op "dit is kapot" of "dit neem
   ik niet aan". Een lid koppelt een zending met zijn volgcode aan zijn account; dan
   ziet hij haar bij Mijn bestellingen, hoort hij elke stap, en kan hij weigeren en
   schade melden. De vervoerder antwoordt. Komen zij er niet uit, dan is er de
   klachtweg van RTG (./ledenbalie-klacht.js): die vindt de zending via dezelfde lijst.

   - Koppelen vraagt een GELDIGE volgcode, en een zending heeft een ontvanger. Zat de
     verkeerde eraan, dan maakt de vervoerder hem los; niet meer als er al geweigerd
     of geklaagd is, want dan zou een zaak een melding kunnen laten verdwijnen.
   - De vervoerder ziet een codenaam. De lidsleutel gaat nooit naar een scherm.
   - In het logboek (dat iedereen met de code leest) staat DAT er iets gemeld is, niet wat.
   - Geld komt hier niet voor: wie de schade betaalt, is tussen hen beiden. */
'use strict';

const KLAAR = ['afgeleverd', 'geweigerd', 'retour'];
const MIJN = '/apps/mijnmall.html#vracht', BORD = '/apps/leverancier.html#tab=vracht';

module.exports = ({ bak, metKaart, vindOpCode, projectie, voer, meld, schoon, nu, bel }) => {
  const over = z => 'zending ' + z.ref;
  const naarZaak = (zaak, title, body) => { if (bel.zaak) bel.zaak(zaak, { icon: 'logistiek', title, body, link: BORD }); };
  function naarOntvanger(bericht) {
    if (!bericht || !bericht.key || !bel.lid) return;
    bel.lid(bericht.key, { icon: 'logistiek', title: 'Uw zending ' + bericht.ref, body: bericht.tekst, link: MIJN });
  }
  const mijn = (kaart, key) => Object.entries(kaart || {}).flatMap(([zaak, lijst]) =>
    (Array.isArray(lijst) ? lijst : []).filter(z => z && z.ontvanger && z.ontvanger.key === key).map(z => ({ zaak, z })));
  const beeld = ({ zaak, z }) => ({ ...projectie(z), inhoud: z.inhoud, vervoerder: bel.naam(zaak),
    weigering: z.weigering || null, schade: z.schade || [],
    magWeigeren: !KLAAR.includes(z.status), magSchade: z.status === 'afgeleverd' && !(z.schade || []).some(s => !s.antwoord) });

  /* Een stap van het lid: opzoeken in ZIJN zendingen, doen, en pas na het vastleggen
     bellen. `stap` geeft { fout } of { al } of het bericht aan de zaak. */
  async function doe(key, ref, stap) {
    let na = null;
    const r = await metKaart(kaart => {
      na = null;
      const rij = mijn(kaart, key).find(x => x.z.ref === String(ref || ''));
      if (!rij) return { status: 404, error: 'Deze zending vinden wij niet bij u.' };
      const uit = stap(rij.z);
      if (uit.fout) return { status: 409, error: uit.fout };
      if (!uit.al) na = { zaak: rij.zaak, ...uit };
      return { ok: true, ...(uit.al ? { al: true } : {}), ...(uit.los ? {} : { zending: beeld(rij) }) };
    });
    if (na) naarZaak(na.zaak, na.title, na.body);
    return r;
  }

  async function koppel(lid, code) {
    let nieuw = null;
    const r = await metKaart(kaart => {
      nieuw = null;
      const rij = vindOpCode(kaart, code);
      if (!rij) return { status: 404, error: 'Geen actieve zending gevonden op deze volgcode.' };
      const { z } = rij;
      if (z.ontvanger && z.ontvanger.key !== lid.key) return { status: 409, error: 'Deze zending hoort al bij een ander account. Vraag de vervoerder om dat los te maken.' };
      if (!z.ontvanger) { z.ontvanger = { key: lid.key, codenaam: lid.codenaam, at: nu() }; nieuw = rij; }
      return { ok: true, zending: beeld(rij) };
    });
    if (nieuw) naarZaak(nieuw.zaak, 'De ontvanger volgt ' + over(nieuw.z), lid.codenaam + ' krijgt vanaf nu bericht bij elke stap.');
    return r;
  }

  const lijst = key => metKaart(kaart => ({ ok: true, zendingen: mijn(kaart, key).map(beeld) }));

  const los = (key, ref) => doe(key, ref, z => { delete z.ontvanger;
    return { los: true, title: 'Ontvanger volgt niet meer', body: 'De ontvanger van ' + over(z) + ' krijgt geen berichten meer.' }; });

  function weiger(key, ref, reden) {
    const t = schoon(reden, 300);
    if (!t) return { status: 400, error: 'Schrijf op waarom u de zending weigert.' };
    return doe(key, ref, z => {
      if (z.status === 'geweigerd') return { al: true };
      if (KLAAR.includes(z.status)) return { fout: 'Deze zending is al afgehandeld. Is er iets kapot, meld dan schade.' };
      zetWeigering(z, t, 'ontvanger');
      return { title: 'Zending geweigerd', body: 'De ontvanger weigert ' + over(z) + '. Lees de reden en kies: terug naar de afzender, of opnieuw aanbieden.' };
    });
  }
  function zetWeigering(z, reden, door) {
    z.weigering = { reden, door, at: nu(), vorige: z.status, antwoord: null };
    z.status = 'geweigerd';
    meld(z, 'Zending geweigerd; zij staat stil tot de vervoerder antwoordt.');
  }

  function schade(key, ref, tekst) {
    const t = schoon(tekst, 600);
    if (!t) return { status: 400, error: 'Beschrijf wat er kapot is of ontbreekt.' };
    return doe(key, ref, z => {
      const rij = Array.isArray(z.schade) ? z.schade : [];
      if (rij.some(s => s.tekst === t)) return { al: true };
      if (z.status !== 'afgeleverd') return { fout: 'Schade melden kan nadat de zending is afgeleverd. Neemt u haar niet aan, weiger haar dan.' };
      if (rij.some(s => !s.antwoord)) return { fout: 'Uw vorige melding wacht nog op antwoord van de vervoerder.' };
      if (rij.length >= 10) return { fout: 'Er staan al tien meldingen bij deze zending. Dien een klacht in.' };
      z.schade = rij.concat({ tekst: t, at: nu(), antwoord: null });
      meld(z, 'De ontvanger heeft schade gemeld.');
      return { title: 'Schade gemeld', body: 'De ontvanger meldt schade bij ' + over(z) + '. Lees de melding en geef antwoord.' };
    });
  }

  /* DE KANT VAN DE VERVOERDER, onder dezelfde opdrachtsleutel als zijn andere stappen.
     Elke keus vraagt een tekst: de ontvanger leest hem. */
  function antwoord(zaak, { id, wat, tekst, idem } = {}) {
    const t = schoon(tekst, 600);
    if (!t && wat !== 'loskoppelen') return { status: 400, error: 'Schrijf een antwoord. De ontvanger leest dit.' };
    const mis = error => ({ status: 409, error });
    const stappen = {
      weigering: z => {
        if (z.status !== 'aangekomen') return mis('Een weigering aan de deur kan pas als de zending is aangekomen.');
        zetWeigering(z, t, 'vervoerder');
      },
      opnieuw: z => {
        if (z.status !== 'geweigerd') return mis('Deze zending is niet geweigerd.');
        Object.assign(z.weigering, { antwoord: t, besluit: 'opnieuw', beantwoord: nu() });
        z.status = z.weigering.vorige;
        meld(z, 'De vervoerder biedt de zending opnieuw aan.');
      },
      retour: z => {
        if (z.status !== 'geweigerd') return mis('Deze zending is niet geweigerd.');
        Object.assign(z.weigering, { antwoord: t, besluit: 'retour', beantwoord: nu() });
        z.status = 'retour';
        meld(z, 'De zending gaat terug naar de afzender.');
      },
      schade: z => {
        const open = (z.schade || []).find(s => !s.antwoord);
        if (!open) return mis('Er staat geen schademelding open.');
        Object.assign(open, { antwoord: t, beantwoord: nu() });
        meld(z, 'De vervoerder heeft geantwoord op de schademelding.');
      },
      loskoppelen: z => {
        if (!z.ontvanger) return mis('Er is geen ontvanger gekoppeld.');
        if (z.weigering || (z.schade || []).length) return mis('Deze ontvanger heeft al iets gemeld en blijft gekoppeld.');
        meld(z, 'De ontvanger is losgekoppeld.');
        delete z.ontvanger;
      }
    };
    if (!Object.prototype.hasOwnProperty.call(stappen, wat)) return { status: 400, error: 'Kies wat u wilt doen.' };
    return voer(zaak, id, 'ontvanger-' + wat, idem, { id, wat, tekst: t }, z => stappen[wat](z) || null);
  }

  /* Het lid is weg (kern/vergeten/bestellingen.js): de zending is van de vervoerder en
     blijft, wat het lid schreef en wie hij was gaat eruit. */
  function ontvangerVergeet(key) {
    const { OP_VERZOEK } = require('../lib/heelnaam');
    const rijen = mijn(bak(), key);
    for (const { z } of rijen) {
      if (z.weigering && z.weigering.door === 'ontvanger') z.weigering.reden = OP_VERZOEK;
      for (const s of z.schade || []) s.tekst = OP_VERZOEK;
      delete z.ontvanger;
    }
    return rijen.length;
  }

  return { koppel, lijst, los, weiger, schade, antwoord, naarOntvanger, ontvangerVergeet };
};
