'use strict';
/* De tekstlezer van de crypto-inventaris: shellscripts, Dockerfiles, compose- en
   workflowbestanden, en shelltekst die in een JavaScript-string staat.

   Hij bestaat omdat de zwaarste sleutels van dit huis niet in JavaScript worden
   gemaakt. De back-upenvelop is een reeks `openssl`-opdrachten in
   scripts/docker/backup-envelop.sh; een inventaris die alleen .js leest, ziet
   daar niets van en meldt dus een halve waarheid.

   Het is een LEZER VAN WOORDEN en geen shell: quotes, regelvervolgen, $( ),
   heredocs en vaste toewijzingen (NAAM='waarde') worden gevolgd, stuurlogica
   niet. Wat niet vastligt (`-algorithm "$1"`) heet niet opgelost en wordt niet
   geraden. Naar buiten gaan alleen regelnummers, vaste opdrachtnamen en labels
   uit cryptolabels.js, nooit een woord uit de bron zelf. */
const { labelVan, labelsIn, klasseVan, dubbelzinnig } = require('./cryptolabels');

/* ---------------------------------------------------------------- de lexer */

/* Splitst tekst in opdrachten: lijsten van { tekst, lijn }. `vorm: 'shell'`
   leest het bestand als geheel en gooit een fout als een quote nooit sluit: dan
   is de rest van het bestand niet gelezen, en dat mag geen groene scan worden.
   `vorm: 'regels'` is voor YAML, Dockerfiles en strings uit JavaScript: elke
   regel begint opnieuw, zodat een losse apostrof hoogstens die regel verstoort. */
function opdrachten(bron, vorm, eersteLijn = 1) {
  const uit = [];
  if (vorm === 'regels') {
    const regels = String(bron).split('\n');
    for (let r = 0; r < regels.length; r++) {
      const begin = r;
      let regel = regels[r];
      while (/\\\s*$/.test(regel) && r + 1 < regels.length) regel = regel.replace(/\\\s*$/, ' ') + regels[++r];
      lex(regel, eersteLijn + begin, uit, true);
    }
    return uit;
  }
  lex(String(bron), eersteLijn, uit, false);
  return uit;
}

