/* Leren-projecten: samen aan een project werken (uitnodigen, taken,
   notities) en de AI die een projectplan voorstelt. nodigUit komt via de
   context binnen nadat kern/leren.js het overhoordeel heeft gemount. */
const { isAiVrij } = require('../../lib/ai-vrij');
const { eigenVeld } = require('../util');
const { vasteTaken, takenVoorSjabloon, handmatigeProjectkaart } = require('./projecten-plan');

module.exports = (ctx) => {
  const { db, save, crypto, codenaamVan, zijnVrienden, socialZoek, isGeblokkeerd, sociaalRate, sseToCustomer, anthropic, leeftijdInstr,
    rid, nu, schoon, L, schud, opruimen, seintje, norm } = ctx;
  const { nodigUit } = ctx;
  function projectenVan(mij) {
    const alle = Object.values(L().projecten);
    return { status: 200,
      projecten: alle.filter(p => p.leden.includes(mij)).map(p => ({ id: p.id, titel: p.titel, wat: p.wat, leden: p.leden.map(codenaamVan),
        taken: p.taken.length, af: p.taken.filter(t => t.af).length, at: p.at }))
        .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 20),
      uitnodigingen: alle.filter(p => p.uitgenodigd.includes(mij)).map(p => ({ id: p.id, titel: p.titel, van: codenaamVan(p.door) })) };
  }
  function projectMaak(mij, { titel, wat }) {
    titel = schoon(titel, 80);
    if (!titel) return { status: 400, error: 'Geef je project een naam (bijv. "Spreekbeurt over dolfijnen").' };
    if (Object.values(L().projecten).filter(p => p.door === mij).length >= 20) return { status: 400, error: 'Je hebt al twintig projecten; rond er eerst een af.' };
    const p = { id: rid(5), titel, wat: schoon(wat, 300), door: mij, leden: [mij], uitgenodigd: [], taken: [], notities: [], at: nu() };
    L().projecten[p.id] = p; save();
    return { status: 200, ok: true, id: p.id };
  }
  async function projectUitnodig(mij, { id, vrienden, codenamen }) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.leden.includes(mij)) return { status: 404, error: 'Dit project bestaat niet (meer).' };
    if (p.leden.length + p.uitgenodigd.length >= 6) return { status: 400, error: 'Een project heeft hooguit zes deelnemers.' };
    const wie = await nodigUit(mij, vrienden, codenamen, 6 - p.leden.length - p.uitgenodigd.length, 'project-uitnodiging');
    if (wie.error) return wie.error;
    if (!wie.uitgenodigd.length) return { status: 400, error: 'Nodig minstens een projectmaatje uit (vriend of codenaam).' };
    for (const h of wie.uitgenodigd) if (!p.leden.includes(h) && !p.uitgenodigd.includes(h)) { p.uitgenodigd.push(h); seintje(h, 'project', p.id); }
    save();
    return { status: 200, ok: true };
  }
  function projectAntwoord(mij, id, akkoord) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.uitgenodigd.includes(mij)) return { status: 404, error: 'Deze uitnodiging is er niet meer.' };
    p.uitgenodigd = p.uitgenodigd.filter(h => h !== mij);
    if (akkoord === true) p.leden.push(mij);
    save();
    p.leden.forEach(sp => seintje(sp, 'project', p.id));
    return { status: 200, ok: true, lid: akkoord === true };
  }
  function projectStaat(mij, id) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.leden.includes(mij)) return { status: 404, error: 'Dit project bestaat niet (meer).' };
    return { status: 200, project: { id: p.id, titel: p.titel, wat: p.wat, ikMaakte: p.door === mij,
      leden: p.leden.map(codenaamVan), wachtOp: p.uitgenodigd.length,
      taken: p.taken, notities: p.notities.slice(-60), mijnCodenaam: codenaamVan(mij) } };
  }
  function projectWeg(mij, id) {
    const p = eigenVeld(L().projecten, id);
    if (!p || p.door !== mij) return { status: 404, error: 'Alleen wie het project startte kan het opruimen.' };
    delete L().projecten[String(id)]; save();
    return { status: 200, ok: true };
  }
  function taakMaak(mij, { id, tekst }) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.leden.includes(mij)) return { status: 404, error: 'Dit project bestaat niet (meer).' };
    tekst = schoon(tekst, 140);
    if (!tekst) return { status: 400, error: 'Wat moet er gebeuren?' };
    if (p.taken.length >= 40) return { status: 400, error: 'Veertig taken is echt genoeg; vink er eerst wat af.' };
    p.taken.push({ id: rid(3), tekst, wie: null, af: false, bron: 'lid' }); save();
    return { status: 200, ok: true };
  }
  function taakZet(mij, { id, taakId, af, claim }) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.leden.includes(mij)) return { status: 404, error: 'Dit project bestaat niet (meer).' };
    const t = p.taken.find(x => x.id === String(taakId || ''));
    if (!t) return { status: 404, error: 'Deze taak is er niet meer.' };
    if (claim === true) t.wie = codenaamVan(mij);
    if (claim === false) t.wie = null;
    if (af === true || af === false) t.af = af;
    save();
    p.leden.filter(sp => sp !== mij).forEach(sp => seintje(sp, 'project', p.id));
    return { status: 200, ok: true };
  }
  function notitie(mij, { id, tekst }) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.leden.includes(mij)) return { status: 404, error: 'Dit project bestaat niet (meer).' };
    tekst = schoon(tekst, 500);
    if (!tekst) return { status: 400, error: 'Schrijf eerst iets op.' };
    p.notities.push({ id: rid(3), van: codenaamVan(mij), tekst, at: nu() });
    if (p.notities.length > 200) p.notities.shift();
    save();
    p.leden.filter(sp => sp !== mij).forEach(sp => seintje(sp, 'project', p.id));
    return { status: 200, ok: true };
  }
  async function projectAi(mij, { id, groep, sjabloon }) {
    const p = eigenVeld(L().projecten, id);
    if (!p || !p.leden.includes(mij)) return { status: 404, error: 'Dit project bestaat niet (meer).' };
    if (!sociaalRate(mij, 'leren-ai', 30, 3600000)) return { status: 429, error: 'Rustig aan; probeer het over een uurtje weer.' };
    const afgebakend = sjabloon !== undefined;
    let plan = afgebakend ? takenVoorSjabloon(sjabloon) : null;
    if (afgebakend && !plan) return { status: 422, error: 'Kies presentatie, verslag of bouwen. Er zijn geen taken toegevoegd.' };
    let bron = plan ? 'gecontroleerd-projectsjabloon' : null;
    if (!plan && anthropic && !isAiVrij()) {
      try {
        const r = await anthropic.messages.create({ model: 'claude-opus-4-8', max_tokens: 600,
          system: 'Je helpt kinderen en gezinnen een project in behapbare taken te verdelen. Concreet, kort, doe-taal. ' + (leeftijdInstr ? leeftijdInstr(groep) : ''),
          messages: [{ role: 'user', content: 'Project: "' + p.titel + '". ' + (p.wat ? 'Omschrijving: ' + p.wat + '. ' : '') + 'Stel 5 tot 7 taken voor. Antwoord ALLEEN met een JSON-array van strings.' }] });
        const tekst = (r.content || []).map(b => b.text || '').join('');
        const m = tekst.match(/\[[\s\S]*\]/);
        if (m) {
          plan = JSON.parse(m[0]).map(t => schoon(t, 140)).filter(Boolean).slice(0, 8);
          if (plan.length) bron = 'model';
        }
      } catch (e) { /* val terug op een gecontroleerd vast sjabloon */ }
    }
    if (!plan || !plan.length) {
      plan = vasteTaken(p);
      if (!plan) return handmatigeProjectkaart(p);
      bron = 'gecontroleerd-projectsjabloon';
    }
    const bestaand = new Set(p.taken.map(t => norm(t.tekst)));
    if (afgebakend && p.taken.length + plan.filter(t => !bestaand.has(norm(t))).length > 40)
      return { status: 422, error: 'Het hele sjabloon past niet binnen veertig taken. Ruim eerst taken op; er is niets toegevoegd.' };
    let erbij = 0;
    for (const tekst of plan) {
      if (bestaand.has(norm(tekst)) || p.taken.length >= 40) continue;
      p.taken.push({ id: rid(3), tekst, wie: null, af: false, bron }); erbij++;
    }
    if (erbij) {
      save();
      p.leden.filter(sp => sp !== mij).forEach(sp => seintje(sp, 'project', p.id));
    }
    return { status: 200, ok: true, erbij, ai: bron === 'model',
      modus: bron === 'model' ? 'model' : 'regels', bron, handmatig: !afgebakend && bron !== 'model' };
  }

  /* ================= schrijven ================= */
  return { projectenVan, projectMaak, projectUitnodig, projectAntwoord, projectStaat, projectWeg, taakMaak, taakZet, notitie, projectAi };
};
