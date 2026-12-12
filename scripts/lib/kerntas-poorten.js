/* Volg uitsluitend expliciet bedrade dienstlezing-methoden door een bevroren
   route-interface. De interface zelf erft geen motoren: alleen een methode die
   de router werkelijk aanroept wijst naar de bestaande, enkelvoudige eigenaar.
   Fabrieken worden gelezen als AST, nooit uitgevoerd. Onbekende vormen blijven
   ongemeten; een willekeurige facade of haar deelmodules tellen niet mee. */
'use strict';
const path = require('path');
const { parse } = require('../ast/parser');
const { loop } = require('../ast/walk');
const tekst = n => n?.type === 'Literal' && n.kind === 'string'
  ? String(n.raw).slice(1, -1) : null;
const sleutel = p => !p.computed && p.key?.type === 'Identifier' ? p.key.name : null;
const lid = n => n?.type === 'MemberExpression' && !n.computed && n.property?.type === 'Identifier';
const heet = (n, object, naam) => lid(n) && n.object?.name === object && n.property.name === naam;
const bevroren = n => n?.type === 'CallExpression' && heet(n.callee, 'Object', 'freeze') ? n.arguments[0] : n;
function maakPoortherkomst(graaf, levert) {
  const bomen = new Map(), paden = new Map();
  const boom = f => {
    if (!bomen.has(f)) bomen.set(f, parse(graaf.tekst.get(f) || ''));
    return bomen.get(f);
  };
  const los = (f, spec) => {
    if (!spec?.startsWith('.')) return null;
    const p = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec));
    return [p, p + '.js', p + '/index.js'].find(x => graaf.tekst.has(x));
  };
  const requirePad = n => n?.type === 'CallExpression' && n.callee?.name === 'require'
    && n.arguments.length === 1 ? tekst(n.arguments[0]) : null;
  function voeg(pad, mod) {
    const naam = pad.join('.');
    if (paden.has(naam) && paden.get(naam) !== mod) paden.set(naam, null);
    else if (!paden.has(naam)) paden.set(naam, mod);
  }
  function fabriek(f, bronnen) {
    const diensten = new Set(); let uitvoer = null, parameter = null;
    loop(boom(f), n => {
      if (n.type === 'VariableDeclarator' && n.id?.type === 'Identifier' &&
          los(f, requirePad(n.init)) === 'server/opzet/dienstlezing.js') diensten.add(n.id.name);
      if (n.type === 'AssignmentExpression' && heet(n.left, 'module', 'exports') &&
          n.right?.type === 'ArrowFunctionExpression' && n.right.params.length === 1 &&
          n.right.params[0].type === 'Identifier') {
        parameter = n.right.params[0].name; uitvoer = bevroren(n.right.body);
      }
    });
    function volg(expr, pad) {
      expr = bevroren(expr);
      if (expr?.type === 'ObjectExpression') {
        for (const p of expr.properties) {
          if (p.type === 'SpreadElement') volg(p.argument, pad);
          else if (sleutel(p) && p.kind !== 'get' && p.kind !== 'set') volg(p.value, [...pad, sleutel(p)]);
        }
      } else if (expr?.type === 'CallExpression' && diensten.has(expr.callee?.name) &&
          expr.arguments.length === 2 && lid(expr.arguments[0]) &&
          expr.arguments[0].object?.name === parameter && expr.arguments[1]?.type === 'ArrayExpression') {
        const mod = bronnen.get(expr.arguments[0].property.name);
        const namen = expr.arguments[1].elements.map(tekst);
        if (mod && namen.length && namen.every(Boolean)) for (const naam of namen) voeg([...pad, naam], mod);
      }
    }
    if (diensten.size && parameter) volg(uitvoer, []);
  }
  for (const f of graaf.alle.filter(f => f.startsWith('server/opzet/'))) {
    if (!/Object\.assign/.test(graaf.tekst.get(f))) continue;
    loop(boom(f), n => {
      if (n.type !== 'CallExpression' || !heet(n.callee, 'Object', 'assign') ||
          n.arguments.length !== 2 || n.arguments[0]?.name !== 'kern') return;
      const aanroep = n.arguments[1], factory = los(f, requirePad(aanroep?.callee));
      if (!factory || aanroep.type !== 'CallExpression' || aanroep.arguments.length !== 1 ||
          aanroep.arguments[0]?.type !== 'ObjectExpression') return;
      const bronnen = new Map();
      for (const p of aanroep.arguments[0].properties) {
        const fn = p.value, body = fn?.body;
        if (sleutel(p) && fn?.type === 'ArrowFunctionExpression' && fn.params.length === 0 &&
            !fn.async && lid(body) && body.object?.name === 'kern') {
          const mod = levert.get(body.property.name);
          if (mod && !graaf.hub.has(mod)) bronnen.set(sleutel(p), mod);
        }
      }
      if (bronnen.size) fabriek(factory, bronnen);
    });
  }
  const wortels = new Set([...paden.keys()].map(p => p.split('.')[0]));
  function modulesVan(f) {
    if (!f || graaf.hub.has(f)) return [];
    const aliassen = new Map(), uit = new Set(), ingangen = new Set();
    const zet = (naam, pad) => {
      if (aliassen.has(naam) && JSON.stringify(aliassen.get(naam)) !== JSON.stringify(pad)) aliassen.set(naam, null);
      else if (!aliassen.has(naam)) aliassen.set(naam, pad);
    };
    const padVan = n => {
      if (n?.type === 'Identifier') return aliassen.get(n.name);
      if (lid(n)) { const basis = padVan(n.object); return basis && [...basis, n.property.name]; }
      return null;
    };
    const bind = (patroon, basis) => {
      if (patroon?.type === 'Identifier') zet(patroon.name, basis);
      else if (patroon?.type === 'ObjectPattern') for (const p of patroon.properties || []) {
        const k = sleutel(p); if (k) bind(p.value, [...basis, k]);
      }
    };
    loop(boom(f), n => {
      if (n.type !== 'AssignmentExpression' || !heet(n.left, 'module', 'exports')) return;
      const param = n.right?.params?.[0];
      if (param) ingangen.add(n.right);
      if (param?.type === 'Identifier' && ['kern', 'ctx', 'actx', 'sctx'].includes(param.name)) zet(param.name, []);
      if (param?.type === 'ObjectPattern') for (const p of param.properties || []) {
        const k = sleutel(p); if (k === 'kern') bind(p.value, []); else if (wortels.has(k)) bind(p.value, [k]);
      }
    });
    loop(boom(f), n => {
      if (n.type === 'VariableDeclarator') { const basis = padVan(n.init); if (basis) bind(n.id, basis); }
      if (n.type === 'AssignmentExpression' && n.left?.type === 'Identifier' && aliassen.has(n.left.name)) zet(n.left.name, null);
    });
    // Dezelfde spelling in een andere functie is geen herkomstbewijs.
    // Bij schaduwen of dubbele declaraties verliezen we de alias voorzichtig.
    const declaraties = new Map();
    const namen = patroon => {
      if (patroon?.type === 'Identifier') return [patroon.name];
      if (patroon?.type === 'ObjectPattern') return patroon.properties.flatMap(p => namen(p.value));
      return [];
    };
    for (const ingang of ingangen) for (const param of ingang.params)
      for (const naam of namen(param)) declaraties.set(naam, 1);
    loop(boom(f), n => {
      if (n.type === 'VariableDeclarator') for (const naam of namen(n.id))
        declaraties.set(naam, (declaraties.get(naam) || 0) + 1);
      if (Array.isArray(n.params) && !ingangen.has(n)) for (const param of n.params)
        for (const naam of namen(param)) if (aliassen.has(naam)) zet(naam, null);
    });
    for (const [naam, aantal] of declaraties) if (aantal > 1 && aliassen.has(naam)) zet(naam, null);
    loop(boom(f), (n, voorouders) => {
      if (n.type !== 'CallExpression' || !voorouders.some(v => ingangen.has(v))) return;
      const pad = padVan(n.callee), mod = pad && paden.get(pad.join('.'));
      if (mod) uit.add(mod);
    });
    return [...uit].sort();
  }
  return { modulesVan, paden };
}
module.exports = { maakPoortherkomst };
