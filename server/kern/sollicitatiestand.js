/* DE STAND VAN EEN SOLLICITATIE, en wat er met de lijst mag gebeuren.

   Open is `nieuw` en `uitgenodigd`: daar wacht iemand op een antwoord. Dicht is
   `aangenomen`, `afgewezen`, `ingetrokken` (door de sollicitant) en `gesloten` (de
   vacature is weggehaald). Wat open is valt NOOIT stil uit een lijst: niet bij de zaak,
   niet bij de sollicitant en niet bij het gezin. Er stond overal `slice(0, 100)`, en dan
   verdween de oudste kandidaat zonder dat iemand het hoorde. */
'use strict';
const OPEN = ['nieuw', 'uitgenodigd'];
const MAX = 100, MAX_OPEN = 1000;
const isOpen = (a) => !!a && OPEN.includes(a.status);

/* Alles wat open is, aangevuld met het nieuwste dat dicht is, in de volgorde van de lijst. */
function houdOpen(lijst, max, open = isOpen) {
  let ruimte = max - lijst.filter(open).length;
  return lijst.filter(a => open(a) || ruimte-- > 0);
}
/* Een sollicitatie erbij. Wachten er duizend, dan zegt de zaak nee in plaats van een
   ander weg te gooien. */
function sollicitatieErbij(lijst, entry) {
  if (lijst.filter(isOpen).length >= MAX_OPEN) return { status: 409, error: 'Dit bedrijf heeft nu te veel openstaande sollicitaties. Probeer het later opnieuw.' };
  return { ok: true, lijst: houdOpen([entry, ...lijst], MAX) };
}
function sollicitatieTerug(a, at) {
  if (a.status === 'ingetrokken') return { status: 409, error: 'Deze sollicitatie is al ingetrokken.' };
  if (!isOpen(a)) return { status: 409, error: 'Op deze sollicitatie is al besloten. Neem contact op met het bedrijf.' };
  a.status = 'ingetrokken'; a.gesloten_at = at;
  return { ok: true };
}
/* Een vacature gaat dicht: wie nog wacht hoort het een keer. Sluiten laat de sollicitatie
   staan (de zaak kiest uit wie er al zijn); weghalen rondt af wie nog niet was uitgenodigd. */
function vacatureDicht(lijst, vac, { weg, at, meld }) {
  let n = 0;
  for (const a of lijst) {
    if (a.vacatureId !== vac.id || !isOpen(a)) continue;
    const eindigt = weg && a.status === 'nieuw';
    if (eindigt) { a.status = 'gesloten'; a.gesloten_at = at; } else if (a.dichtGemeld) continue;
    a.dichtGemeld = at; n++;
    meld(a, { icon: 'werk', titel: 'Vacature gesloten', tekst: eindigt
      ? 'De vacature ' + a.func + ' is weggehaald. Uw sollicitatie is daarmee afgerond.'
      : 'De vacature ' + a.func + ' neemt geen nieuwe sollicitaties meer aan. Die van u staat nog; u krijgt bericht als er een besluit is.' });
  }
  return n;
}
/* De eigen sollicitaties van een lid, over alle zaken heen, nieuwste eerst. */
const maakEigenLijst = ({ db, findSupplier }) => (key, alles) => {
  const out = [];
  for (const [code, list] of Object.entries(db.data.applications || {})) {
    const s = findSupplier(code);
    for (const a of list) if (a.key === key) {
      const chat = (db.data.applyChats || {})[a.id];
      out.push({ id: a.id, company: s ? s.name : code, func: a.func, status: a.status, at: a.at, chatId: chat ? a.id : null });
    }
  }
  out.sort((x, y) => new Date(y.at) - new Date(x.at));
  return alles ? out : houdOpen(out, 10);
};
module.exports = { isOpen, houdOpen, sollicitatieErbij, sollicitatieTerug, vacatureDicht, maakEigenLijst };
