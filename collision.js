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
    parts.push('CPA ' + (d.cpa != null ? (d.cpa >= 1852 ? (d.cpa / 1852).toFixed(1) + ' NM' : d.cpa + ' m') : '—'));
    if (d.tcpa != null) {
      var mn = Math.floor(Math.abs(d.tcpa) / 60), s = Math.abs(d.tcpa) % 60;
      parts.push('TCPA ' + (d.tcpa < 0 ? 'passé' : mn + ' min ' + (s < 10 ? '0' : '') + s + ' s'));
    } else {
      parts.push('TCPA —');
    }
    document.getElementById('vfCollTxt').textContent = parts.join(' · ');
    if (!hidden) bar.style.display = 'flex';
  }

  function hide() {
    bar.style.display = 'none';
    hidden = false; // la prochaine alerte réapparaîtra
  }

  // --- Bouton NAV / PORT (sous le pilote) ---
  var MODE_TOPIC = 'voilesfilantes/collision/mode';
  var CMD_TOPIC = 'voilesfilantes/collision/cmd';
  var mode = null;
  css.textContent +=
    '#vfCollMode{margin-top:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}' +
    '#vfCollMode button{flex:1;min-width:220px;padding:12px;border-radius:10px;border:2px solid #5a85a8;' +
    'background:#0a1a2e;color:#c8dff0;font:700 15px system-ui,sans-serif;cursor:pointer}' +
    '#vfCollMode button.nav{border-color:#00ff99;color:#00ff99}' +
    '#vfCollMode button.port{border-color:#5a85a8;color:#5a85a8}' +
    '#vfCollMode small{color:#5a85a8;width:100%}';
  var box = document.createElement('div');
  box.id = 'vfCollMode';
  box.innerHTML = '<button type="button" id="vfCollModeBtn">Alerte collision : …</button>' +
    '<small id="vfCollModeInfo">En attente du Pi…</small>';
  var anchor = document.querySelector('.ap-panel');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
  else document.body.appendChild(box);
  var btn = document.getElementById('vfCollModeBtn');
  var info = document.getElementById('vfCollModeInfo');

  function renderMode() {
    if (mode === 'nav') {
      btn.className = 'nav';
      btn.textContent = '🛟 Alerte collision : NAV (active) — passer en PORT';
      info.textContent = 'Bandeau + buzzer si un bateau AIS approche.';
    } else if (mode === 'port') {
      btn.className = 'port';
      btn.textContent = '⚓ Alerte collision : PORT (coupée) — passer en NAV';
      info.textContent = 'Alerte coupée au port. Pense à passer en NAV avant de partir.';
    }
  }

  btn.onclick = function () {
    if (typeof vfSignedPublish !== 'function') { info.textContent = 'Commande indisponible (clé ?)'; return; }
    var next = mode === 'nav' ? 'port' : 'nav';
    info.textContent = 'Envoi…';
    Promise.resolve(vfSignedPublish(CMD_TOPIC, { mode: next })).catch(function () {
      info.textContent = 'Échec de l\'envoi';
    });
  };

  function onMsg(t, msg) {
    if (t === MODE_TOPIC) {
      try { var m = JSON.parse(msg.toString()); mode = m.mode; renderMode(); if (mode !== 'nav') hide(); } catch (e) {}
      return;
    }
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
    c.on('connect', function () { c.subscribe(TOPIC); c.subscribe(MODE_TOPIC); });
    if (c.connected) { c.subscribe(TOPIC); c.subscribe(MODE_TOPIC); }
  }, 1000);
})();
