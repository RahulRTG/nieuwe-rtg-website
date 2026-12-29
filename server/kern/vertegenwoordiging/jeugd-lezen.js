/* HET JEUGDBESTUUR LEZEN: wat staat er open, en voor wie.

   De vier handelingen bestonden, maar niemand kon zien DAT er iets van hem werd
   gevraagd: de volwassene niet, de bevestigde voogd niet, en het kantoor ook
   niet. Een verzoek kwam dus nooit verder dan de jongere. Dit deel leest alleen
   en schrijft niets. */
'use strict';

module.exports = ({ dossiersRuw, naam, publiek }) => {
  const kinderen = () => Object.entries(dossiersRuw())
    .filter(([, d]) => d && d.voogd)
    .map(([sleutel, d]) => ({ key: sleutel.replace(/^lid:/, ''), d, v: d.voogd }));

  /* Voor wie sta ik als voogd, en wat moet ik nog tekenen. Een machtiging ziet hij
     pas als bevestigde voogd, en pas nadat de jongere zelf heeft getekend. */
  function voogdVoor(key) {
    return kinderen().filter(x => x.v.key === key && x.v.stand !== 'afgewezen').map(({ key: kind, d, v }) => ({
      client: naam(kind), stand: v.stand, at: v.at,
      teTekenen: v.stand !== 'bevestigd' ? [] : (d.machtigingen || [])
        .filter(m => m.voogdNodig && m.aanvaard && !m.voogdAanvaard)
        .map(m => publiek(m, true)).filter(m => m.stand === 'voorgesteld')
    }));
  }

  /* Wat er op het kantoor wacht: alleen wat de volwassene zelf heeft aanvaard. Er
     staan codenamen in en geen namen; het stuk zelf ziet de medewerker buiten RTG. */
  function voogdijOpen() {
    return { ok: true, open: kinderen().filter(x => x.v.stand === 'aanvaard')
      .map(x => ({ client: naam(x.key), voogd: naam(x.v.key), gevraagdAt: x.v.at, aanvaardAt: x.v.aanvaardAt || null }))
      .sort((a, b) => String(a.aanvaardAt).localeCompare(String(b.aanvaardAt))) };
  }
  return { voogdVoor, voogdijOpen };
};
