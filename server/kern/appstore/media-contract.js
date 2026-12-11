/* Fotokeuze gebeurt in de vertrouwde gastheer. Geen vrije bestandsnamen,
   bibliotheektoegang of upload-URL in het contract met een derde. */
'use strict';
const beeld = '{ id: string; alt: string; mime: string; bytes?: number; width?: number; height?: number; stand: string; op: string; fout: string | null }';
const VORMEN = {
  'media.kies': { args: null, uit: '{ media: ' + beeld + ' }' },
  'media.lees': { args: '{ id: string }', uit: '{ media: ' + beeld + '; dataUrl: string }' },
  'media.mijn': { args: null, uit: '{ media: ' + beeld + '[] }' },
  'media.wis': { args: '{ id: string }', uit: '{ media: ' + beeld + ' }' }
};
function mediaMethodes(media) {
  const roep = async (naam, ctx, args = {}) => {
    if (!media) return { fout: 'Eigen foto’s zijn hier niet aangesloten.' };
    if (naam === 'wis' && args.rtgBevestigd !== true) return { fout: 'Wissen vraagt bevestiging in RTG.' };
    const r = await media[naam](ctx.key, ctx.sleutel, naam === 'lees' || naam === 'wis' ? args.id : args);
    if (r.error) return { fout: r.error };
    const { status, ...uit } = r; return uit;
  };
  return Object.fromEntries(['kies', 'lees', 'mijn', 'wis'].map(naam => ['media.' + naam, {
    machtiging: 'media.eigen', mutatie: naam === 'kies' ? 'hooguitEens' : 'idempotent', doe: (ctx, args) => roep(naam, ctx, args)
  }]));
}
module.exports = { VORMEN, mediaMethodes, beeld };
