(function () {
  'use strict';
  // Deze code draait in de RTG-gastheer, buiten de naamloze cel. De tekst en
  // doelgroep komen uit het opgeslagen voorstel, nooit uit een eigen dialoog
  // van de app. De server hercontroleert versie en toegang na de bevestiging.
  window.RTGAppstoreVooraf = async function (methode, args, lees) {
    if (methode === 'samen.meld' || methode === 'samen.wis') {
      const r = await lees(methode === 'samen.wis' ? 'samen.mijn' : 'samen.lijst', { id: args?.id });
      const b = r.bijdragen.find(x => x.id === args?.id);
      if (!b) throw new Error('Deze bijdrage is niet beschikbaar. Lees opnieuw.');
      const vraag = methode === 'samen.meld' ? 'Deze bijdrage melden bij de moderator?\n\nReden: ' + String(args?.reden || '') : 'Deze eigen bijdrage definitief wissen bij RTG? Ontvangers kunnen eerder een kopie hebben gemaakt.';
      return confirm(vraag + '\n\nBijdrage:\n' + b.tekst);
    }
    if (methode === 'samen.blokkeer') return confirm((args?.aan ? 'Deze auteur blokkeren' : 'Deze blokkade opheffen') + ' binnen deze app?\nAuteur: ' + String(args?.auteur || ''));
    return true;
  };
  window.RTGAppstoreDelen = async function (uit, bevestig, annuleer) {
    if (!uit || !uit.voorstel) return uit;
    const p = uit.voorstel;
    if (!confirm('Delen via RTG\n\n' + p.tekst + '\n\nWie kan dit lezen? ' + p.publiek + '\n\n' + p.let)) { await annuleer(p.id); return { geplaatst: false }; }
    return bevestig(p.id);
  };
})();
