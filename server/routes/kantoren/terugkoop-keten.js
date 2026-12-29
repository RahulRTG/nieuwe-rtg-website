/* Kantoren, deel "terugkoop-keten": DE TERUGKOOP NA DE LAATSTE HANDTEKENING.
   Zelfde naad als ./reisteruggave-keten.js: ./terugkoop.js zet klaar, hier wordt
   getekend en uitgevoerd. Gemount vanuit ./terugkoop.js. */
'use strict';
module.exports = (ctx, { ACTIE, DICHT, A, euro, vindVoornemen, idVan }) => {
  const { afdelingen, kern, tweedeHand } = ctx;

  /* De laatste handtekening staat: aftekenen, en uitvoeren door de keten. Een
     weigering van het domein wordt een fout van de stap, anders heette het
     voornemen uitgevoerd terwijl er niets bewoog. */
  tweedeHand.registreer(ACTIE, { wat: 'een Asset-ticket terugkopen en het lid betalen', geld: true,
    mag: (lijf, wie) => {
      const v = vindVoornemen(lijf.voornemen), dubbel = require('./risicotekenaar')(v, wie.bevestigdDoor);
      if (!v || dubbel) return dubbel;
      const blik = A().assetTerugkoopBlik(idVan(v), [wie.aangevraagdDoor, wie.bevestigdDoor]);
      return blik.ok ? null : blik;
    },
    voerUit: async (lijf, wie) => {
      if (!kern.geldketen) return DICHT;
      const v = vindVoornemen(lijf && lijf.voornemen);
      if (!v) return { status: 409, error: 'Deze aanvraag draagt geen geldig voornemen. Vraag de terugkoop opnieuw aan.' };
      const door = wie && wie.aangevraagdDoor, tweede = wie && wie.bevestigdDoor;
      const blik = A().assetTerugkoopBlik(idVan(v), [door, tweede]);
      if (!blik.ok) return blik;
      if (blik.centen !== v.totaalCenten) return { status: 409, error: 'Het bedrag van dit verzoek is veranderd sinds de aanvraag. Vraag de terugkoop opnieuw aan.' };
      const teken = kern.geldketen.tekenAf({ id: v.id, door: tweede });
      if (teken && teken.error && teken.status !== 409) return teken;
      let domein = null;
      const r = await kern.geldketen.uitvoer({ id: v.id, door: tweede, verzoek: wie && wie.verzoek, doe: async stap => {
        domein = await A().assetTerugkoopUit(stap.gegevens.id, { door, tweede });
        if (!domein || !domein.ok) throw new Error((domein && domein.error) || 'de terugkoop is niet geboekt');
        return { verzoek: stap.gegevens.id, waarde: domein.waarde, weg: domein.weg, boeking: domein.boeking };
      } });
      if (r && r.ok && domein && domein.ok) {
        afdelingen.audit('tweede handtekening', 'Shared Assets: terugkoop ' + blik.id + ' uitbetaald (' + euro(blik.centen) + ', voornemen ' + v.id + ')');
        return { status: 200, ok: true, terugkoop: domein, voornemen: r.voornemen };
      }
      return domein && !domein.ok ? { ...domein, voornemen: r && r.voornemen } : r;
    } });
};
