/* HET BESLUIT OP DE BALIE (./balie.js): goedkeuren, aanpassen, afwijzen en
   terugnemen. Vier regels, en ze gaan allemaal over dezelfde belofte: WAT U
   GOEDKEURT, KOMT AAN ZOALS U HET ZAG (MARKETING.md par. 1.2).

   1. DEZE TEKST. Een voorstel telt zijn versies: elke andere tekst en elk ander
      beeld is er een meer. Wie goedkeurt of aanpast zegt welke versie hij voor
      zich had; is er intussen een andere, dan 409 en niets gebeurt. Zolang er maar
      een versie is geweest hoeft dat niet, want dan bestaat er geen andere.
   2. NIETS GAAT ER STIL AF. Wat langer is dan de uitgang aanneemt, gaat niet de
      deur uit maar komt terug met het getal erbij (./uitgangregels.js).
   3. GEWEIGERD IS NIET BESLOTEN. Weigert een uitgang, dan is er niets gebeurd en
      wacht het voorstel weer, met de reden (./uitkomst.js). Gaat een uitgang stuk,
      dan antwoordt de server met een fout; met PostgreSQL is dan ook alles wat die
      uitgang al deed teruggedraaid. Een geslaagd besluit is wel een eindpunt (409).
   4. TERUG KAN ZOLANG HET NIET BUITEN IS. Een geplande post, een post die de
      PR-klok tegenhield en een concept om zelf te plaatsen mogen terug naar de
      wachtrij. Wat verstuurd of geplaatst is niet: dat staat bij een ander.

   `ctx` gaat ongezien door naar de uitgang (de route geeft de zaak en de manager
   mee). De eigenaren van de uitgangen worden aangereikt; zie de kop van ./balie.js. */
'use strict';
const { datum } = require('../../lib/klok');
const V = require('./vorm');
const U = require('./uitkomst');
const R = require('./uitgangregels');
const { OP_VERZOEK } = require('./balie-vergeten');

const MISLUKT = 'Er ging iets mis bij het uitvoeren. Kijk eerst na of het al is aangekomen; daarna kunt u het opnieuw goedkeuren.';

const nee = (error, status = 400, meer) => ({ error, status, ...meer });
const nu = () => datum().toISOString();

