/* SCIM-groepsinvoer en patchinterpretatie, zonder opslag of synchronisatie.
   Rechten en rollen komen nog steeds van de tenant; een IdP geeft die niet uit. */
'use strict';
const MAX_LEDEN = 20000;

function schoonLeden(leden) {
  const uit = [];
  for (const m of (Array.isArray(leden) ? leden : [])) {
    const waarde = m && typeof m === 'object' ? m.value : m;
    const soort = m && typeof m === 'object' ? String(m.type || '').toLowerCase() : '';
    /* Zie de kop: een groep in een groep maakt van de toegangsvraag een
       grafiekvraag. Weigeren met de reden, niet stil overslaan -- een IdP die
       nesting stuurt en er niets over hoort, denkt dat het werkt. */
    if (soort === 'group' || (m && m.$ref && /\/Groups\//.test(String(m.$ref)))) {
      const e = new Error('Een groep in een groep wordt hier niet ondersteund; zet de mensen er rechtstreeks in.');
      e.status = 400; e.scimType = 'invalidValue'; throw e;
    }
    const v = String(waarde == null ? '' : waarde).trim();
    if (v && !uit.includes(v)) uit.push(v);
    if (uit.length > MAX_LEDEN) {
      const e = new Error('Een groep draagt hier hooguit ' + MAX_LEDEN + ' leden.');
      e.status = 400; e.scimType = 'tooLarge'; throw e;
    }
  }
  return uit;
}

function uitPatch(body, huidig) {
  const ops = body && Array.isArray(body.Operations) ? body.Operations : [];
  let leden = (huidig || []).slice();
  let naam = null;
  let herkend = 0;

  for (const op of ops) {
    if (!op || typeof op !== 'object') continue;
    const soort = String(op.op || '').toLowerCase();
    const pad = String(op.path || '');
    const kalePad = pad.replace(/\[.*$/, '').toLowerCase();

    if (kalePad === 'displayname' || (!pad && op.value && typeof op.value === 'object' && op.value.displayName)) {
      naam = String(pad ? op.value : op.value.displayName || '');
      herkend++;
      continue;
    }
    if (kalePad !== 'members' && !(!pad && op.value && typeof op.value === 'object' && 'members' in op.value)) continue;

    const rauw = pad ? op.value : op.value.members;
    if (soort === 'replace' && !/\[/.test(pad)) { leden = schoonLeden(rauw); herkend++; continue; }
    if (soort === 'add') {
      for (const v of schoonLeden(rauw)) if (!leden.includes(v)) leden.push(v);
      herkend++; continue;
    }
    if (soort === 'remove') {
      /* `members[value eq "7"]` -- het id staat in het pad en niet in de waarde. */
      const m = /value\s+eq\s+"([^"]+)"/i.exec(pad);
      if (m) { leden = leden.filter(x => x !== m[1]); herkend++; continue; }
      if (rauw) { const weg = schoonLeden(rauw); leden = leden.filter(x => !weg.includes(x)); herkend++; continue; }
      leden = []; herkend++; continue;          // remove zonder filter: de hele lijst leeg
    }
  }
  return { leden, naam, herkend };
}
module.exports = { MAX_LEDEN, schoonLeden, uitPatch };
