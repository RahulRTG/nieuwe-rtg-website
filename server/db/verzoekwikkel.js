/* Opslag, deel "wikkel": de Proxy waarmee een verzoek de gedeelde data LEEST
   zonder haar aan te raken, en waarmee elke schrijfactie in de werkkopie landt.

   WAAROM DIT APART STAAT. verzoekcontext.js gaat over de LEVENSLOOP van een
   verzoek -- beginnen, markeren, verzamelen, commit. Dit gaat over hoe een
   object eruitziet zolang dat verzoek loopt. Ze zijn uit elkaar gehaald toen de
   wikkellaag werd verbouwd (9 september 2026) en het bestand daarmee over de
   10 kB van keuringsregel 13 ging. */
'use strict';

/* HOE JE AAN EEN WIKKEL VRAAGT WAT HIJ ECHT IS.

   Hier stond `const PROXY_INFO = new WeakMap()`: een tabel die zolang het
   PROCES leeft elke wikkel onthoudt, met een entry per gewikkeld object per
   verzoek. Op 9 september 2026 liep de server op 100M leden daarop vast --
   100% CPU op de hoofddraad, RSS bevroren op 5.470.060 kB, en vier
   stack-monsters achter elkaar in `WeakCollectionSet -> Put -> Rehash`. Een
   ephemeron-tabel wordt pas opgeruimd bij een MAJOR GC; op een heap van een
   gigabyte is die zeldzaam, dus de tabel groeit door en elke rehash loopt hem
   helemaal langs.

   Een wikkel weet zelf wat hij is. Deze sleutel vraagt het hem rechtstreeks:
   geen tabel, geen groei, geen rehash. Het symbool is module-privé, dus geen
   enkele aanroeper kan hem noemen of tegenkomen -- hij staat niet in
   ownKeys(), niet in has() en niet in een descriptor. */
const ACTUEEL = Symbol('rtg.verzoekcontext.actueel');
// En uit welke collectie en welke versie daarvan hij komt; even prive.
const HERKOMST = Symbol('rtg.verzoekcontext.herkomst');

/* De drie dingen die deze laag van de verzoekcontext nodig heeft, en verder
   niets: waar het vak van een sleutel woont, het vak van een oudere versie, en of er
   nog gemuteerd mag worden. Ze komen als parameter binnen, zodat er geen kringverwijzing ontstaat. */
