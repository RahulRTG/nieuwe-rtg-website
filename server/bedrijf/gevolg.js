/* ============================================================================
   RTG Werk OS (deellaag): WAT GEBEURT ER ALS -- de gevolgsimulatie.

   WAAROM DIT GEEN WRAPPER OM HET DOSSIER IS, en dat is de hele
   bestaansreden. `/api/bedrijf/dossier` beantwoordt een vraag over een OBJECT:
   wat weten we ervan, wie verwijst ernaar, wat is de tijdlijn. Dat is niet
   dezelfde vraag als deze. Wie overweegt een medewerker uit dienst te zetten,
   wil niet weten wie er naar hem verwijst -- hij wil weten wat er NIET AF komt
   als hij het doet: welke taken zonder eigenaar achterblijven, welke andere
   taken daarop wachten, en welk besluit blijft hangen omdat de stem ontbreekt.

   Het verschil zit in de richting. Het dossier kijkt naar binnen (wat hoort bij
   dit object); dit kijkt vooruit (wat breekt er als het weg is). Daarom zit de
   waarde niet in `raakt` maar in `blijftOpen`: de eerste lijst is te maken uit
   de graaf, de tweede vraagt dat je per soort weet wat "af" betekent.

   DRIE REGELS

   1. SIMULEREN VERANDERT NIETS. Geen enkele tak hier schrijft; er is niet eens
      een save(). Een simulatie met een bijwerking is de duurste soort bug, want
      juist deze knop drukt iemand in om te KIJKEN.
   2. WAT NIET GEREKEND WORDT, STAAT ER MET NAAM. Kosten, contracten, controls
      en een rollback bestaan hier niet, en een simulatie die daarover zwijgt
      leest als een volledige impactanalyse. Ze staan in `nietGerekend`.
   3. HIJ VOLGT DE RECHTEN. Wie het recht `mens` mist, ziet de mensenkant niet;
      wie `project` mist, ziet de takenkant niet. Zo blijft dit dezelfde
      werkruimte als de rest van het Werk OS en geen achterdeur eromheen.
   ========================================================================== */
'use strict';

const NIET_GEREKEND = [
  { wat: 'kosten', reden: 'Er is geen kostprijs per werkruimte-object, dus elk bedrag hier zou verzonnen zijn.' },
  { wat: 'contracten', reden: 'De contractbibliotheek weet niet welk contract aan welk project of welke persoon hangt.' },
  { wat: 'controls', reden: 'CONTROLS.json meet het platform en niet de objecten van een klant.' },
  { wat: 'terugdraaien', reden: 'Er is geen rollback: wat u hierna met de hand doet, draait u ook met de hand terug.' }
];

module.exports = (sctx) => {
  const { app, schoon, werkPoort, eigenVeld } = sctx;

  const leeg = (o) => Object.values(o || {});
  const open = (t) => t && t.kolom !== 'klaar' && t.kolom !== 'afgerond';

  /* Bij hem: op ID als dat er is, en alleen dan op naam als er GEEN id is
     vastgelegd (wieis.js zet er geen als de naam dubbel of onbekend is). Zo
     wint de sleutel altijd van de naam, en verdwijnt een rij van voor die
     laag toch niet uit de telling. */
  const bijHem = (rij, l, veld) => rij[veld + 'Id'] ? rij[veld + 'Id'] === l.id : rij[veld] === l.naam;

  const { lidWeg } = require("./uitdienst-gevolg")({ eigenVeld, leeg, open, bijHem });

  /* ---------- een project stopt ---------- */
  function projectWeg(w, rechten, projectId) {
    if (!(rechten === true || rechten.includes('project')))
      return { error: 'Daar heeft u het recht "project" voor nodig.', status: 403, recht: 'project' };
    const p = eigenVeld(w.projecten || {}, projectId);
    if (!p) return { error: 'Dat project kennen we niet.', status: 404 };

    const taken = leeg(w.taken).filter(t => t.projectId === p.id);
    const openTaken = taken.filter(open);
    const ids = new Set(taken.map(t => t.id));
    const buiten = leeg(w.taken).filter(t => t.projectId !== p.id && open(t) && (t.wachtOp || []).some(x => ids.has(x)));

    const blijftOpen = [];
    if (openTaken.length) blijftOpen.push({ soort: 'taak', aantal: openTaken.length,
      wat: 'in dit project en niet af', voorbeelden: openTaken.slice(0, 5).map(t => t.titel) });
    if (buiten.length) blijftOpen.push({ soort: 'taak', aantal: buiten.length,
      wat: 'BUITEN dit project die op werk hierbinnen wachten -- die vallen stil',
      voorbeelden: buiten.slice(0, 5).map(t => t.titel) });

    return { ok: true, wijziging: 'project.stop', over: { soort: 'project', id: p.id, naam: p.naam },
      raakt: [{ soort: 'taak', aantal: taken.length, wat: 'horen bij dit project' }], blijftOpen };
  }

  /* ---------- de hele werkruimte gaat dicht ---------- */
  function ruimteWeg(w, rechten) {
    const mag = (r) => rechten === true || rechten.includes(r);
    const actief = leeg(w.leden).filter(l => l.status === 'actief');
    const raakt = [{ soort: 'lid', aantal: actief.length, wat: 'verliezen hun toegang' }];
    const blijftOpen = [];
    const tel = (recht, bak, filter, wat) => {
      if (!mag(recht)) return;
      const n = leeg(w[bak]).filter(filter).length;
      raakt.push({ soort: bak, aantal: leeg(w[bak]).length, wat: 'gaan mee in de uitvoer' });
      if (n) blijftOpen.push({ soort: bak, aantal: n, wat });
    };
    tel('project', 'taken', open, 'niet af');
    tel('service', 'tickets', t => t.status !== 'gesloten', 'open');
    tel('besluit', 'besluiten', b => b.status === 'advies' || b.status === 'stemmen', 'nog niet genomen');
    tel('recht', 'contracten', c => c.status === 'actief', 'lopen nog');
    return { ok: true, wijziging: 'werkruimte.sluiten', over: { soort: 'werkruimte', id: w.code, naam: w.naam },
      raakt, blijftOpen };
  }

  app.post('/api/bedrijf/gevolg', (req, res) => {
    const g = werkPoort(req, res); if (!g) return;
    const rechten = g.directie ? true : g.rechten;
    const wijziging = schoon(req.body.wijziging, 40);

    let uit;
    if (wijziging === 'lid.uit-dienst') uit = lidWeg(g.w, rechten, String(req.body.lidId || ''));
    else if (wijziging === 'project.stop') uit = projectWeg(g.w, rechten, String(req.body.projectId || ''));
    else if (wijziging === 'werkruimte.sluiten') uit = ruimteWeg(g.w, rechten);
    else return res.status(400).json({ error: 'Kies een wijziging: lid.uit-dienst, project.stop of werkruimte.sluiten.',
      kan: ['lid.uit-dienst', 'project.stop', 'werkruimte.sluiten'],
      let: 'De lijst is kort en gesloten: per wijziging moet iemand weten wat "af" betekent voor elke soort, en dat is niet uit de graaf af te leiden.' });

    if (uit.error) return res.status(uit.status || 400).json(uit);
    res.json(Object.assign(uit, {
      nietGerekend: NIET_GEREKEND,
      let: 'Er is NIETS veranderd; dit is een vooruitblik. `blijftOpen` is het deel dat ertoe doet: ' +
        'wat er na deze wijziging zonder eigenaar of zonder afronding achterblijft. ' +
        'Wat er niet in staat, staat in nietGerekend.'
    }));
  });
};
