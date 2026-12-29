/* Een geweigerde start is iets anders dan een commit zonder bevestiging.
   Geen rollback, retry of nieuwe schrijver: alleen het aantoonbare antwoord.
   Ruwe driverfouten kunnen inhoud bevatten en horen niet in publiek/logbericht. */
'use strict';
const uitkomsten = new Set(['niet-uitgevoerd', 'onzeker']);
const codes = new Set(['SNAPSHOT_ONBEVESTIGD', 'SQLITE_BUSY', 'SQLITE_FULL', 'EIO', 'ENOSPC', 'EROFS', 'EACCES']);
function nietUitgevoerd() {
  return { status: 503, error: 'De opslag is niet beschikbaar. Deze opdracht is niet uitgevoerd.', opslagUitkomst: 'niet-uitgevoerd' };
}
function onzeker() {
  return { status: 503, error: 'De opslag heeft de opdracht niet bevestigd. De wijziging kan al zijn uitgevoerd. Controleer eerst de uitkomst; herhaal de opdracht niet automatisch.', opslagUitkomst: 'onzeker' };
}
function publiek(r) {
  const uit = { error: r.error };
  if (r.status === 503 && uitkomsten.has(r.opslagUitkomst)) uit.opslagUitkomst = r.opslagUitkomst;
  if (uit.opslagUitkomst === 'onzeker' && typeof r.wisOntvangst === 'string' &&
      /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(r.wisOntvangst)) uit.wisOntvangst = r.wisOntvangst;
  return uit;
}
function logcode(e) {
  const code = e && typeof e === 'object' ? Object.getOwnPropertyDescriptor(e, 'code')?.value : undefined;
  return codes.has(code) ? code : 'ONBEVESTIGDE_COMMIT';
}
module.exports = { nietUitgevoerd, onzeker, publiek, logcode };
