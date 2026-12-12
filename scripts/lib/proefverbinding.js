/* Sociale en gezinsrelaties voor browserproeven, via de bestaande routes. */
'use strict';
module.exports = ({ ROLLEN, post, postAls }) => {
  /* Bellen en Snaps zijn geen lege dialoog: hun eigen bediening bestaat uit de
     mensen met wie het lid verbonden is. Browserkwalificaties krijgen daarom
     op verzoek TWEE aparte echte proefleden met EEN echte verbinding, langs
     dezelfde vind-, verzoek- en aanvaardroutes als De Salon. De gewone
     ledensessie blijft bewust onaangeraakt: een sociale fixture mag de meting
     van Bestellen of een andere app niet van extra objecten voorzien. */
  async function verbindProeflid(basis, opties) {
    const eerste = await ROLLEN.lid.haal(basis, opties);
    if (!eerste) return { ok: false, reden: 'eerste proeflid kon niet worden gemaakt' };
    const tweede = await ROLLEN.lid.haal(basis, opties);
    if (!tweede) return { ok: false, reden: 'tweede proeflid kon niet worden gemaakt' };
    const [a, b] = await Promise.all([
      postAls(basis + '/api/member/connections', {}, eerste),
      postAls(basis + '/api/member/connections', {}, tweede)
    ]);
    const codenaam = b.data && (b.data.codename || (b.data.me && b.data.me.codename));
    const sleutelA = a.data && (typeof a.data.me === 'string' ? a.data.me : a.data.me && a.data.me.key);
    if (!codenaam || !sleutelA) return { ok: false, reden: 'proefleden kregen geen sociale identiteit' };
    const vondst = await postAls(basis + '/api/member/find', { q: codenaam }, eerste);
    const doel = ((vondst.data && vondst.data.results) || []).find((x) => x.codename === codenaam);
    if (!doel || !doel.key) return { ok: false, reden: 'tweede proeflid was niet vindbaar' };
    const verzoek = await postAls(basis + '/api/member/connect', { key: doel.key }, eerste);
    if (verzoek.status >= 400) return { ok: false, reden: 'verbindingsverzoek gaf HTTP ' + verzoek.status };
    const antwoord = await postAls(basis + '/api/member/connect/respond', { key: sleutelA, action: 'accept' }, tweede);
    if (antwoord.status >= 400 || !antwoord.data || antwoord.data.status !== 'verbonden') {
      return { ok: false, reden: 'verbinding aanvaarden gaf HTTP ' + antwoord.status };
    }
    return { ok: true, codenaam, token: eerste, contactToken: tweede };
  }

  /* De stand Gezin bestaat pas NADAT een gewoon lid een persoonlijke
     uitnodiging van een RTFoundation-gezin heeft aanvaard. Een kaal lid ziet de
     tab terecht niet; hem toch meten leverde daarom nul bediening op. Bouw hier
     de kleinste echte wereld via de publieke productroutes: een gezin, een
     persoonlijke uitnodiging en een afzonderlijk lid dat haar aanvaardt. De
     gewone ledenpersona blijft onaangeraakt, zodat deze fixture geen bediening
     in andere appstanden laat verschijnen. */
  async function verbindGezinProeflid(basis, opties) {
    const gezin = await ROLLEN.gezin.haal(basis);
    if (!gezin || !gezin.code || !gezin.token) {
      return { ok: false, reden: 'het RTFoundation-proefgezin kon niet worden gemaakt' };
    }
    const lid = await ROLLEN.lid.haal(basis, opties);
    if (!lid) return { ok: false, reden: 'het gezinsproeflid kon niet worden gemaakt' };
    const gemaakt = await post(basis + '/api/foundation/gezin/uitnodiging/maak', {
      code: gezin.code, token: gezin.token, naam: 'Oppas APPWERKT', rol: 'gast', relatie: 'oppas'
    });
    const uitnodiging = gemaakt && gemaakt.uitnodiging;
    if (!uitnodiging) return { ok: false, reden: 'het proefgezin gaf geen persoonlijke uitnodiging uit' };
    const aanvaard = await postAls(basis + '/api/rtf/uitnodiging/accepteer', { uitnodiging }, lid);
    if (aanvaard.status >= 400 || !aanvaard.data || !aanvaard.data.gezinNaam) {
      return { ok: false, reden: 'de persoonlijke gezinsuitnodiging aanvaarden gaf HTTP ' + aanvaard.status };
    }
    const overzicht = await postAls(basis + '/api/rtf/overzicht', {}, lid);
    if (overzicht.status !== 200 || !overzicht.data || !(overzicht.data.gezinnen || []).length) {
      return { ok: false, reden: 'het gekoppelde gezin verscheen niet in het ledenoverzicht' };
    }
    return { ok: true, token: lid, gezinNaam: aanvaard.data.gezinNaam };
  }

  return { verbindProeflid, verbindGezinProeflid };
};
