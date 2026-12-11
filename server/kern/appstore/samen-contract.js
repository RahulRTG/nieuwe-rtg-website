'use strict';

/* Eén contract voor de uitvoerende brug, naslag en gegenereerde SDK. */
const { beeld } = require('./media-contract');
const bijdrage = '{ id: string; auteur: string; vanMij: boolean; tekst: string; media: ' + beeld + '[]; revisie: number; stand: string; op: string; publicatie: string; reden?: string | null; bezwaar?: object | null }';
const VORMEN = {
  'samen.wacht': { args: '{ na: string }', uit: '{ bijdragen: ' + bijdrage + '[]; cursor: string; gewijzigd: boolean; volgende: string | null; let: string }' },
  'samen.lijst': { args: '{ na?: string; voor?: string; id?: string }', uit: '{ bijdragen: ' + bijdrage + '[]; cursor: string; gewijzigd: boolean; volgende: string | null; let: string }' },
  'samen.voorstel': { args: '{ tekst: string; verzoekId: string; mediaIds?: string[] }', uit: '{ geplaatst: boolean; bijdrage?: ' + bijdrage + ' }' },
  'samen.mijn': { args: null, uit: '{ media: ' + beeld + '[]; bijdragen: ' + bijdrage + '[]; voorstellen: { id: string; tekst: string; tot: string; mediaIds: string[] }[]; meldingen: object[]; blokkades: string[] }' },
  'samen.wis': { args: '{ id: string }', uit: '{ ok: true }' },
  'samen.meld': { args: '{ id: string; reden: string }', uit: '{ ok: true; id: string }' },
  'samen.blokkeer': { args: '{ auteur: string; aan: boolean }', uit: '{ ok: true }' }
};
function methodes(samen) {
  const roep = (naam, ctx, args) => {
    if (!samen) return { fout: 'Gedeelde appinhoud is in deze omgeving niet aangesloten.' };
    if (['meld', 'wis', 'blokkeer'].includes(naam) && args?.rtgBevestigd !== true) return { fout: 'Deze handeling vraagt bevestiging in RTG.' };
    const r = samen[naam](ctx.key, ctx.sleutel, naam === 'wis' ? args.id : args);
    const klaar = r => { if (r.error) return { fout: r.error }; const { status, ...uit } = r; return uit; };
    return r && typeof r.then === 'function' ? r.then(klaar) : klaar(r);
  };
  return {
    'samen.wacht': { machtiging: 'samen.deelnemen', mutatie: 'idempotent', doe: (ctx, args) => roep('wacht', ctx, args) },
    'samen.lijst': { machtiging: 'samen.deelnemen', mutatie: 'idempotent', doe: (ctx, args) => roep('lijst', ctx, args) },
    // Hooguit eens: een time-out is geen toestemming om opnieuw een dialoog
    // te openen. De vaste verzoekId beschermt een bewuste herhaling in de kern.
    'samen.voorstel': { machtiging: 'samen.deelnemen', mutatie: 'hooguitEens', doe: (ctx, args) => roep('voorstel', ctx, args) },
    'samen.mijn': { machtiging: 'samen.deelnemen', mutatie: 'idempotent', doe: ctx => roep('mijn', ctx) },
    'samen.wis': { machtiging: 'samen.deelnemen', mutatie: 'idempotent', doe: (ctx, args) => roep('wis', ctx, args) },
    'samen.meld': { machtiging: 'samen.deelnemen', mutatie: 'idempotent', doe: (ctx, args) => roep('meld', ctx, args) },
    'samen.blokkeer': { machtiging: 'samen.deelnemen', mutatie: 'idempotent', doe: (ctx, args) => roep('blokkeer', ctx, args) }
  };
}
module.exports = { VORMEN, methodes };
