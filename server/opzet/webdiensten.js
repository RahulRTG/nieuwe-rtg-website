/* Opstarteigenaar: webdiensten. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ db, save, crypto, schoon, media, findSupplier, eigenWeb, functies, accounts, anthropic }) => {
/* RTG Webmaker (kern/webmaker.js): de eigen site van een lid. Staat hier en
   niet eerder omdat hij de mediastore nodig heeft: een foto die uit de
   bibliotheek valt of wordt weggehaald, moet ook van schijf. */
/* Merken met vestigingen (kern/webmerk.js) en de Website-maker kennen elkaar:
   de maker vraagt bij elke bewaring welke huisstijl er voor deze zaak geldt,
   het merk laat zijn hoofdontwerp door de maker uitrollen. Late binding
   daarom -- webmerk bestaat een regel later. */
let webmerk = null;
const webmaker = require('../kern/webmaker')({ db, save, crypto, schoon, media,
  merkHuisstijl: z => webmerk && webmerk.huisstijlVoorZaak(z) });
webmerk = require('../kern/webmerk')({ db, save, scho: schoon, webmaker, findSupplier });
/* De haak vullen die de poortwachters boven express.static hebben gezet: een
   verzoek op een gekoppelde hostnaam krijgt de GEPUBLICEERDE site als HTML.
   De boardroom-schakelaar staat standaard uit; zolang die dicht is gebeurt hier
   niets en valt het verzoek gewoon door naar de site van het huis. */
const webdomeinHtml = require('../kern/webdomein-html');
eigenWeb.serveer = (req, res, next) => {
  try {
    const staat = db.data && db.data.techniek && db.data.techniek.functies;
    if (!functies.functieAan('dom-eigendomein', staat)) return next();
    const host = String(req.headers.host || '').split(':')[0];
    const d = webmaker.siteVoorHost(host);
    if (!d) return next();
    const s = d.zaakCode ? findSupplier(d.zaakCode) : null;
    // wat er BUITEN staat is de gepubliceerde stand, nooit het concept
    const site = webplatform.losSite(webmaker.publiekeStand(d), s, true);
    const pad = req.path === '/' ? '' : req.path.replace(/^\//, '').replace(/\/$/, '');
    const html = webdomeinHtml.render(site, pad);
    if (html == null) return res.status(404).type('text/plain').send('Deze pagina bestaat niet.');
    res.type('html').send(html);
  } catch (e) { next(); }
};
/* RTG Web Platform (kern/webplatform.js): genereert bedrijfssites uit het
   zaakprofiel en lost de live zaakdata-blokken op bij het openen. */
/* Wie van het personeel op de bedrijfssite mag staan: een publicatiebesluit
   van de leiding, geen veld in de personeelsadministratie. */
const webmakerTeam = require('../kern/webmaker-team')({ db, save, listStaff: accounts.listStaff });
const webplatform = require('../kern/webplatform')({ db, team: webmakerTeam });
/* Een site lezen in je eigen taal: dezelfde vertaallaag als de berichten. */
const webplatformTaal = require('../kern/webplatform-taal')({ vertaler: require('../translate') });
// AI in de Website-maker: past een ontwerp aan op een opdracht; bewaart niets zelf
const webmakerAi = require('../kern/webmaker-ai')({ anthropic, schoon });
  return { webmaker, webmerk, webmakerTeam, webplatform, webplatformTaal, webmakerAi };
};
