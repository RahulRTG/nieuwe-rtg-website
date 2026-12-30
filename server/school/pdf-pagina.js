/* School (deelmodule): een pdf-pagina lezen als losse stukjes tekst met hun
   plek. Hoort bij ./invoer-pdf.js; ./pdf-opmaak.js maakt er regels van. */
'use strict';
const { fout } = require('./invoer-xml');
const { Lezer, Naam, Tekst, Woord, EINDE } = require('./pdf-objecten');
const { letters, alsUtf16 } = require('./pdf-letters');

const MAX_OPDRACHTEN = 3000000, MAX_STUKJES = 400000, MAX_OP_BLAD = 20000, MAX_VORM = 12;
const maal = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const getal = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

function lezer(doc) {
  const soorten = new Map(), teller = { op: 0, stukjes: 0 };
  const type = (f) => { if (!soorten.has(f)) soorten.set(f, letters(doc, f)); return soorten.get(f); };

  /* Geeft { breed, hoog, stukjes, beelden, bijzaak }; bijzaak telt de kop- en
     voetregels die het bestand zelf zo noemt. Een stukje is { x, y, b, maat, t, vet },
     met y van boven naar beneden. */
  return function pagina(p) {
    const doos = (Array.isArray(p.CropBox) && p.CropBox.length === 4 ? p.CropBox : Array.isArray(p.MediaBox) && p.MediaBox.length === 4 ? p.MediaBox : [0, 0, 595, 842]).map(v => getal(doc.haal(v)));
    const x0 = Math.min(doos[0], doos[2]), y0 = Math.min(doos[1], doos[3]), W = Math.abs(doos[2] - doos[0]), H = Math.abs(doos[3] - doos[1]);
    const draai = ((getal(p.Rotate) % 360) + 360) % 360;
    // na deze omzetting is (0,0) linksboven, zoals u de pagina ziet
    const basis = draai === 90 ? [0, 1, 1, 0, -y0, -x0] : draai === 180 ? [-1, 0, 0, 1, x0 + W, -y0] : draai === 270 ? [0, -1, -1, 0, y0 + H, x0 + W] : [1, 0, 0, -1, -x0, y0 + H];
    const breed = draai % 180 ? H : W, hoog = draai % 180 ? W : H;
    const stukjes = []; let beelden = 0, bijzaak = 0;

    function voer(bytes, bron, begin, diep) {
      const l = new Lezer(bytes.toString('latin1'), 0, false);
      let g = { m: begin, f: null, maat: 0, tc: 0, tw: 0, tz: 1, tl: 0, ts: 0 }, tm = [1, 0, 0, 1, 0, 0], tlm = tm, rij = [];
      const stapel = [], merk = [];
      const stil = () => merk.some(x => x.stil);
      const middel = (soort, naam) => (naam instanceof Naam ? doc.veld(doc.veld(bron, soort), naam.n) : null);
      const nieuwe = (x, y) => { tlm = maal([1, 0, 0, 1, x, y], tlm); tm = tlm; };

      function schrijf(s) {
        if (!g.f || !(s instanceof Tekst)) return;
        const start = maal([g.maat * g.tz, 0, 0, g.maat, 0, g.ts], maal(tm, g.m));
        let t = '', w = 0;
        const klaar = () => {
          if (t.trim() && stil()) { const m = merk.find(x => x.stil); if (!m.geteld) { m.geteld = true; bijzaak++; } }
          else if (t.trim()) {
            // alleen gewone, liggende regels; een schuin watermerk is geen lestekst
            const maat = Math.hypot(start[2], start[3]), hier = maal([1, 0, 0, 1, van, 0], maal(tm, g.m)), eind = maal([1, 0, 0, 1, w, 0], maal(tm, g.m));
            if (Math.abs(start[1]) < 0.05 * Math.abs(start[0]) && start[0] > 0 && maat > 0.5) {
              if (++teller.stukjes > MAX_STUKJES || stukjes.length > MAX_OP_BLAD) throw fout('Deze pdf is te ingewikkeld om in te lezen.');
              stukjes.push({ x: hier[4], y: start[5], b: eind[4] - hier[4], maat, t, vet: g.f.vet });
            }
          }
          t = ''; van = w;
        };
        let van = 0;
        for (const c of g.f.lees(s.s)) {
          const stap = (c.w / 1000 * g.maat + g.tc + (c.spatie ? g.tw : 0)) * g.tz;
          // een spatie knipt: zo tellen de echte plekken en niet onze schatting
          if (c.t === ' ' || c.t === '\u00A0') { klaar(); w += stap; van = w; continue; }
          t += c.t; w += stap;
        }
        klaar();
        tm = maal([1, 0, 0, 1, w, 0], tm);
      }

      for (let v = l.waarde(); v !== EINDE; v = l.waarde()) {
        if (++teller.op > MAX_OPDRACHTEN) throw fout('Deze pdf is te ingewikkeld om in te lezen.');
        if (!(v instanceof Woord)) { if (rij.length < 200) rij.push(v); continue; }
        const a = rij; rij = [];
        switch (v.w) {
          case 'q': if (stapel.length < 200) stapel.push(Object.assign({}, g)); break;
          case 'Q': if (stapel.length) g = stapel.pop(); break;
          case 'cm': g.m = maal(a.slice(0, 6).map(getal).concat([0, 0, 0, 0, 0, 0]).slice(0, 6), g.m); break;
          case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
          case 'Tf': { const f = middel('Font', a[0]); g.f = f instanceof Map ? type(f) : null; g.maat = getal(a[1]); break; }
          case 'Tc': g.tc = getal(a[0]); break;
          case 'Tw': g.tw = getal(a[0]); break;
          case 'Tz': g.tz = getal(a[0]) / 100 || 1; break;
          case 'TL': g.tl = getal(a[0]); break;
          case 'Ts': g.ts = getal(a[0]); break;
          case 'Td': nieuwe(getal(a[0]), getal(a[1])); break;
          case 'TD': g.tl = -getal(a[1]); nieuwe(getal(a[0]), getal(a[1])); break;
          case 'Tm': tm = tlm = a.slice(0, 6).map(getal).concat([0, 0, 0, 0, 0, 0]).slice(0, 6); break;
          case 'T*': nieuwe(0, -g.tl); break;
          case 'Tj': schrijf(a[0]); break;
          case '\'': nieuwe(0, -g.tl); schrijf(a[0]); break;
          case '"': g.tw = getal(a[0]); g.tc = getal(a[1]); nieuwe(0, -g.tl); schrijf(a[2]); break;
          case 'TJ': for (const x of Array.isArray(a[0]) ? a[0] : []) { if (typeof x === 'number') tm = maal([1, 0, 0, 1, -x / 1000 * g.maat * g.tz, 0], tm); else schrijf(x); } break;
          case 'BMC': case 'BDC': {
            if (merk.length > 200) break;
            const eig = a[1] instanceof Naam ? middel('Properties', a[1]) : a[1], act = eig instanceof Map ? doc.haal(eig.get('ActualText')) : null;
            const m = { stil: a[0] instanceof Naam && a[0].n === 'Artifact' }; // de maker zegt zelf: dit hoort niet bij de tekst
            if (act instanceof Tekst && !stil() && !m.stil) { m.van = stukjes.length; m.vervang = act.s.startsWith('\xFE\xFF') ? alsUtf16(act.s.slice(2, 2 + ((act.s.length - 2) & ~1))) : act.s; }
            merk.push(m); break;
          }
          case 'EMC': {
            const m = merk.pop();
            if (m && m.vervang !== undefined && stukjes.length > m.van) { // de maker geeft de juiste tekst bij deze letters
              const deel = stukjes.splice(m.van), k = deel[0], z = deel[deel.length - 1];
              if (deel.every(x => Math.abs(x.y - k.y) < k.maat)) { if (m.vervang.trim()) stukjes.push(Object.assign({}, k, { t: m.vervang.trim(), b: Math.max(1, z.x + z.b - k.x) })); }
              else stukjes.push(...deel);
            }
            break;
          }
          case 'Do': {
            const x = middel('XObject', a[0]), soort = x && doc.veld(x, 'Subtype');
            if (stil() || !(soort instanceof Naam)) break;
            if (soort.n === 'Image') { const maat = Math.min(Math.hypot(g.m[0], g.m[1]), Math.hypot(g.m[2], g.m[3])); if (maat > 24) beelden++; } // een lijntje of stip telt niet
            else if (soort.n === 'Form' && diep < MAX_VORM) {
              const b = doc.inhoud(x), mx = doc.veld(x, 'Matrix');
              if (b) voer(b, doc.veld(x, 'Resources') || bron, Array.isArray(mx) && mx.length === 6 ? maal(mx.map(q => getal(doc.haal(q))), g.m) : g.m, diep + 1);
            }
            break;
          }
          case 'BI': {
            const e = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g; e.lastIndex = l.p;
            const m = e.exec(l.s); l.p = m ? m.index + 3 : l.s.length; beelden++; break;
          }
        }
      }
    }
    const c = doc.haal(p.d.get('Contents')), delen = (Array.isArray(c) ? c : [c]).map(x => doc.inhoud(x)).filter(Boolean);
    voer(Buffer.concat(delen.flatMap(d => [d, Buffer.from('\n')])), p.Resources, basis, 0);
    return { breed, hoog, stukjes, beelden, bijzaak };
  };
}

module.exports = { lezer };
