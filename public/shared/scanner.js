/* RTG Scanner (camera-bediening): opent de camera, pakt frames en leest er codes
   uit -- QR en, waar de browser dat kan, ook streepjescodes (EAN/Code128 e.d.).
   Eerst de ingebouwde BarcodeDetector; heeft de browser die niet, dan valt hij
   terug op onze eigen QR-beeld-decoder (public/shared/qrscan.js). Geen externe
   pakketten en geen beeld verlaat het toestel: elk frame wordt lokaal ontleed.

   Gebruik (in de app):
     const s = new RTGScanner.Scanner({ video: el, onCode: c => ... });
     await s.start();   // vraagt cameratoegang
     s.stop();          // camera vrijgeven
   De pure helpers (grijs, leesGrijs) zijn los te toetsen zonder camera. */
(function (root) {
  'use strict';
  // qrscan lui ophalen: in Node via require, in de browser via de globale die
  // qrscan.js zet -- zo maakt de laadvolgorde van de scripts niet uit.
  function codec() {
    if (typeof require !== 'undefined') { try { return require('./qrscan'); } catch (e) {} }
    return root.RTGQRScan || null;
  }
  function heeftNativeDetector() { return typeof root.BarcodeDetector !== 'undefined'; }
  function ondersteundeFormaten() {
    if (!heeftNativeDetector()) return Promise.resolve([]);
    try { return root.BarcodeDetector.getSupportedFormats().catch(function () { return []; }); }
    catch (e) { return Promise.resolve([]); }
  }

  // RGBA-ImageData -> grijswaarden (Rec.601-luma, geheeltallig voor snelheid)
  function grijs(imgData) {
    var d = imgData.data, n = imgData.width * imgData.height, g = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return g;
  }
  // een grijswaardebeeld door onze eigen QR-decoder halen (tekst of null)
  function leesGrijs(gray, w, h) {
    var c = codec();
    if (!c) return null;
    try { var uit = c.decodeImage(gray, w, h); return uit && uit.tekst ? uit.tekst : null; } catch (e) { return null; }
  }

  function Scanner(opties) {
    opties = opties || {};
    this.video = opties.video || (typeof document !== 'undefined' ? document.createElement('video') : null);
    /* Stil, altijd. Dit element bestaat om frames uit te lezen en hangt vaak niet
       eens in de pagina; als er ooit een stroom met geluid in komt, hoort daar
       geen onaangekondigd geluid uit te komen. check.js regel 49 rekent hierop. */
    if (this.video) this.video.muted = true;
    this.onCode = opties.onCode || function () {};
    this.onFout = opties.onFout || function () {};
    // welke codesoorten de native detector mag zoeken (streepjescodes + QR)
    this.formaten = opties.formaten || ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf'];
    this.interval = opties.interval || 220;   // ms tussen scans: zuinig, geen oneindige haast
    this.maxBreedte = opties.maxBreedte || 640; // frame omlaag schalen voor de eigen decoder
    this.herhaalMs = opties.herhaalMs || 1500;  // dezelfde code niet vaker dan dit melden
    this.canvas = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
    this.ctx = this.canvas ? this.canvas.getContext('2d', { willReadFrequently: true }) : null;
    this.stream = null; this.detector = null; this.actief = false;
    this._laatste = null; this._laatsteTijd = 0; this._timer = null;
    this._ronde = 0; this._start = null;
  }

  Scanner.prototype.start = function () {
    var self = this;
    if (this.actief) return Promise.resolve();
    if (this._start) return this._start;
    /* Via shared/media.js: die stelt de diagnose en draagt hem in de fout mee,
       zodat de scanknop hem kan tonen. De oude Error('camera niet beschikbaar')
       was voor iedere oorzaak dezelfde tekst, en dus voor geen enkele bruikbaar.
       De pure helpers van dit bestand worden ook in Node getoetst; daar is er
       geen mediapoort en ook geen camera, en dan hoort start() te weigeren met
       een fout die zegt wat er mist. */
    if (!root.RTGMedia) return Promise.reject(new Error('shared/media.js is niet geladen; zonder mediapoort gaat de camera niet open'));
    var ronde = ++this._ronde;
    /* Stop kan tijdens toestemming of video.play vallen. Iedere voortzetting
       hoort bij deze ene start; een late stream wordt direct vrijgegeven en
       mag geen nieuwere start overnemen of een scanlus achterlaten. */
    var bezig = (async function () {
      try {
        var stream = await root.RTGMedia.camera({ achter: true, video: { width: { ideal: 1280 } }, stil: true });
        if (ronde !== self._ronde) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        self.stream = stream; self.video.srcObject = stream;
        self.video.setAttribute('playsinline', ''); self.video.muted = true;
        await self.video.play();
        if (ronde !== self._ronde) return;
        if (heeftNativeDetector()) {
          try { self.detector = new root.BarcodeDetector({ formats: self.formaten }); }
          catch (e) { self.detector = null; } // formaat niet gesteund -> eigen decoder
        }
        self.actief = true; self._lus();
      } catch (e) {
        if (ronde !== self._ronde) return;
        self.stop();
        throw e;
      }
    })();
    this._start = bezig;
    var klaar = function () { if (self._start === bezig) self._start = null; };
    bezig.then(klaar, klaar);
    return bezig;
  };

  Scanner.prototype.stop = function () {
    this._ronde++; this._start = null;
    this.actief = false;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (this.stream) { this.stream.getTracks().forEach(function (t) { t.stop(); }); this.stream = null; }
    if (this.video) this.video.srcObject = null;
  };

  Scanner.prototype._treffer = function (tekst, formaat) {
    var nu = Date.now();
    if (tekst === this._laatste && nu - this._laatsteTijd < this.herhaalMs) return; // ontdubbelen
    this._laatste = tekst; this._laatsteTijd = nu;
    try { this.onCode({ tekst: tekst, formaat: formaat || 'qr_code' }); } catch (e) {}
  };

  Scanner.prototype._lus = function () {
    var self = this;
    if (!this.actief) return;
    var ronde = this._ronde;
    var huidig = function () { return self.actief && self._ronde === ronde; };
    var klaar = function () { if (huidig()) self._timer = setTimeout(function () { self._lus(); }, self.interval); };
    var vw = this.video ? this.video.videoWidth : 0, vh = this.video ? this.video.videoHeight : 0;
    if (!vw || !vh) { klaar(); return; }
    if (this.detector) {
      this.detector.detect(this.video).then(function (codes) {
        if (huidig() && codes && codes.length) self._treffer(codes[0].rawValue, codes[0].format);
      }).catch(function (e) { if (huidig()) self.onFout(e); }).then(klaar);
      return;
    }
    // eigen weg: frame naar canvas, omlaag schalen, grijs, decoderen
    try {
      var schaal = Math.min(1, this.maxBreedte / vw);
      var w = Math.round(vw * schaal), h = Math.round(vh * schaal);
      this.canvas.width = w; this.canvas.height = h;
      this.ctx.drawImage(this.video, 0, 0, w, h);
      var tekst = leesGrijs(grijs(this.ctx.getImageData(0, 0, w, h)), w, h);
      if (tekst) this._treffer(tekst, 'qr_code');
    } catch (e) { this.onFout(e); }
    klaar();
  };

  var api = { Scanner: Scanner, heeftNativeDetector: heeftNativeDetector, ondersteundeFormaten: ondersteundeFormaten, grijs: grijs, leesGrijs: leesGrijs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RTGScanner = api;
})(typeof self !== 'undefined' ? self : this);
