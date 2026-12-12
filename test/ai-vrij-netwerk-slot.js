/*
  AI-vrij-werkt: een kleine netwerkgrens voor de kwalificatieproef.

  De proef start de echte server in een kindproces. Alleen `RTG_AI_UIT=1`
  testen zegt nog niet dat een regressie naar een provider zichtbaar zou zijn:
  een vergeten sleutel kan anders een echt netwerkverzoek doen. Dit preload-
  bestand laat loopback-verkeer voor de lokale testserver door, maar blokkeert
  iedere uitgaande verbinding naar een andere host. Het is uitsluitend actief
  wanneer de kwalificatiescript de marker zet; productiecode laadt dit nooit.

  Dit is geen algemene firewall en ook geen uitspraak over alle netwerkverkeer
  van de app. Het is een testvangnet rond modelproviders: als de harde no-model
  stand toch een modelclient probeert te gebruiken, valt de proef luid af.
*/
'use strict';

if (process.env.RTG_AI_VRIJ_NETWERK_SLOT === '1') {
  const net = require('node:net');
  const tls = require('node:tls');

  const isLoopback = (host) => {
    const waarde = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
    return !waarde || waarde === 'localhost' || waarde === '::1' ||
      waarde === '0.0.0.0' || waarde === '::' || /^127(?:\.\d{1,3}){3}$/.test(waarde);
  };

  const hostVan = (args) => {
    // `net.connect()` normaliseert zelf al naar `[opties, callback]` voordat
    // het Socket.connect aanroept. De prototype-haak ziet dus soms die array
    // in plaats van de openbare aanroepvorm.
    const eerste = Array.isArray(args[0]) ? args[0][0] : args[0];
    if (typeof eerste === 'string') return null; // Unix socket, geen netwerkhost.
    if (eerste && typeof eerste === 'object') return eerste.host || eerste.hostname || null;
    const tweede = args[1];
    // net.connect(poort, host) en tls.connect(poort, host) zijn allebei
    // geldige Node-vormen. Zonder deze tak zou precies die korte vorm langs
    // de proefgrens kunnen glippen.
    if (typeof eerste === 'number' && typeof tweede === 'string') return tweede;
    return tweede && typeof tweede === 'object' ? (tweede.host || tweede.hostname || null) : null;
  };

  const blokkeer = (host) => {
    const fout = new Error('AI-vrij netwerk-slot blokkeerde uitgaande verbinding naar ' + host);
    fout.code = 'RTG_AI_VRIJ_NETWERK_GEBLOKKEERD';
    throw fout;
  };

  const origineelSocketConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function aiVrijConnect(...args) {
    const host = hostVan(args);
    if (host && !isLoopback(host)) blokkeer(host);
    return origineelSocketConnect.apply(this, args);
  };

  const origineelTlsConnect = tls.connect;
  tls.connect = function aiVrijTlsConnect(...args) {
    const host = hostVan(args);
    if (host && !isLoopback(host)) blokkeer(host);
    return origineelTlsConnect.apply(this, args);
  };
}