function lex(s, lijn0, uit, soepel) {
  let i = 0, lijn = lijn0;
  const heredocs = [];
  const breuk = wat => { if (!soepel) throw new Error('shellregel ' + lijn + ': ' + wat + ' wordt nooit gesloten'); };
  /* Een woord met zelf weer een opdracht erin (sh -c "openssl ...") wordt nog
     een keer gelezen; de buitenste opdracht houdt het als een woord. */
  const binnen = (tekst, vanaf) => { if (OPDRACHT.test(tekst)) uit.push(...opdrachten(tekst, 'regels', vanaf)); };

  function accolade() {                                    // ${...}, op '$'
    let diep = 0; const van = i;
    for (; i < s.length; i++) {
      if (s[i] === '\n') lijn++;
      if (s[i] === '{') diep++;
      else if (s[i] === '}' && --diep === 0) { i++; break; }
    }
    return s.slice(van, i);
  }
  function dubbel() {                                      // na de openende "
    let t = '';
    while (i < s.length && s[i] !== '"') {
      if (s[i] === '\\') { if (s[i + 1] === '\n') lijn++; else t += s[i + 1] || ''; i += 2; continue; }
      if (s[i] === '$' && s[i + 1] === '(') { i += 2; lees(')'); t += '$()'; continue; }
      if (s[i] === '`') { i++; lees('`'); t += '$()'; continue; }
      if (s[i] === '$' && s[i + 1] === '{') { t += accolade(); continue; }
      if (s[i] === '\n') lijn++;
      t += s[i++];
    }
    if (i >= s.length) breuk('een dubbele quote');
    i++;
    return t;
  }
  function heredoc() {
    for (const h of heredocs.splice(0)) {
      while (i < s.length) {
        const eind = s.indexOf('\n', i), regel = s.slice(i, eind < 0 ? s.length : eind);
        i = eind < 0 ? s.length : eind + 1;
        if ((h.tab ? regel.replace(/^\t+/, '') : regel) === h.woord) { lijn++; break; }
        lex(regel, lijn++, uit, true);
      }
    }
  }
  function lees(sluit) {
    let woorden = [], woord = null, woordLijn = lijn;
    const voeg = t => { if (woord === null) { woord = ''; woordLijn = lijn; } woord += t; };
    const klaarWoord = () => { if (woord !== null) woorden.push({ tekst: woord, lijn: woordLijn }); woord = null; };
    const klaar = () => { klaarWoord(); if (woorden.length) uit.push(woorden); woorden = []; };
    while (i < s.length) {
      const c = s[i];
      if (c === '\\') { if (s[i + 1] === '\n') lijn++; else voeg(s[i + 1] || ''); i += 2; continue; }
      if (c === "'") {
        const eind = s.indexOf("'", i + 1), van = lijn;
        if (eind < 0) { breuk('een enkele quote'); voeg(s.slice(i + 1)); i = s.length; continue; }
        const t = s.slice(i + 1, eind);
        voeg(t); binnen(t, van);
        lijn += t.split('\n').length - 1; i = eind + 1; continue;
      }
      if (c === '"') { const van = lijn; i++; const t = dubbel(); voeg(t); binnen(t, van); continue; }
      if (c === '$' && s[i + 1] === '(') { voeg('$()'); i += 2; lees(')'); continue; }
      if (c === '$' && s[i + 1] === '{') { voeg(accolade()); continue; }
      if (c === '`') { i++; if (sluit === '`') { klaar(); return; } voeg('$()'); lees('`'); continue; }
      if (c === '#' && woord === null) { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (c === '\n') { klaar(); lijn++; i++; if (heredocs.length) heredoc(); continue; }
      if (/\s/.test(c) || (soepel && '[]{},'.includes(c))) { klaarWoord(); i++; continue; }
      const doc = c === '<' && /^<<(-?)\s*(['"]?)([A-Za-z_][\w-]*)\2/.exec(s.slice(i, i + 80));
      if (doc) { klaarWoord(); heredocs.push({ tab: !!doc[1], woord: doc[3] }); i += doc[0].length; continue; }
      if (c === ';' || c === '|' || c === '&') { klaar(); i++; continue; }
      if (c === '(') { klaar(); i++; lees(')'); continue; }
      if (c === ')') { klaar(); i++; if (sluit === ')') return; continue; }   // of het eind van een case-patroon
      voeg(c); i++;
    }
    klaar();
  }
  while (i < s.length) lees(null);
}

/* ------------------------------------------------ vaste namen in een script */

const TOEWIJZING = /^([A-Za-z_]\w*)=([\s\S]*)$/;
const VOORAF = new Set(['export', 'readonly', 'local', 'declare', 'then', 'do', 'else', '{', '!', 'if', 'while']);

/* NAAM -> de vaste waarden die een script aan die naam geeft. Een naam kan er
   meer hebben (ENVELOP_PQ_ALG in een case); dan tellen ze allemaal. */
function constantenVan(bron, vorm = 'shell') {
  const uit = new Map();
  for (const woorden of opdrachten(bron, vorm)) for (const w of woorden) {
    const m = TOEWIJZING.exec(w.tekst);
    if (!m) { if (VOORAF.has(w.tekst)) continue; break; }
    if (/\$/.test(m[2])) continue;
    if (!uit.has(m[1])) uit.set(m[1], new Set());
    uit.get(m[1]).add(m[2]);
  }
  return uit;
}
/* De scripts die dit script met `.` of `source` inleest, op bestandsnaam. */
function ingelezen(bron) {
  const uit = new Set();
  for (const woorden of opdrachten(bron, 'shell')) {
    const w = woorden.map(x => x.tekst).filter(t => !VOORAF.has(t));
    if ((w[0] === '.' || w[0] === 'source') && w[1]) uit.add(w[1].split('/').pop());
  }
  return [...uit];
}

/* ------------------------------------------------------ de openssl-opdracht */

const NEEMT_NAAM = new Set(['-algorithm', '-newkey', '-name', '-curve', '-curves', '-groups', '-sigalgs',
  '-client_sigalgs', '-cipher', '-ciphersuites', '-md', '-v2', '-prf', '-kdfopt', '-keyopt', '-pkeyopt', '-sigopt']);
const KORT = { '-aes128': 'AES-128-CBC', '-aes192': 'AES-192-CBC', '-aes256': 'AES-256-CBC' };
/* Per deelopdracht: welke vlag maakt er een asymmetrische bewerking van. `true`
   is altijd. Wat hier niet staat (version, rand, list, pkey, x509 zonder -req)
   leest of toont alleen en levert op zichzelf geen treffer op. */
const ASYMMETRISCH = {
  genpkey: true, genrsa: true, gendsa: true, ecparam: true, dhparam: true, rsautl: true, ca: true,
  pkeyutl: ['-encap', '-decap', '-sign', '-verify', '-encrypt', '-decrypt', '-derive'],
  cms: ['-encrypt', '-decrypt', '-sign', '-verify'], smime: ['-encrypt', '-decrypt', '-sign', '-verify'],
  dgst: ['-sign', '-verify'], req: ['-newkey', '-x509', '-new'], x509: ['-req'],
  s_client: true, s_server: true
};
const VASTE_SLEUTEL = { genrsa: 'RSA', rsautl: 'RSA', gendsa: 'DSA', ecparam: 'EC', dhparam: 'DH' };
/* Vlaggen die een oud algoritme kiezen zonder het te noemen. */
const OUDE_KEUZE = { passwd: { '-1': 'MD5', '-apr1': 'MD5' }, pkcs12: { '-legacy': '3DES' } };

const los = (woord, constanten) => {
  const m = /^\$\{?([A-Za-z_]\w*)\}?$/.exec(woord);
  if (m) return constanten.has(m[1]) ? [...constanten.get(m[1])] : [];
  return [woord.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (heel, n) =>
    constanten.has(n) && constanten.get(n).size === 1 ? [...constanten.get(n)][0] : heel)];
};

/* De waarde achter een vlag. `rsa:3072` en `rsa_padding_mode:oaep` noemen het
   algoritme voor of achter de dubbele punt. */
function labelsVanOptie(waarde) {
  const [links, rechts] = waarde.split(':');
  if (links === 'rsa_padding_mode') return [rechts === 'oaep' ? 'RSA-OAEP' : rechts === 'pss' ? 'RSA-PSS' : 'RSA'];
  if (links === 'rsa_keygen_bits') return ['RSA'];
  if (rechts !== undefined && /^(?:rsa_oaep_md|rsa_mgf1_md|digest|ec_paramgen_curve|group|hash)$/.test(links))
    return [labelVan(rechts)].filter(Boolean);
  const lijst = labelsIn(waarde);
  return lijst.length ? lijst : [labelVan(links)].filter(Boolean);
}

function leesOpenssl(args, constanten) {
  const deel = args.length ? args[0].tekst : '';
  if (!/^[a-z][a-z0-9_]*$/.test(deel)) return null;
  const vlaggen = args.map(a => a.tekst), labels = [];
  for (let i = 1; i < args.length; i++) {
    const w = vlaggen[i];
    if (NEEMT_NAAM.has(w) && args[i + 1]) {
      for (const v of los(vlaggen[++i], constanten)) labels.push(...labelsVanOptie(v));
    } else if (w[0] === '-') {
      const l = KORT[w] || labelVan(w.slice(1));
      if (l) labels.push(l);
    }
  }
  const eis = ASYMMETRISCH[deel];
  const bewerking = eis === true ? '' : eis ? eis.find(v => vlaggen.includes(v)) : null;
  if (VASTE_SLEUTEL[deel]) labels.push(VASTE_SLEUTEL[deel]);
  for (const [vlag, l] of Object.entries(OUDE_KEUZE[deel] || {})) if (vlaggen.includes(vlag)) labels.push(l);
  const asym = eis !== undefined && bewerking !== undefined;
  if (!asym && !labels.length) return null;
  return { opdracht: 'openssl ' + deel + (bewerking ? ' ' + bewerking : ''), asym,
    tls: deel === 's_client' || deel === 's_server', rol: deel, labels: [...new Set(labels)] };
}

/* ----------------------------------------------------- instellingen en randen */

/* Een sleutel die TLS stuurt. Alleen de naam gaat mee, en de waarde als die uit
   een gesloten rij komt. */
const INSTELLING = /^(RTG_TLS(?:_[A-Z0-9_]+)?|NODE_TLS_REJECT_UNAUTHORIZED|OPENSSL_CONF|minVersion|maxVersion|ecdhCurve|noTLSVerify|no-tlsv1(?:_[123])?|tls-listening-port|cipher-list|ssl_protocols|ssl_ciphers|ssl_ecdh_curve|TlsPolicy|--tls(?:v1\.[0-3]|-min-v1\.[0-3]|-max-v1\.[0-3])|--curves|--ciphers)(?:[=:]([\s\S]*))?$/;
const VERSIE = /^TLSv1(?:\.[0-3])?$/;
const vasteWaarde = v => VERSIE.test(v) ? v : /^(?:0|1|true|false|auto|Optional|Require)$/.test(v) ? v
  : labelsIn(v).length ? labelsIn(v).join(':') : null;

/* Programma's van buiten die zelf een TLS-sleuteluitwisseling of een certificaat
   regelen. RTG kiest daar alleen de configuratie van. */
const PROGRAMMA = [[/^(?:\S*\/)?certbot$/, 'TLS door certbot'], [/^(?:\S*\/)?cloudflared$/, 'TLS door cloudflared'],
  [/^(?:(?:\S*\/)?turnserver|(?:\S*\/)?coturn\/coturn[:@].*|tls-listening-port(?:=.*)?)$/, 'TLS door coturn']];
/* Andere programma's die zelf een hash nemen, ondertekenen of versleutelen. De
   waarde is het algoritme dat de naam vastlegt; null als de sleutel of een
   instelling het kiest, en dan heet het niet opgelost. */
const EIGEN_CRYPTO = { md5sum: 'MD5', sha1sum: 'SHA-1', 'ssh-keygen': null, gpg: null, gpg2: null,
  minisign: null, cosign: null, signify: null, codesign: null, age: null, wg: null };
const OVER_SSH = new Set(['ssh', 'scp', 'sftp', 'rsync']);
/* Zulke namen (`age`, `ssh`) zijn ook gewone woorden. Ze tellen alleen waar een
   programma begint: vooraan, of achter een woord dat een ander programma start. */
const START = /^(?:RUN|CMD|ENTRYPOINT|sudo|exec|command|env|nohup|time|xargs|-exec|-execdir)$/;
function starts(woorden) {
  const uit = [];
  let vooraan = true;
  woorden.forEach((w, i) => {
    if (START.test(w.tekst)) { vooraan = true; return; }
    if (!vooraan || VOORAF.has(w.tekst) || TOEWIJZING.test(w.tekst) || /^(?:-|[\w-]+:)$/.test(w.tekst)) return;
    if (w.tekst[0] === '-' && w.tekst !== '-v') return;          // xargs -0 md5sum, maar niet command -v gpg
    vooraan = false;
    uit.push({ naam: w.tekst.split('/').pop(), lijn: w.lijn, na: woorden.slice(i + 1).map(x => x.tekst) });
  });
  return uit;
}
function leesProgramma({ naam, lijn, na }, uit) {
  if (OVER_SSH.has(naam) && (naam !== 'rsync' || na.some(w => /^[^/\s]+:/.test(w)))) uit.push({ lijn, soort: 'eindpunt', protocol: 'SSH' });
  let label = Object.hasOwn(EIGEN_CRYPTO, naam) ? EIGEN_CRYPTO[naam] : undefined;
  if (naam === 'shasum' && !na.includes('-a') && !na.includes('--algorithm')) label = 'SHA-1';
  if (naam === 'ssh-keygen') label = na.includes('-t') ? labelVan(na[na.indexOf('-t') + 1]) : null;
  if (label) uit.push({ lijn, soort: 'opdracht', opdracht: naam, algoritme: label });
  else if (label === null) uit.push({ lijn, soort: 'opdracht', opdracht: naam, algoritme: null, sleutel: 'asymmetrisch', opgelost: null });
}
/* git dat iets ophaalt. Draait die code daarna, dan hangt haar echtheid aan het
   certificaat of de SSH-sleutel van de andere kant. */
function gitHaalt(woorden) {
  const g = woorden.findIndex(w => /^(?:\S*\/)?git$/.test(w.tekst));
  for (let i = g + 1; g >= 0 && i < woorden.length; i++) {
    const t = woorden[i].tekst;
    if (/^-[Cc]$/.test(t)) i++;                          // git -C map ...
    else if (t[0] !== '-') return /^(?:fetch|pull|clone)$/.test(t) ? woorden[g] : null;
  }
  return null;
}

/* ------------------------------------------------------------- de treffers */

/* Leest een lijst woorden als een opdracht. Ook crypto-scanjs.js gebruikt dit,
   voor spawnSync('openssl', ['req', ...]): die woorden zijn al gesplitst. */
function scanWoorden(woorden, constanten = new Map()) {
  const uit = [];
  const verwijs = (lijn, label) => uit.push({ lijn, soort: 'algoritmeverwijzing', algoritme: label });
  const op = woorden.findIndex(w => /^(?:\S*\/)?openssl$/.test(w.tekst));
  const ssl = op >= 0 && woorden[op - 1]?.tekst !== '-v' ? leesOpenssl(woorden.slice(op + 1), constanten) : null;
  if (ssl) {
    const lijn = woorden[op].lijn;
    for (const l of ssl.labels) uit.push({ lijn, soort: 'opdracht', opdracht: ssl.opdracht, algoritme: l });
    const sleutel = ssl.labels.filter(l => ['kwantumkwetsbaar', 'post-kwantum', 'hybride'].includes(klasseVan(l)));
    if (ssl.tls) uit.push({ lijn, soort: 'eindpunt', protocol: ssl.rol === 's_server' ? 'TLS-server' : 'TLS-client' });
    else if (ssl.asym && !sleutel.length)
      uit.push({ lijn, soort: 'opdracht', opdracht: ssl.opdracht, algoritme: null, sleutel: 'asymmetrisch', opgelost: null });
  }
  const git = gitHaalt(woorden);
  if (git) uit.push({ lijn: git.lijn, soort: 'eindpunt', protocol: 'TLS of SSH door git' });
  if (!ssl) for (const p of starts(woorden)) leesProgramma(p, uit);
  const genoemd = new Set(uit.map(t => t.algoritme));                   // ssh-keygen -t ed25519 telt een keer
  for (let i = 0; i < (ssl ? op : woorden.length); i++) {
    const w = woorden[i], m = TOEWIJZING.exec(w.tekst.replace(/^--?/, ''));
    const kaal = w.tekst.replace(/:$/, '');
    const inst = INSTELLING.exec(kaal);
    if (inst) {
      const rauw = inst[2] !== undefined ? inst[2] : /:$/.test(w.tekst) || inst[1][0] === '-' ? (woorden[i + 1] || {}).tekst : '';
      uit.push({ lijn: w.lijn, soort: 'instelling', instelling: inst[1], waarde: rauw ? vasteWaarde(rauw) : null });
    }
    for (const [re, protocol] of PROGRAMMA)
      if (re.test(w.tekst)) uit.push({ lijn: w.lijn, soort: 'eindpunt', protocol });
    for (const v of los(m ? m[2] : w.tekst, constanten)) for (const l of labelsIn(v))
      if (!dubbelzinnig(v) && (ssl || !genoemd.has(l))) verwijs(w.lijn, l);
  }
  return uit;
}

function scanTekst(bron, { vorm = 'shell', constanten = new Map(), eersteLijn = 1 } = {}) {
  const eigen = constantenVan(bron, vorm);
  for (const [k, v] of constanten) eigen.set(k, new Set([...(eigen.get(k) || []), ...v]));
  return opdrachten(bron, vorm, eersteLijn).flatMap(w => scanWoorden(w, eigen));
}

/* Een woord met zelf weer een opdracht erin: sh -c "openssl ...". */
const OPDRACHT = /openssl\s+\w|\b(?:ssh-keygen|gpg2?|minisign)\s+-|\bcosign\s+[a-z]|\b(?:md5sum|sha1sum|shasum)\s|\b(?:ssh|scp|sftp)[ \t][^\n'"`]*@/;
/* Woorden die een string in JavaScript tot shelltekst of TLS-configuratie maken. */
const SHELLTEKST = new RegExp(OPDRACHT.source + '|\\bcertbot\\b|\\bcloudflared\\s|tls-listening-port|\\bno-tlsv1\\b|ssl_protocols|ssl_ecdh_curve');
/* De programma's die een argumentenlijst in JavaScript kan starten. */
const PROGRAMMAS = ['openssl', 'shasum', ...Object.keys(EIGEN_CRYPTO), ...OVER_SSH];

module.exports = { scanTekst, scanWoorden, constantenVan, ingelezen, opdrachten, vasteWaarde, SHELLTEKST, PROGRAMMAS };
