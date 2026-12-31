/* Staff (deelmodule): de collegalaag: het urenoverzicht voor de zaak, de
   oproepen (buzz/walkie) en de onderlinge collega-DM's. Krijgt de gedeelde
   context een keer bij het opstarten vanuit routes/staff.js. */
module.exports = (actx) => {
  const { DEMO, accounts, app, checkCred, commCollega, crypto, db, hasCred, klokVan, logActivity, managerOnly, notifySupplier, publicPartner, save, schoon, sseClients, sseSend, sseToOffice, sseToSupplier, supplierAuth, trustVan } = actx;
  const { fluisterZeg, fluisterVergeet, fluisterFocus, fluisterProfiel } = actx.fluister;
  const dienst = require('../../kern/dienst-opslag')({ db }); // de prikklok van de zaak
  const klok = require('../../lib/klok'), { MAAND } = require('./klok-regels');
/* Het urenoverzicht voor de zaak: wie is er nu binnen, wie werkte wanneer en
   hoelang (vandaag en deze week). Elke medewerker klokt via de PDA; het
   management ziet hier het complete beeld. */
app.post('/api/staff/klok/overzicht', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const lijst = dienst.klok(req.supplier.code);
  const keur = (rij, stand) => rij.filter(e => e.keur && e.keur.stand === stand)
    .map(e => ({ id: e.id, in: e.in, out: e.out, ...(e.keur.reden ? { reden: e.keur.reden } : {}) }));
  const team = accounts.listStaff(req.supplier.code).map(accounts.publicStaff), ik = req.actor.staffId;
  // zolang er een andere manager is, stelt niemand zijn eigen uren vast (./klok-herstel.js)
  const metAnder = team.some(m => m.role === 'manager' && m.id !== ik);
  const rows = team.map(m => {
    const mijn = lijst.filter(e => e.staffId === m.id);
    const laatste = mijn[0] || null, open = mijn.find(e => !e.out);
    return {
      id: m.id, name: m.name, func: m.func || '', role: m.role,
      binnen: !!open,
      openDienst: open ? { id: open.id, in: open.in } : null,
      teKeuren: keur(mijn, 'wacht'), afgewezen: keur(mijn, 'afgewezen'),
      ...(m.id === ik && metAnder ? { doorAnder: true } : {}),
      laatsteIn: laatste ? laatste.in : null, laatsteUit: laatste ? laatste.out : null,
      ...klokVan(req.supplier.code, m.id)
    };
  });
  /* Wie weg is staat niet meer in het team, maar zijn laatste uren wachten nog wel op een
     manager. Alleen wie nog iets open heeft; de naam staat op de klokregel zelf. */
  const weg = new Map();
  for (const e of lijst) {
    const stand = e && (e.keur ? e.keur.stand : e.out ? 'goed' : 'open');
    if (!e || stand === 'goed' || team.some(m => m.id === e.staffId)) continue;
    // ouder dan een maand is alleen nog een doorgegeven tijd te beoordelen, ook na een afwijzing
    if (stand === 'open' && klok.nu() - Date.parse(e.in) > MAAND) continue;
    weg.set(e.staffId, (weg.get(e.staffId) || []).concat(e));
  }
  const uitDienst = [...weg].map(([id, mijn]) => {
    const open = mijn.find(e => !e.out);
    return { id, name: mijn[0].name || 'Oud-medewerker', openDienst: open ? { id: open.id, in: open.in } : null, teKeuren: keur(mijn, 'wacht'), afgewezen: keur(mijn, 'afgewezen') };
  });
  res.json({ ok: true, rows, uitDienst });
});

// vergeten uit te klokken: doorgeven, nakijken en bijboeken
require('./klok-herstel')(actx);

// videobellen (1-op-1 en de teamkamer): ./bellen.js
require('./bellen')(actx);