module.exports = ({ eigen, save, scho, uit, bron, stand, dossier, noteer, ontvangers, zetVraag }) => {
  const treffersVan = (code, v, beeld) => [...V.toets(v.concept, dossier.huidig(code), v.soort), ...R.past(v, beeld)];
  const versie = (v) => v.versie || 1;
  const rijVan = (code) => eigen.kijk('marketingbalie')[code] || [];
  const zoek = (code, id) => rijVan(code).find((x) => x.id === id);
  /* Een uitgang die wachtte komt terug op een balie die intussen vernieuwd kan zijn (het
     model legt zijn tekst in een eigen handeling vast, ./balie-plek.js). Het voorstel van
     toen is dan een losse kopie: wat daarop kwam te staan, ging verloren. */
  const vers = (code, v) => zoek(code, v.id) || v;
  /* Een uitgang die wacht (een factuur boeken wacht op de kluis) is nog bezig. In het
     geheugen en niet op het voorstel: na een herstart is er niets meer bezig. */
  const bezig = new Set();

  function anders(v, b) {
    if (versie(v) === 1 && b.versie === undefined) return null;
    return Number(b.versie) === versie(v) ? null
      : nee('Dit voorstel is intussen gewijzigd. Lees de nieuwe tekst en beslis dan.', 409, { versie: versie(v) });
  }

  /* BEELD BIJ EEN VOORSTEL. Een uitgang die beeld aanneemt zegt zelf welk
     (`uitgangen.salon.beeld`, ./beeld.js): alleen wat deze zaak NU mag gebruiken,
     met de naam van de bron en nooit die uit het verzoek. Bij goedkeuren ook voor
     beeld dat er al stond, want daarna is het voor iedereen te zien. */
  function kiesBeeld(code, v, b) {
    const kies = (uit[v.uitgang] || {}).beeld;
    const wens = b.beeld === undefined ? v.beeld : b.beeld;
    if (typeof kies !== 'function' || !wens) return { beeld: null };
    const beeld = kies(code, wens.src);
    return beeld ? { beeld } : nee('Dit beeld mag uw zaak niet gebruiken, of het staat er niet meer. Kies een ander beeld.');
  }
  function zet(v, concept, beeld) {
    const zelfde = v.concept === concept && JSON.stringify(v.beeld || null) === JSON.stringify(beeld);
    v.concept = concept;
    if (beeld || v.beeld) v.beeld = beeld;
    if (!zelfde) v.versie = versie(v) + 1;
  }

  function aanpassen(code, v, b, wie, ctx) {
    const concept = R.netjes(v.soort, scho(b.concept, V.GRENZEN.concept));
    if (!concept) return nee('Een voorstel heeft een concepttekst.');
    const lang = R.teLang(b.concept, V.GRENZEN.concept, 'Een voorstel');
    if (lang) return lang;
    const r = b.beeld === undefined ? { beeld: v.beeld || null } : kiesBeeld(code, v, b);
    if (r.error) return r;
    /* Het moment hoort niet bij de versie: wie goedkeurt zegt zelf wanneer, of laat staan wat er staat. */
    const m = b.moment === undefined ? { moment: v.moment || null } : R.momentVoor(v.uitgang, b.moment);
    if (m.error) return m;
    zet(v, concept, r.beeld);
    v.moment = m.moment;
    v.treffers = treffersVan(code, v);
    v.aangepast = { door: wie, op: nu() };
    /* Een reden zonder poging vroeg om de tekst na te lezen (./balie-vraag.js); dat is nu gedaan. */
    if (!v.poging) delete v.uitgangReden;
    if (ctx && ctx.model) v.bron.werkwijze = 'lokaal model';
    noteer(code, v, 'aangepast', wie);
    save();
    return { ok: true, voorstel: v };
  }

  function afwijzen(code, v, wie) {
    v.status = 'afgewezen';
    v.besluit = { door: wie, op: nu() };
    /* Waarom een poging niet lukte, haalt soms de woorden van de klant aan. Dat blijft niet staan. */
    delete v.uitgangReden;
    noteer(code, v, 'afgewezen', wie);
    save();
    return { ok: true, voorstel: bron(code, rijVan(code)).zicht(v) };
  }

  function goedkeuren(code, v, b, wie, ctx) {
    const r = kiesBeeld(code, v, b);
    if (r.error) return r;
    /* De huisregels en de maat opnieuw, tegen het concept en het dossier van NU. */
    const treffers = treffersVan(code, v, r.beeld);
    if (treffers.length) {
      return nee(treffers.some((t) => t.bron !== 'uitgang') ? 'Dit concept gaat tegen een regel in. Pas het aan.' : 'Zo past dit niet. Pas het aan.', 422, { treffers });
    }
    const m = R.momentVoor(v.uitgang, b.moment, v.moment);
    if (m.error) return m;
    zet(v, v.concept, r.beeld);
    v.moment = m.moment;
    v.status = 'goedgekeurd';
    v.besluit = { door: wie, op: nu() };
    const sleutel = code + ':' + v.id;
    const klaar = (x) => {
      const n = vers(code, v);
      bezig.delete(sleutel);
      if (x.ok) U.gelukt(n, x, scho); else U.nietGelukt(n, x.error, wie, nu(), scho);
      noteer(code, n, x.ok ? 'goedgekeurd' : 'niet-uitgevoerd', wie);
      if (x.nieuweVraag) zetVraag(code, n, x.nieuweVraag);
      save();
      return { ok: true, voorstel: stand(code)(n) };
    };
    const fout = (e) => {
      const n = vers(code, v);
      bezig.delete(sleutel);
      console.warn('[marketingbalie] uitgang ' + n.uitgang + ' faalde:', e && e.message);
      U.nietGelukt(n, MISLUKT, wie, nu(), scho);
      noteer(code, n, 'niet-uitgevoerd', wie);
      save();
      return nee(MISLUKT, 500, { voorstel: n });
    };
    if (V.ZELF_UITGANGEN.includes(v.uitgang)) {
      U.zelf(v);
      noteer(code, v, 'goedgekeurd', wie);
      save();
      return { ok: true, voorstel: v };
    }
    if (typeof uit[v.uitgang] !== 'function') return klaar({ error: 'deze uitgang is nog niet aangesloten op de balie' });
    /* Een draaiboek telt zijn ontvangers NU, op het moment van goedkeuren:
       wie zich intussen afmeldde, valt eruit (MARKETING.md par. 3.2). */
    const mee = v.regel ? { ...(ctx || {}), ontvangers: ontvangers ? ontvangers(code, v.regel) : [] } : ctx;
    bezig.add(sleutel);
    return U.voerUit(() => uit[v.uitgang](code, v, mee), klaar, fout);
  }

  function terugnemen(code, v, wie, ctx) {
    if (v.status !== 'goedgekeurd') return nee('Alleen een goedgekeurd voorstel kan terug naar de balie.', 409);
    if (v.concept === OP_VERZOEK) return nee('De klant liet zijn gegevens verwijderen; dit voorstel heeft geen tekst meer.', 409);
    const z = stand(code)(v);
    if (z.uitgevoerd) return nee('Dit is al naar buiten; terugnemen kan niet meer.', 409);
    if (z.gepland && z.gepland.stand !== 'weg') {
      const terug = (uit[v.uitgang] || {}).terug;
      const r = typeof terug === 'function' ? terug(code, v, ctx) : { error: 'Deze uitgang kan niets terugnemen.' };
      if (r.error) return nee(r.error, 409);
    }
    U.weerWacht(v);
    noteer(code, v, 'teruggenomen', wie);
    save();
    return { ok: true, voorstel: v };
  }

  function beslis(code, body, door, ctx) {
    const b = body || {};
    const v = zoek(code, String(b.id || ''));
    if (!v) return nee('Voorstel niet gevonden.', 404);
    const wie = scho(door, 80) || 'manager';
    if (bezig.has(code + ':' + v.id)) return nee('Dit voorstel wordt op dit moment uitgevoerd.', 409);
    if (b.actie !== 'terugnemen' && v.status !== 'wacht') return nee('Dit voorstel is al behandeld.', 409);
    if (b.actie === 'afwijzen') return afwijzen(code, v, wie);
    const gesloten = bron(code, rijVan(code)).dicht(v);
    if (gesloten) return nee(gesloten + (v.status === 'wacht' ? ' U kunt het voorstel alleen afwijzen.' : ' Terugnemen kan daarom niet.'), 409);
    if (b.actie === 'terugnemen') return terugnemen(code, v, wie, ctx);
    if (!['goedkeuren', 'aanpassen'].includes(b.actie)) return nee('Kies goedkeuren, aanpassen, afwijzen of terugnemen.');
    return anders(v, b) || (b.actie === 'aanpassen' ? aanpassen(code, v, b, wie, ctx) : goedkeuren(code, v, b, wie, ctx));
  }

  return { beslis, treffersVan };
};
