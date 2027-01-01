/* Modebezorg (deelmodule van ./winkel.js): de instellingen van de bezorgdienst van een
   modewinkel, en of die winkel op dit moment bezorgt. */
'use strict';
module.exports = ({ save, getal } = {}) => {
  function isRetail(s) { return s && s.type === 'retail'; }
  function instel(s) {
    if (!s.modebezorg || typeof s.modebezorg !== 'object') s.modebezorg = {};
    const m = s.modebezorg;
    if (typeof m.aan !== 'boolean') m.aan = false;
    if (typeof m.straalKm !== 'number') m.straalKm = 15;
    if (typeof m.kosten !== 'number') m.kosten = 6.5;
    if (typeof m.gratisVanaf !== 'number') m.gratisVanaf = 150;
    if (typeof m.waardegrensId !== 'number') m.waardegrensId = 250;    // vanaf dit bedrag ID aan de deur
    if (typeof m.retourAanDeur !== 'boolean') m.retourAanDeur = true;
    if (typeof m.post !== 'boolean') m.post = false;                   // ook per post versturen
    if (typeof m.postKosten !== 'number') m.postKosten = 6.95;
    return m;
  }
  // Wie alleen kijkt, krijgt dezelfde standaard op een los exemplaar.
  const instelKijk = (s) => instel({ modebezorg: s.modebezorg && { ...s.modebezorg } });
  // Eén tik: bezorgdienst aanzetten met verstandige standaarden (of aanpassen).
  function setup(s, opts) {
    if (!isRetail(s)) return { status: 409, error: 'De bezorgdienst is voor modewinkels.' };
    const m = instel(s);
    opts = opts || {};
    m.aan = opts.aan !== false;
    if (opts.straalKm != null) m.straalKm = getal(opts.straalKm, 1, 100, m.straalKm);
    if (opts.kosten != null) m.kosten = getal(opts.kosten, 0, 100, m.kosten);
    if (opts.gratisVanaf != null) m.gratisVanaf = getal(opts.gratisVanaf, 0, 100000, m.gratisVanaf);
    if (opts.waardegrensId != null) m.waardegrensId = getal(opts.waardegrensId, 0, 100000, m.waardegrensId);
    if (opts.post != null) m.post = opts.post === true;
    if (opts.postKosten != null) m.postKosten = getal(opts.postKosten, 0, 100, m.postKosten);
    if (opts.retourAanDeur != null) m.retourAanDeur = opts.retourAanDeur !== false;
    save();
    return { status: 200, ok: true, instellingen: m };
  }
  /* Hoe een lid hier nu iets thuis krijgt, met wat het kost. Null = deze winkel bezorgt niet. */
  function wijzen(s) {
    if (!isRetail(s)) return null;
    const m = instelKijk(s), w = { koerier: m.aan ? { kosten: m.kosten, straalKm: m.straalKm } : null, post: m.post ? { kosten: m.postKosten } : null };
    return w.koerier || w.post ? { ...w, gratisVanaf: m.gratisVanaf, idVanaf: m.waardegrensId } : null;
  }
  const magLeveren = (s, wijze) => !!(wijzen(s) || {})[wijze || 'koerier'];
  return { wijzen, isRetail, instel, instelKijk, setup, magLeveren };
};