/* Collega tegen collega: een direct chatbericht, van toestel naar toestel.
   De lijst toont wie er ingeklokt en online is; het gesprek zelf blijft
   tussen de twee collega's en komt bewust niet in het activiteitenlog.

   DEZE DRIE ROUTES SCHRIJVEN SINDS DE VERHUIZING IN DE KERN (kern/comm/
   collega.js) en niet meer in db.data.collegaChats. Wat hier BLIJFT staan zijn
   de controles -- een persoonlijke login, en staat de ander echt bij deze zaak
   op de lijst -- want die gaan over personeel en niet over berichten.

   De VORM van het antwoord verandert niet ({ van, naam, text, at }), zodat
   public/shared/collegachat.js en de PDA niets merken. Dat is met opzet: een
   verhuizing van de opslag hoort niet zichtbaar te zijn in een scherm, want
   dan zijn het twee veranderingen tegelijk en weet je bij een storing niet
   welke van de twee het deed. */
const dmCollega = (req, res) => {
  const ander = parseInt(req.body.staffId, 10);
  const st = Number.isFinite(ander) ? accounts.getStaffById(ander) : null;
  if (!st || String(st.supplier_code).toUpperCase() !== req.supplier.code || ander === req.actor.staffId) {
    res.status(404).json({ error: 'Collega niet gevonden.' });
    return null;
  }
  return st;
};

app.post('/api/staff/dm/lijst', supplierAuth, (req, res) => {
  if (!req.actor.staffId) return res.status(403).json({ error: 'Alleen met een persoonlijke login.' });
  const klok = dienst.klok(req.supplier.code);
  const online = new Set(sseClients.filter(c => c.sup === req.supplier.code && c.staffId != null).map(c => c.staffId));
  const collegas = accounts.listStaff(req.supplier.code).map(accounts.publicStaff)
    .filter(m => m.id !== req.actor.staffId)
    .map(m => {
      const laatste = commCollega.laatste(req.supplier.code, req.actor.staffId, m.id);
      return {
        id: m.id, name: m.name, func: m.func || '', role: m.role,
        binnen: !!klok.find(e => e.staffId === m.id && !e.out),
        /* besluit C1: geen algemene stip. `online` alleen binnen een gesprek
           waarin BEIDE schreven (commCollega.wederkerig), en nooit een tijd */
        online: !!laatste && online.has(m.id) && commCollega.wederkerig(req.supplier.code, req.actor.staffId, m.id),
        ongelezen: commCollega.ongelezen(req.supplier.code, req.actor.staffId, m.id),
        laatste: laatste ? String(laatste.text || '').slice(0, 60) : ''
      };
    });
  res.json({ ok: true, collegas });
});

app.post('/api/staff/dm/history', supplierAuth, (req, res) => {
  if (!req.actor.staffId) return res.status(403).json({ error: 'Alleen met een persoonlijke login.' });
  const st = dmCollega(req, res);
  if (!st) return;
  const naam = (id) => (Number(id) === req.actor.staffId ? req.actor.name : st.name);
  const messages = commCollega.berichten(req.supplier.code, req.actor.staffId, st.id, 100, naam);
  // het openen IS het lezen: dat deed de oude route ook (unread op nul)
  commCollega.markeerGelezen(req.supplier.code, req.actor.staffId, st.id);
  res.json({ ok: true, metWie: st.name, messages });
});

app.post('/api/staff/dm/send', supplierAuth, (req, res) => {
  if (!req.actor.staffId) return res.status(403).json({ error: 'Alleen met een persoonlijke login.' });
  const st = dmCollega(req, res);
  if (!st) return;
  const text = schoon(req.body.text, 500);
  if (!text) return res.status(400).json({ error: 'Leeg bericht.' });
  const naam = (id) => (Number(id) === req.actor.staffId ? req.actor.name : st.name);
  commCollega.stuur(req.supplier.code, req.actor.staffId, st.id, text, { naamVan: naam });
  // alleen het toestel van de ontvanger krijgt het signaal (geen omroep)
  for (const c of sseClients) {
    if (c.sup === req.supplier.code && c.staffId === st.id) sseSend(c.res, 'dm', { vanId: req.actor.staffId, van: req.actor.name, text });
  }
  /* Geen `bezorgd`: een aantal open toestellen is een online-stip die met elk
     bericht af te lezen is (besluit C1). */
  res.json({ ok: true,
    messages: commCollega.berichten(req.supplier.code, req.actor.staffId, st.id, 100, naam) });
});

};
