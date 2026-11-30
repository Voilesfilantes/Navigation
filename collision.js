// Alerte collision AIS — Marannah / Voiles Filantes
// Écoute le topic MQTT voilesfilantes/collision (publié par Node-RED sur le Pi navigation)
// et affiche un bandeau rouge en haut de la page tant que l'alerte est active.
(function () {
  var TOPIC = 'voilesfilantes/collision';
  var STALE_MS = 90000; // au-delà, l'alerte est considérée périmée (Pi hors ligne)
  var hidden = false;
  var lastActive = 0;

  var css = document.createElement('style');
  css.textContent =
    '#vfColl{position:fixed;top:0;left:0;right:0;z-index:9999;display:none;' +
    'background:#b00020;color:#fff;font:600 16px/1.3 system-ui,sans-serif;' +
    'padding:12px 16px;box-shadow:0 2px 10px rgba(0,0,0,.4);' +
    'align-items:center;gap:12px;animation:vfCollBlink 1s steps(2,start) infinite}' +
    '#vfColl b{font-size:18px}#vfColl span{flex:1}' +
    '#vfColl button{background:#fff;color:#b00020;border:0;border-radius:6px;' +
    'padding:8px 12px;font-weight:700;cursor:pointer}' +
    '@keyframes vfCollBlink{50%{background:#7a0016}}';
  document.head.appendChild(css);

  var bar = document.createElement('div');
  bar.id = 'vfColl';
  bar.innerHTML = '<b>⚠️ RISQUE DE COLLISION</b><span id="vfCollTxt"></span>' +
    '<button type="button" id="vfCollBtn">Masquer</button>';
  document.body.appendChild(bar);
  document.getElementById('vfCollBtn').onclick = function () {
    hidden = true;
    bar.style.display = 'none';
  };

  function show(d) {
    var parts = [];
    if (d.mmsi) parts.push('MMSI ' + d.mmsi);
    if (d.dist != null) parts.push(d.dist + ' m');
    if (d.bearing != null) parts.push('relèvement ' + d.bearing + '°');
    document.getElementById('vfCollTxt').textContent = parts.join(' · ');
    if (!hidden) bar.style.display = 'flex';
  }

  function hide() {
    bar.style.display = 'none';
    hidden = false; // la prochaine alerte réapparaîtra
  }

  function onMsg(t, msg) {
    if (t !== TOPIC) return;
    var d;
    try { d = JSON.parse(msg.toString()); } catch (e) { return; }
    if (d.active && (!d.ts || Date.now() - d.ts < STALE_MS)) {
      lastActive = Date.now();
      show(d);
    } else {
      hide();
    }
  }

  setInterval(function () {
    if (lastActive && Date.now() - lastActive > STALE_MS) { lastActive = 0; hide(); }
  }, 10000);

  var hooked = null;
  setInterval(function () {
    var c = (typeof mqttClient !== 'undefined') ? mqttClient : null;
    if (!c || c === hooked || typeof c.on !== 'function') return;
    hooked = c;
    c.on('message', onMsg);
    c.on('connect', function () { c.subscribe(TOPIC); });
    if (c.connected) c.subscribe(TOPIC);
  }, 1000);
})();