module.exports = function maakWikkel({ vakVoor, bijStam, eisMutatieOpen }) {

  function losWaarde(v) {
    if (!v || typeof v !== 'object') return v;
    /* Een gewone waarde kent dit symbool niet, een wikkel geeft zijn werkkopie. Is er
       nog geen (het object komt uit een andere collectie), dan blijft de wikkel staan:
       uitgepakt zou hier het GEDEELDE object komen te hangen, en de volgende
       schrijfactie trof dan iedereen, zonder commit. */
    const kopie = v[ACTUEEL];
    return kopie === undefined ? v : kopie;
  }

  /* EEN VERWIJZING HOORT BIJ DE VERSIE WAARUIT ZIJ GELEZEN IS.

     Een commit van een ander verzoek vervangt een collectie. Wie tussen lezen en
     schrijven op iets wacht, houdt daarna een object vast dat in de huidige versie
     niet voorkomt. Zijn schrijfactie viel dan terug op de WORTEL van de collectie:
     een bericht van een zaak werd een rij tussen de zaken, en van een lijst van
     vijf bleven er drie over.

     Daarom weet een handler uit welke versie (`stam`) zijn objecten komen. Staat
     het object nog in de huidige versie, dan komt de werkkopie daaruit. Zo niet,
     dan uit de stam: de commit legt de wijziging dan naast het werk van de ander.
     Schreef het verzoek al in een andere versie, dan komt er een tweede werkkopie
     naast (./verzoekwijziging.js). Is er nergens een plek, dan is dat een botsing
     en geen gok. */
  function verouderd(ctx, sleutel) {
    const e = Object.assign(new Error('De collectie ' + sleutel +
      ' is tijdens dit verzoek gewijzigd; opnieuw laden is vereist.'), { code: 'PG_REQUEST_CONFLICT' });
    // Ook een handler die deze fout opvangt, mag er geen 200 van maken.
    if (!ctx.hardeFout) ctx.hardeFout = e;
    return e;
  }

  // Uit welke versie van deze collectie een waarde komt: een wikkel, of een gewone lijst of kaart met wikkels erin.
  function stamVan(v, sleutel) {
    const van = (x) => { const h = x && typeof x === 'object' && x[HERKOMST]; return h && h.sleutel === sleutel ? h.stam : undefined; };
    let stam = van(v);
    for (const k of stam || !v || typeof v !== 'object' ? [] : Object.keys(v)) if ((stam = van(v[k]))) break;
    return stam;
  }

  /* EEN HANDLER PER VAK, NIET PER OBJECT (en een per versie die het verzoek zag).

     Hier werd per gewikkeld object een verse handler gebouwd: negen traps, elk
     een eigen closure, plus `actueel` en `pak` -- twaalf functieobjecten per
     gewikkeld object per verzoek. Bij 100M leden is dat de dominante allocatie
     van een leesverzoek: gemeten op 12 rondes van 1500 verzoeken met 900 MB
     ballast schommelde dezelfde vaste belasting tussen 7,8 en 30 seconden per
     ronde, met een heap van 1,7 tot 4,1 GB.

     Het kon altijd al met één handler: een trap krijgt zijn DOELWIT als eerste
     argument mee, en dat doelwit ís `origineel`. De handler hoeft dat dus niet
     in een closure te bewaren. Wat hij wel per aanroep moet opzoeken is het
     VAK -- dat ontstaat pas bij de eerste schrijfactie, en de oude code loste
     dat op met een gelegenheids-object met getters (zie wortelVoor). Op de
     sleutel opzoeken doet hetzelfde en is er één begrip minder. */
  function handlerVoor(ctx, sleutel, stam) {
    // Zwak op de stam: een stroom die uren open staat, houdt geen oude versie vast.
    let versies = ctx.handlers.get(sleutel);
    if (!versies) { versies = new WeakMap(); ctx.handlers.set(sleutel, versies); }
    const bestaand = versies.get(stam);
    if (bestaand) return bestaand;

    /* Vóór de eerste schrijfactie bestaat het vak nog niet; dan is er ook niets
       gekloond en is het doelwit zelf de actuele waarde. */
    const levend = () => ctx.vakken.get(sleutel);
    /* Een rij van voor een vroege commit staat in het vak dat toen is losgelaten (./verzoekwijziging.js). */
    const vakMet = (t) => {
      const v = levend();
      if (!ctx.eerder || (v && v.heen.has(t))) return v;
      return (ctx.eerder.get(sleutel) || []).find((e) => e.heen.has(t)) || v;
    };
    const actueel = (t) => { const v = vakMet(t); return (v && v.heen.get(t)) || t; };

    /* Waarheen een schrijfactie gaat: de werkkopie van dit doelwit. vakVoor() zet
       het vak zelf al in ctx.vakken. Na het verzoek telt een schrijfactie niet
       meer mee; die gaat, als voorheen, nergens heen. */
    const doel = (t) => {
      const al = vakMet(t);
      if (al && al.heen.has(t)) return al.heen.get(t);
      const eerste = !levend();
      let f = vakVoor(ctx, sleutel);
      if (!f.heen.has(t) && f.origineel !== stam) {
        if (eerste) ctx.vakken.delete(sleutel);
        if (eerste || ctx.open) f = bijStam(ctx, sleutel, stam);
      }
      if (f.heen.has(t)) return f.heen.get(t);
      if (!ctx.open) return {};
      throw verouderd(ctx, sleutel);
    };

    const herkomst = { sleutel, stam };
    const handler = { __proto__: null, // erft geen val van Object.prototype
      preventExtensions() { return false; }, // bevriezen trof anders het gedeelde object (./verzoekcontext.js)
      get(t, p, r) {
        const echt = vakMet(t), kopie = echt && echt.heen.get(t);
        if (p === ACTUEEL) return kopie;
        if (p === HERKOMST) return herkomst;
        const v = Reflect.get(kopie || t, p, r);
        if (!v || typeof v !== 'object') return v;
        /* Zolang het doelwit zelf niet gekopieerd is, komt `v` rechtstreeks uit de
           gedeelde objectgraaf en moet ieder niveau gewikkeld blijven. Na de kopie
           herkennen heen/terug welke clone nog bij zo'n oud object hoort. Een nieuw
           object dat de request zelf invoegde staat niet in die kaarten en is al
           veilig. */
        if (!kopie) return objectProxy(ctx, sleutel, v, stam);
        const oud = echt.terug.get(v) || v;
        return echt.heen.has(oud) ? objectProxy(ctx, sleutel, oud, echt.origineel) : v;
      },
      set(t, p, v) { eisMutatieOpen(ctx); return Reflect.set(doel(t), p, losWaarde(v)); },
      deleteProperty(t, p) { eisMutatieOpen(ctx); return Reflect.deleteProperty(doel(t), p); },
      defineProperty(t, p, d) {
        eisMutatieOpen(ctx);
        // Zonder prototype: een setter of getter value ERBIJ op Object.prototype doet niet mee.
        const x = { __proto__: null, ...d }, kopie = doel(t);
        if ('value' in x) x.value = losWaarde(x.value);
        return Reflect.defineProperty(kopie, p, x);
      },
      ownKeys(t) { return Reflect.ownKeys(actueel(t)); },
      has(t, p) { return Reflect.has(actueel(t), p); },
      getOwnPropertyDescriptor(t, p) { return Reflect.getOwnPropertyDescriptor(actueel(t), p); },
      getPrototypeOf(t) { return Reflect.getPrototypeOf(actueel(t)); }
    };
    versies.set(stam, handler);
    return handler;
  }

  function objectProxy(ctx, sleutel, origineel, stam) {
    let kaart = ctx.proxies.get(sleutel);
    if (!kaart) { kaart = new WeakMap(); ctx.proxies.set(sleutel, kaart); }
    const bestaand = kaart.get(origineel);
    if (bestaand) return bestaand;
    const proxy = new Proxy(origineel, handlerVoor(ctx, sleutel, stam));
    kaart.set(origineel, proxy);
    return proxy;
  }

  return { losWaarde, objectProxy, stamVan };
};
