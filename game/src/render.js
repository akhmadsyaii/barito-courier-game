// Chase-view renderer: projected river-delta terrain strips, villages,
// trees, boats, gold rings, the big blue seaplane, lit instruments and HUD.
// Pure canvas shapes, no images, readable at thumbnail size.
(function () {
  'use strict';
  var BC = window.BC;
  var W = 1280, H = 720, F = 560;

  var TERRAIN = ['#2e7fa8', '#e3cf9e', '#63a854', '#2f7a42', '#548c52', '#7f9a7d'];
  var TERRAIN_FAR = ['#6fa8c4', '#e8dcb4', '#8cba80', '#639a6a', '#7ca37c', '#9db29b'];

  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function text(ctx, s, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }

  function projector(game) {
    var p = game.plane;
    var camX = p.x - p.bank * 26;
    var camY = p.y + 17;
    var horizon = 292 - p.pitchVis * 52;
    return {
      horizon: horizon,
      project: function (x, y, z) {
        var dz = z - p.z + 34;
        if (dz < 9) return null;
        var s = F / dz;
        return { x: W / 2 + (x - camX) * s, y: horizon + (camY - y) * s, s: s, dz: dz };
      }
    };
  }

  function drawSky(ctx, game, horizon) {
    var sky = BC.SKIES[game.world.def.sky];
    var g = ctx.createLinearGradient(0, 0, 0, horizon + 90);
    g.addColorStop(0, sky.top); g.addColorStop(0.62, sky.mid); g.addColorStop(1, sky.low);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun / moon
    var sx = 1010, sy = game.world.def.sky === 'night' ? 96 : 118;
    var glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
    glow.addColorStop(0, 'rgba(255,240,190,0.85)'); glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 150, 0, 6.29); ctx.fill();
    ctx.fillStyle = sky.sun; ctx.beginPath(); ctx.arc(sx, sy, game.world.def.sky === 'night' ? 30 : 42, 0, 6.29); ctx.fill();
    if (game.world.def.sky === 'night') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (var i = 0; i < 90; i++) {
        var a = Math.sin(i * 127.1) * 43758.5, b = Math.sin(i * 311.7) * 12543.8;
        ctx.fillRect(Math.abs(a % 1) * W, Math.abs(b % 1) * 240, 2, 2);
      }
    }
    // Far mountain silhouettes, scrolling slowly with distance.
    ctx.fillStyle = shade('#3d6b74', 1 - sky.dark * 0.55);
    ctx.beginPath(); ctx.moveTo(0, horizon + 4);
    for (var x = 0; x <= W; x += 64) {
      var hgt = 52 + Math.abs(Math.sin((x + game.plane.z * 0.06) * 0.008)) * 96 + Math.sin(x * 0.021) * 18;
      ctx.lineTo(x, horizon + 4 - hgt);
    }
    ctx.lineTo(W, horizon + 4); ctx.closePath(); ctx.fill();
    // Clouds
    var dark = game.world.def.sky === 'storm' || game.world.def.sky === 'squall';
    for (var c = 0; c < 9; c++) {
      var cz = Math.floor(game.plane.z / 700) * 700 + c * 700;
      var cx = 140 + ((c * 389 + Math.floor(game.plane.z / 700) * 173) % 1040);
      var cy = 58 + (c % 3) * 44 - ((game.plane.z - cz) * 0.012);
      ctx.fillStyle = dark ? 'rgba(52,66,80,0.88)' : 'rgba(255,252,244,0.88)';
      [[0, 0, 62], [48, 8, 46], [-50, 10, 44], [8, -18, 42]].forEach(function (b) {
        ctx.beginPath(); ctx.ellipse(cx + b[0], cy + b[1], b[2], b[2] * 0.42, 0, 0, 6.29); ctx.fill();
      });
    }
  }

  function drawTerrain(ctx, game, proj) {
    var p = game.plane;
    var depths = [];
    var d = 26;
    while (d < 1750) { depths.push(d); d = d * 1.16 + 7; }
    for (var i = depths.length - 1; i > 0; i--) {
      var dFar = depths[i], dNear = depths[i - 1];
      var zFar = p.z + dFar, zNear = p.z + dNear;
      var fogF = Math.min(1, dFar / 1500);
      var seg = 120;
      for (var x0 = p.x - 1560; x0 < p.x + 1560; x0 += seg) {
        var kind = BC.groundKind(x0 + seg / 2, zNear);
        var base = fogF > 0.55 ? TERRAIN_FAR[kind] : TERRAIN[kind];
        var checker = ((Math.floor((x0 + seg / 2) / seg) + Math.floor(zNear / 190)) % 2 === 0) ? 1 : 0.93;
        var a = proj.project(x0, BC.groundH(x0, zFar), zFar);
        var b = proj.project(x0 + seg, BC.groundH(x0 + seg, zFar), zFar);
        var c2 = proj.project(x0 + seg, BC.groundH(x0 + seg, zNear), zNear);
        var e = proj.project(x0, BC.groundH(x0, zNear), zNear);
        if (!a || !b || !c2 || !e) continue;
        ctx.fillStyle = shade(base, checker * (1 - BC.SKIES[game.world.def.sky].dark * 0.42));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(e.x, e.y);
        ctx.closePath(); ctx.fill();
        if (kind === 0 && dNear < 620 && ((Math.floor(zNear / 130) + Math.floor(x0 / seg)) % 3 === 0)) {
          ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = Math.max(1, 90 / dNear);
          ctx.beginPath(); ctx.moveTo(e.x + 8, e.y - 2); ctx.lineTo(c2.x - 8, c2.y - 2); ctx.stroke();
        }
      }
    }
  }

  function drawRunway(ctx, game, proj) {
    var w = game.world;
    for (var z = w.runwayZ; z < w.length + 200; z += 85) {
      [-78, 78].forEach(function (off) {
        var pt = proj.project(BC.riverX(z) + off, 1, z);
        if (!pt || pt.dz > 1500) return;
        var s = Math.max(2, pt.s * 5);
        ctx.fillStyle = '#ff7847';
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y, s, s * 0.62, 0, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(pt.x, pt.y - s * 0.8, Math.max(1.6, s * 0.34), 0, 6.29); ctx.fill();
      });
    }
    var sign = proj.project(BC.riverX(w.runwayZ) + 118, 16, w.runwayZ);
    if (sign && sign.dz < 1100) {
      ctx.fillStyle = '#123c56'; rr(ctx, sign.x - 52 * sign.s * 0.24, sign.y - 30 * sign.s * 0.24, 104 * sign.s * 0.24, 34 * sign.s * 0.24, 5); ctx.fill();
      text(ctx, 'RUNWAY', sign.x, sign.y - 13 * sign.s * 0.24, Math.max(9, 15 * sign.s * 0.24), '#ffe9a8', 'center', 800);
    }
  }

  function drawVillage(ctx, game, proj, v) {
    var base = proj.project(v.x, BC.groundH(v.x, v.z), v.z);
    if (!base || base.dz > 1450 || base.x < -260 || base.x > W + 260) return;
    var s = base.s;
    for (var i = 0; i < v.houses; i++) {
      var off = (i - v.houses / 2) * 26;
      var hx = base.x + off * s * 0.9, hy = base.y - Math.abs(off) * s * 0.12;
      var hw = Math.max(3, 22 * s), hh = Math.max(3, 17 * s);
      ctx.strokeStyle = 'rgba(70,48,30,0.9)'; ctx.lineWidth = Math.max(1, 2.2 * s);
      ctx.beginPath();
      ctx.moveTo(hx - hw * 0.36, hy); ctx.lineTo(hx - hw * 0.36, hy - hh * 0.55);
      ctx.moveTo(hx + hw * 0.36, hy); ctx.lineTo(hx + hw * 0.36, hy - hh * 0.55); ctx.stroke();
      ctx.fillStyle = i % 2 ? '#c98d54' : '#e0aa6b';
      ctx.fillRect(hx - hw / 2, hy - hh * 1.25, hw, hh * 0.75);
      ctx.fillStyle = i % 3 ? '#8a4b32' : '#a85f3a';
      ctx.beginPath(); ctx.moveTo(hx - hw * 0.68, hy - hh * 1.22); ctx.lineTo(hx, hy - hh * 1.85);
      ctx.lineTo(hx + hw * 0.68, hy - hh * 1.22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffdf8a';
      ctx.fillRect(hx - hw * 0.16, hy - hh * 1.05, Math.max(1.5, hw * 0.3), Math.max(1.5, hh * 0.34));
    }
    if (base.dz < 760) text(ctx, v.name.toUpperCase(), base.x, base.y + 16 * s, Math.max(10, 13 * s), 'rgba(255,246,220,0.92)', 'center', 800);
  }

  function drawTree(ctx, game, proj, t) {
    var base = proj.project(t.x, BC.groundH(t.x, t.z), t.z);
    if (!base || base.dz > 1250 || base.x < -90 || base.x > W + 90) return;
    var s = base.s, h = t.h * s;
    ctx.strokeStyle = '#5d4028'; ctx.lineWidth = Math.max(1, 3 * s);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - h * 0.55); ctx.stroke();
    if (t.palm) {
      ctx.strokeStyle = '#2e7d46'; ctx.lineWidth = Math.max(1, 3.4 * s);
      for (var i = 0; i < 6; i++) {
        var a = -2.7 + i * 0.52;
        ctx.beginPath(); ctx.moveTo(base.x, base.y - h * 0.58);
        ctx.quadraticCurveTo(base.x + Math.cos(a) * h * 0.5, base.y - h * 0.58 + Math.sin(a) * h * 0.34,
          base.x + Math.cos(a) * h * 0.72, base.y - h * 0.4 + Math.sin(a) * h * 0.3); ctx.stroke();
      }
    } else {
      ctx.fillStyle = shade(t.tone > 0.5 ? '#2f7a3e' : '#3f9148', 1 - BC.SKIES[game.world.def.sky].dark * 0.4);
      [[0, 0.78, 0.42], [-0.24, 0.58, 0.32], [0.24, 0.6, 0.34]].forEach(function (b) {
        ctx.beginPath(); ctx.arc(base.x + b[0] * h, base.y - h * b[1], h * b[2], 0, 6.29); ctx.fill();
      });
    }
  }

  function drawBoat(ctx, game, proj, boat) {
    var pt = proj.project(boat.x, 0, boat.z + Math.sin(game.time * 0.4 + boat.drift) * 6);
    if (!pt || pt.dz > 1050) return;
    var s = pt.s;
    ctx.fillStyle = boat.tone > 0.5 ? '#b3543e' : '#3e7cb3';
    ctx.beginPath();
    ctx.moveTo(pt.x - 26 * s, pt.y); ctx.lineTo(pt.x + 26 * s, pt.y);
    ctx.lineTo(pt.x + 17 * s, pt.y - 9 * s); ctx.lineTo(pt.x - 17 * s, pt.y - 9 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2e3c2'; ctx.fillRect(pt.x - 9 * s, pt.y - 20 * s, 18 * s, 11 * s);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, 2 * s);
    ctx.beginPath(); ctx.moveTo(pt.x - 34 * s, pt.y + 3 * s); ctx.lineTo(pt.x + 34 * s, pt.y + 3 * s); ctx.stroke();
  }

  function drawRing(ctx, game, proj, r, isNext) {
    if (r.done || r.missed) return;
    var pt = proj.project(r.x, r.y, r.z);
    if (!pt || pt.dz > 1650) return;
    var rad = (r.r || game.ringR) * pt.s;
    if (rad < 3) return;
    var pulse = 1 + Math.sin(game.time * 4) * 0.025;
    // Beacon column so the target reads from far away.
    var ground = proj.project(r.x, 0, r.z);
    if (ground) {
      var bg = ctx.createLinearGradient(0, pt.y, 0, ground.y);
      bg.addColorStop(0, 'rgba(255,205,80,0.30)'); bg.addColorStop(1, 'rgba(255,205,80,0)');
      ctx.fillStyle = bg; ctx.fillRect(pt.x - rad * 0.16, pt.y, rad * 0.32, Math.max(0, ground.y - pt.y));
    }
    ctx.strokeStyle = r.gate ? '#ff9d45' : '#ffc93c';
    ctx.lineWidth = Math.max(2.5, rad * 0.11);
    ctx.shadowColor = 'rgba(255,180,40,0.9)'; ctx.shadowBlur = isNext ? 26 : 12;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, rad * pulse, rad * 0.86 * pulse, 0, 0, 6.29); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,248,220,0.95)'; ctx.lineWidth = Math.max(1.2, rad * 0.035);
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, rad * 0.9, rad * 0.77, 0, 0, 6.29); ctx.stroke();
    for (var i = 0; i < 8; i++) {
      var a = i / 8 * 6.283 + game.time * 0.7;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(pt.x + Math.cos(a) * rad, pt.y + Math.sin(a) * rad * 0.86, Math.max(1.6, rad * 0.045), 0, 6.29); ctx.fill();
    }
    if (isNext && pt.dz > 240) {
      text(ctx, Math.round(pt.dz) + ' m', pt.x, pt.y - rad - 18, 19, '#ffe9a8', 'center', 800);
    }
  }

  function drawDropTarget(ctx, game, proj, d) {
    if (d.done) return;
    var pt = proj.project(d.x, BC.groundH(d.x, d.z) + 2, d.z);
    if (!pt || pt.dz > 1400) return;
    var rad = Math.max(4, 62 * pt.s);
    ctx.strokeStyle = '#ff5f6d'; ctx.lineWidth = Math.max(2, 5 * pt.s);
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, rad, rad * 0.34, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, rad * 0.58, rad * 0.2, 0, 0, 6.29); ctx.stroke();
    var top = proj.project(d.x, 95, d.z);
    if (top) {
      ctx.strokeStyle = 'rgba(255,95,109,0.55)'; ctx.setLineDash([8, 9]); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(top.x, top.y); ctx.stroke(); ctx.setLineDash([]);
    }
    if (pt.dz < 900) text(ctx, 'DROP', pt.x, pt.y - rad * 0.5 - 12, Math.max(11, 16 * pt.s), '#ffd7db', 'center', 800);
  }

  function drawRescue(ctx, game, proj) {
    var r = game.world.rescue;
    if (!r || r.done) return;
    var pt = proj.project(r.x, 0, r.z);
    if (!pt || pt.dz > 1300) return;
    var s = pt.s;
    ctx.fillStyle = '#e8b34b'; ctx.fillRect(pt.x - 30 * s, pt.y - 7 * s, 60 * s, 8 * s);
    ctx.fillStyle = '#ff5f6d';
    ctx.beginPath(); ctx.arc(pt.x, pt.y - 22 * s, Math.max(3, 10 * s), 0, 6.29); ctx.fill();
    text(ctx, 'RESCUE - LOW + SLOW', pt.x, pt.y - 52 * s, Math.max(11, 16 * s), '#ffe9a8', 'center', 800);
  }

  function drawPlane(ctx, game) {
    var p = game.plane;
    var px = W / 2 - p.bank * 58 + (p.shake ? (Math.random() - 0.5) * 9 * p.shake : 0);
    var py = 478 - p.pitchVis * 40 + Math.sin(game.time * 2.1) * 3;
    // Shadow on the water
    ctx.fillStyle = 'rgba(8,30,45,0.30)';
    ctx.beginPath(); ctx.ellipse(px + 26, py + 128 - Math.min(70, p.y * 0.35), 150, 20, 0, 0, 6.29); ctx.fill();
    if (p.splashing > 0.1) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 * p.splashing) + ')'; ctx.lineWidth = 5;
      [-120, 120].forEach(function (off) {
        ctx.beginPath(); ctx.ellipse(px + off, py + 104, 74, 15, 0, 0, 6.29); ctx.stroke();
      });
    }
    ctx.save(); ctx.translate(px, py); ctx.rotate(p.bank * 0.44);
    // Tailplane + fin
    ctx.fillStyle = '#1d5f9e';
    ctx.beginPath(); ctx.ellipse(0, 58, 118, 17, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#2b7fc4';
    ctx.beginPath(); ctx.moveTo(-13, 66); ctx.lineTo(0, -6); ctx.lineTo(15, 66); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.arc(0, 34, 11, 0, 6.29); ctx.fill();
    // Main wing (behind fuselage top)
    var wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
    wingGrad.addColorStop(0, '#185a94'); wingGrad.addColorStop(0.5, '#3d9be0'); wingGrad.addColorStop(1, '#185a94');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-262, -34); ctx.quadraticCurveTo(-120, -58, 0, -52);
    ctx.quadraticCurveTo(120, -58, 262, -34); ctx.quadraticCurveTo(268, -12, 238, -8);
    ctx.quadraticCurveTo(0, -26, -238, -8); ctx.quadraticCurveTo(-268, -12, -262, -34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath(); ctx.ellipse(-248, -26, 20, 9, -0.2, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(248, -26, 20, 9, 0.2, 0, 6.29); ctx.fill();
    // Wing struts down to the floats
    ctx.strokeStyle = '#144a7c'; ctx.lineWidth = 8;
    [[-150, -22, -112, 78], [150, -22, 112, 78], [-60, -30, -112, 78], [60, -30, 112, 78]].forEach(function (l) {
      ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); ctx.stroke();
    });
    // Chubby fuselage, seen from behind-above
    var body = ctx.createLinearGradient(-64, 0, 64, 0);
    body.addColorStop(0, '#1d6cb4'); body.addColorStop(0.42, '#57b6f2'); body.addColorStop(1, '#1a5f9e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -118);
    ctx.bezierCurveTo(52, -112, 68, -58, 62, 6);
    ctx.bezierCurveTo(57, 58, 34, 92, 0, 96);
    ctx.bezierCurveTo(-34, 92, -57, 58, -62, 6);
    ctx.bezierCurveTo(-68, -58, -52, -112, 0, -118);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc93c'; ctx.fillRect(-61, 18, 122, 13);
    // Lit cabin windows
    ctx.fillStyle = '#dff4ff';
    [-34, 34].forEach(function (off) {
      rr(ctx, off - 17, -66, 34, 30, 9); ctx.fill();
    });
    ctx.fillStyle = '#9fd8f7'; rr(ctx, -15, -88, 30, 24, 8); ctx.fill();
    // Parcel crate strapped on the back
    ctx.fillStyle = '#c98d54'; rr(ctx, -27, -18, 54, 40, 5); ctx.fill();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 4;
    ctx.strokeRect(-27, -18, 54, 40);
    ctx.beginPath(); ctx.moveTo(-27, 2); ctx.lineTo(27, 2); ctx.moveTo(0, -18); ctx.lineTo(0, 22); ctx.stroke();
    text(ctx, 'POST', 0, 3, 15, '#5d3a1a', 'center', 800);
    // Propeller blur disc at the nose
    ctx.save(); ctx.translate(0, -122);
    ctx.fillStyle = 'rgba(220,240,255,0.20)';
    ctx.beginPath(); ctx.ellipse(0, 0, 86, 30, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(240,250,255,0.55)'; ctx.lineWidth = 5;
    for (var i = 0; i < 3; i++) {
      var a = game.time * 34 + i * 2.09;
      ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(Math.cos(a)) * 84 + 6, 27, 0, a, a + 1.5); ctx.stroke();
    }
    ctx.fillStyle = '#f4f7fa'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e05252'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.29); ctx.fill();
    ctx.restore();
    // Twin floats
    [-112, 112].forEach(function (off) {
      var fg = ctx.createLinearGradient(off - 24, 0, off + 24, 0);
      fg.addColorStop(0, '#d97b2f'); fg.addColorStop(0.5, '#ffb35c'); fg.addColorStop(1, '#c96a24');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(off, 92, 25, 17, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(off - 6, 86, 12, 5, -0.3, 0, 6.29); ctx.fill();
    });
    ctx.restore();
    // Damage smoke
    if (p.smoke > 0.08) {
      for (var s2 = 0; s2 < 7; s2++) {
        var t = (game.time * 0.9 + s2 / 7) % 1;
        ctx.fillStyle = 'rgba(45,48,52,' + (0.42 * p.smoke * (1 - t)) + ')';
        ctx.beginPath(); ctx.arc(px + Math.sin(s2 * 4 + game.time) * 14, py - 40 - t * 120, 12 + t * 34, 0, 6.29); ctx.fill();
      }
    }
  }

  function gauge(ctx, x, y, r, frac, label, value, color) {
    ctx.fillStyle = '#10283c'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,233,168,0.75)'; ctx.lineWidth = 2;
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
      ctx.lineTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3)); ctx.stroke();
    }
    var na = Math.PI * 0.75 + BC.clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = color; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * (r - 12), y + Math.sin(na) * (r - 12)); ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.29); ctx.fill();
    text(ctx, value, x, y + r * 0.46, 17, '#ffffff', 'center', 800);
    text(ctx, label, x, y + r + 13, 12, '#bfe3f7', 'center', 800);
  }

  function drawHUD(ctx, game) {
    var p = game.plane;
    // Top strip: title + the three numbers criterion one asks for.
    ctx.fillStyle = '#092032'; ctx.fillRect(0, 0, W, 64);
    ctx.fillStyle = '#ffc93c'; ctx.fillRect(0, 64, W, 3);
    text(ctx, 'BARITO COURIER', 22, 24, 25, '#ffffff', 'left', 800);
    text(ctx, game.world.def.name, 22, 48, 14, '#9fd8f7', 'left', 700);
    var altFt = Math.round(p.y * 3.28), spdKt = Math.round(p.speed * 1.94);
    var hdg = Math.round(((p.heading % 360) + 360) % 360);
    [['ALT', altFt + ' ft'], ['SPD', spdKt + ' kt'], ['HDG', ('00' + hdg).slice(-3) + '°']].forEach(function (m, i) {
      var x = 470 + i * 168;
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; rr(ctx, x - 72, 8, 144, 48, 9); ctx.fill();
      text(ctx, m[0], x - 58, 32, 15, '#ffc93c', 'left', 800);
      text(ctx, m[1], x + 58, 32, 24, '#ffffff', 'right', 800);
    });
    text(ctx, 'SCORE ' + game.score, 1258, 24, 23, '#ffe9a8', 'right', 800);
    var obj = BC.objectivesDone(game.world);
    text(ctx, 'Objectives ' + obj.done + '/' + obj.total + '   Streak x' + game.streak, 1258, 48, 14, '#bfe3f7', 'right', 700);

    // Objective banner + next-target arrow
    ctx.fillStyle = 'rgba(9,32,50,0.88)'; rr(ctx, 330, 76, 620, 34, 17); ctx.fill();
    text(ctx, game.objectiveText, 640, 93, 17, '#ffffff', 'center', 700);
    var t = BC.nextTarget(p, game.world);
    var dx = BC.clamp((t.x - p.x) / 260, -1, 1);
    ctx.save(); ctx.translate(640 + dx * 150, 132); ctx.rotate(dx * 0.9);
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(11, 10); ctx.lineTo(-11, 10); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Fuel / hull / wind, right side
    function bar(y, label, frac, color) {
      text(ctx, label, 1052, y, 13, '#ffffff', 'right', 800);
      ctx.fillStyle = 'rgba(9,32,50,0.72)'; rr(ctx, 1062, y - 9, 196, 18, 9); ctx.fill();
      ctx.fillStyle = frac < 0.22 ? '#ff5f6d' : color;
      if (frac > 0.01) { rr(ctx, 1064, y - 7, 192 * BC.clamp(frac, 0, 1), 14, 7); ctx.fill(); }
    }
    bar(140, 'FUEL', p.fuel / p.fuelMax, '#57c785');
    bar(168, 'HULL', p.hull / p.hullMax, '#57b6f2');
    var gust = Math.sin(p.time * 0.9 + p.z * 0.0016);
    text(ctx, 'WIND ' + (gust > 0.25 ? '>>>' : gust < -0.25 ? '<<<' : '---'), 1258, 196, 14, '#ffe9a8', 'right', 800);
    text(ctx, BC.DIFFICULTY[game.diffKey].label + '  -  P pause  M ' + (BC.audio.isMuted() ? 'unmute' : 'mute') + '  H help', 1258, 692, 13, 'rgba(255,255,255,0.75)', 'right', 600);

    // Lit instrument cluster, bottom centre
    ctx.fillStyle = 'rgba(9,32,50,0.86)'; rr(ctx, 392, 578, 496, 132, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,60,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    gauge(ctx, 478, 634, 44, p.speed / 80, 'SPEED kt', String(spdKt), '#ff7847');
    gauge(ctx, 640, 634, 44, p.y / 300, 'ALT ft', String(altFt), '#57c785');
    gauge(ctx, 802, 634, 44, (((p.heading % 360) + 360) % 360) / 360, 'HEADING', ('00' + hdg).slice(-3), '#57b6f2');
    // Throttle lever
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, 416, 592, 18, 96, 8); ctx.fill();
    ctx.fillStyle = '#ffc93c';
    var th = 92 * p.throttle;
    rr(ctx, 418, 686 - th, 14, Math.max(6, th), 6); ctx.fill();
    text(ctx, 'THR', 425, 700, 11, '#bfe3f7', 'center', 800);

    if (p.stalling && Math.floor(game.time * 5) % 2 === 0) {
      ctx.fillStyle = 'rgba(190,30,40,0.92)'; rr(ctx, 520, 196, 240, 44, 10); ctx.fill();
      text(ctx, 'STALL - NOSE DOWN', 640, 218, 21, '#ffffff', 'center', 800);
    } else if (p.fuel < p.fuelMax * 0.18 && Math.floor(game.time * 3) % 2 === 0) {
      ctx.fillStyle = 'rgba(190,110,20,0.92)'; rr(ctx, 540, 196, 200, 40, 10); ctx.fill();
      text(ctx, 'LOW FUEL', 640, 216, 20, '#ffffff', 'center', 800);
    }
    // Floating score text + particles
    game.floaters.forEach(function (f) {
      ctx.globalAlpha = BC.clamp(f.life, 0, 1);
      text(ctx, f.text, f.x, f.y, f.size || 26, f.color || '#ffe9a8', 'center', 800);
      ctx.globalAlpha = 1;
    });
    game.particles.forEach(function (pt) {
      ctx.globalAlpha = BC.clamp(pt.life, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(8,30,48,0.90)'; rr(ctx, x, y, w, h, 20); ctx.fill();
    ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 3; ctx.stroke();
  }
  function button(ctx, x, y, w, h, label, hot) {
    ctx.fillStyle = hot ? '#ffc93c' : 'rgba(255,255,255,0.13)';
    rr(ctx, x, y, w, h, 12); ctx.fill();
    text(ctx, label, x + w / 2, y + h / 2, 19, hot ? '#17324a' : '#ffffff', 'center', 800);
  }
  BC.uiButton = button;
  BC.uiPanel = panel;
  BC.uiText = text;
  BC.uiRoundRect = rr;

  function drawStars(ctx, cx, cy, count, size) {
    for (var i = 0; i < 3; i++) {
      var x = cx + (i - 1) * size * 2.5;
      ctx.beginPath();
      for (var k = 0; k < 10; k++) {
        var a = -Math.PI / 2 + k * Math.PI / 5;
        var rad = k % 2 === 0 ? size : size * 0.45;
        var px = x + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (i < count) { ctx.fillStyle = '#ffc93c'; ctx.fill(); }
      ctx.strokeStyle = '#c98d2f'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  function drawMenu(ctx, game) {
    panel(ctx, 290, 104, 700, 512);
    text(ctx, 'BARITO COURIER', 640, 158, 52, '#ffffff', 'center', 800);
    text(ctx, 'River seaplane sorties - rings, parcels, rescues, one storm gate', 640, 196, 17, '#9fd8f7', 'center', 600);
    BC.SORTIES.forEach(function (s, i) {
      var y = 232 + i * 44;
      var unlocked = i <= game.unlocked;
      var stars = game.stars[i] || 0;
      ctx.fillStyle = i === game.sortieIndex ? 'rgba(255,201,60,0.22)' : 'rgba(255,255,255,0.06)';
      rr(ctx, 360, y - 18, 560, 38, 10); ctx.fill();
      text(ctx, (unlocked ? '' : 'LOCKED  ') + s.name, 382, y, 18, unlocked ? '#ffffff' : '#7d97a8', 'left', 700);
      if (stars) drawStars(ctx, 852, y, stars, 11);
      else text(ctx, unlocked ? 'not flown' : '', 898, y, 15, '#9fd8f7', 'right', 700);
    });
    var diffs = ['cozy', 'steady', 'stormy'];
    diffs.forEach(function (k, i) {
      button(ctx, 400 + i * 168, 512, 150, 42, BC.DIFFICULTY[k].label, game.diffKey === k);
    });
    button(ctx, 520, 564, 240, 46, 'TAKE OFF  (Enter)', true);
    text(ctx, 'Arrows pitch + bank - W/S throttle - SPACE drop parcel - hold mouse to steer', 640, 640, 15, '#bfe3f7', 'center', 600);
  }

  function drawComplete(ctx, game) {
    panel(ctx, 330, 120, 620, 470);
    text(ctx, 'SORTIE COMPLETE', 640, 172, 40, '#ffffff', 'center', 800);
    drawStars(ctx, 640, 218, game.result.stars, 24);
    var lines = [
      'Score            ' + game.score,
      'Objectives       ' + game.result.objectives,
      'Landing grade    ' + game.result.grade,
      'Fuel left        ' + game.result.fuel + '%',
      'Hull             ' + game.result.hull + '%',
      'Best streak      x' + game.bestStreak
    ];
    lines.forEach(function (l, i) { text(ctx, l, 640, 262 + i * 30, 19, '#dff2ff', 'center', 700); });
    if (game.upgradeChoices) {
      text(ctx, 'Choose one upgrade for the next sortie (1 / 2 / 3 or click)', 640, 458, 16, '#9fd8f7', 'center', 700);
      game.upgradeChoices.forEach(function (u, i) {
        var x = 372 + i * 196;
        ctx.fillStyle = 'rgba(255,201,60,0.16)'; rr(ctx, x, 478, 182, 86, 12); ctx.fill();
        ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 2; ctx.stroke();
        text(ctx, (i + 1) + '. ' + u.title, x + 91, 502, 16, '#ffe9a8', 'center', 800);
        // crude two-line wrap
        var words = u.text.split(' '), line1 = '', line2 = '';
        words.forEach(function (wd) { if ((line1 + ' ' + wd).length < 24) line1 += ' ' + wd; else line2 += ' ' + wd; });
        text(ctx, line1.trim(), x + 91, 526, 13, '#ffffff', 'center', 600);
        text(ctx, line2.trim(), x + 91, 544, 13, '#ffffff', 'center', 600);
      });
    } else {
      button(ctx, 470, 500, 340, 48, game.sortieIndex >= 5 ? 'BACK TO BASE  (Enter)' : 'NEXT SORTIE  (Enter)', true);
    }
  }

  function drawCrash(ctx, game) {
    panel(ctx, 350, 180, 580, 340);
    text(ctx, 'DOWN IN THE RIVER', 640, 238, 38, '#ff9da6', 'center', 800);
    text(ctx, game.crashReason, 640, 284, 18, '#ffffff', 'center', 600);
    var obj = BC.objectivesDone(game.world);
    text(ctx, 'Objectives ' + obj.done + '/' + obj.total + '    Score ' + game.score, 640, 326, 18, '#bfe3f7', 'center', 700);
    text(ctx, 'Progress and upgrades are kept. The post waits for no one.', 640, 360, 15, '#9fd8f7', 'center', 600);
    button(ctx, 470, 398, 340, 48, 'FLY IT AGAIN  (Enter)', true);
    button(ctx, 520, 458, 240, 40, 'Base menu  (Esc)', false);
  }

  function drawHelp(ctx, game) {
    panel(ctx, 340, 130, 600, 440);
    text(ctx, 'HOW TO FLY', 640, 182, 34, '#ffffff', 'center', 800);
    var lines = [
      'Arrow Up / Down     climb and descend',
      'Arrow Left / Right  bank and turn (or A / D)',
      'W / S               throttle up and down',
      'SPACE               drop a parcel on the red target',
      'Hold mouse          steer toward the pointer',
      'P pause    M mute    H help    Esc base menu',
      '',
      'Slow + nose-up = stall. Dive to get speed back.',
      'Land gentle on the buoy runway: slow, level, centred.',
      'Gold rings build a streak. Wind pushes you sideways.'
    ];
    lines.forEach(function (l, i) { text(ctx, l, 640, 228 + i * 32, 17, '#dff2ff', 'center', 600); });
    button(ctx, 540, 512, 200, 42, 'CLOSE  (H)', true);
  }

  BC.render = function (ctx, game) {
    var proj = projector(game);
    drawSky(ctx, game, proj.horizon);
    drawTerrain(ctx, game, proj);
    drawRunway(ctx, game, proj);
    var p = game.plane;
    // Far-to-near props
    var props = [];
    game.world.villages.forEach(function (v) { if (v.z > p.z - 80 && v.z < p.z + 1500) props.push({ z: v.z, fn: function () { drawVillage(ctx, game, proj, v); } }); });
    game.world.trees.forEach(function (t) { if (t.z > p.z - 60 && t.z < p.z + 1300) props.push({ z: t.z, fn: function () { drawTree(ctx, game, proj, t); } }); });
    game.world.boats.forEach(function (b) { if (b.z > p.z - 60 && b.z < p.z + 1100) props.push({ z: b.z, fn: function () { drawBoat(ctx, game, proj, b); } }); });
    props.sort(function (a, b) { return b.z - a.z; });
    props.forEach(function (pr) { pr.fn(); });
    game.world.drops.forEach(function (d) { drawDropTarget(ctx, game, proj, d); });
    drawRescue(ctx, game, proj);
    var next = BC.nextTarget(p, game.world);
    game.world.rings.slice().sort(function (a, b) { return b.z - a.z; }).forEach(function (r) {
      drawRing(ctx, game, proj, r, Math.abs(r.z - next.z) < 1 && next.kind === 'ring');
    });
    // Parcels in flight
    p.parcels.forEach(function (q) {
      var pt = proj.project(q.x, q.y, q.z);
      if (!pt) return;
      var s = Math.max(3, 9 * pt.s);
      ctx.fillStyle = '#c98d54'; ctx.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pt.x, pt.y - s * 0.9, s * 0.85, Math.PI, 0); ctx.stroke();
    });
    drawPlane(ctx, game);
    // Rain + lightning for squall/storm
    var sky = game.world.def.sky;
    if (sky === 'storm' || sky === 'squall') {
      ctx.strokeStyle = 'rgba(210,230,245,0.5)'; ctx.lineWidth = 2;
      for (var i = 0; i < 90; i++) {
        var rx = (i * 173 + game.time * 620) % W, ry = (i * 291 + game.time * 980) % H;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 9, ry + 26); ctx.stroke();
      }
      if (game.lightning > 0) { ctx.fillStyle = 'rgba(240,248,255,' + game.lightning * 0.55 + ')'; ctx.fillRect(0, 0, W, H); }
    }
    if (BC.SKIES[sky].dark > 0) { ctx.fillStyle = 'rgba(6,16,34,' + BC.SKIES[sky].dark * 0.22 + ')'; ctx.fillRect(0, 0, W, H); }
    drawHUD(ctx, game);
    if (game.state === 'menu') drawMenu(ctx, game);
    else if (game.state === 'complete') drawComplete(ctx, game);
    else if (game.state === 'crashed') drawCrash(ctx, game);
    else if (game.state === 'help') drawHelp(ctx, game);
    else if (game.state === 'paused') {
      panel(ctx, 470, 270, 340, 170);
      text(ctx, 'PAUSED', 640, 330, 36, '#ffffff', 'center', 800);
      button(ctx, 540, 368, 200, 44, 'RESUME  (P)', true);
    }
  };
})();
