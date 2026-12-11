/* Het voortgangsbeeld van onderzoeksuitgangen voor een lab.
   Dossier, bewijsbesluiten en uitvoering blijven bij hun schrijvers. */
'use strict';
const kader = require('./kader');
module.exports = ({ vindLab, S, STATUS }) => {
  /* De pijplijn van een heel lab: wat er uit het onderzoek is gerold en waar het
     staat. Dit is het beeld waar een gemeente of subsidiegever naar vraagt. */
  function pijplijn(labId) {
    const lab = vindLab(labId); if (!lab) return { status: 404, error: 'Dit lab bestaat niet.' };
    const rijen = [];
    for (const s of S().studies) {
      if (s.labId !== lab.id) continue;
      for (const x of s.dossier.uitgangen)
        rijen.push({ studieId: s.id, studie: s.titel, uitgang: x.uitgang, titel: x.titel,
          status: x.status, graad: x.graad, bedrag: x.bedrag, ontvanger: x.ontvanger,
          koppeling: x.koppeling, at: x.at });
    }
    const perStatus = {};
    for (const st of STATUS) perStatus[st] = rijen.filter(r => r.status === st).length;
    const perUitgang = kader.UITGANGEN.map(u => ({ uitgang: u.uitgang, naam: u.naam, icon: u.icon,
      aantal: rijen.filter(r => r.uitgang === u.uitgang).length }));
    return { ok: true, totaal: rijen.length, perStatus, perUitgang,
      rijen: rijen.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 300) };
  }

  return { pijplijn };
};
