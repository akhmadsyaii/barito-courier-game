// Keyboard + mouse steering. Arrows pitch and bank, W/S throttle,
// SPACE drops a parcel, P pause, M mute, H help, ENTER confirms.
(function () {
  'use strict';
  var BC = window.BC;
  var keys = {};
  var mouse = { x: 640, y: 360, down: false, active: false, clicked: false };
  var pressed = {};

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    if (!keys[k]) pressed[k] = true;
    keys[k] = true;
    BC.audio.unlock();
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  function bindCanvas(canvas) {
    canvas.addEventListener('mousemove', function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) / r.width * 1280;
      mouse.y = (e.clientY - r.top) / r.height * 720;
      mouse.active = true;
    });
    canvas.addEventListener('mousedown', function () { mouse.down = true; mouse.clicked = true; BC.audio.unlock(); });
    window.addEventListener('mouseup', function () { mouse.down = false; });
  }

  function read() {
    var pitch = 0, roll = 0, throttleDelta = 0;
    if (keys['arrowup']) pitch += 1;
    if (keys['arrowdown']) pitch -= 1;
    if (keys['arrowleft'] || keys['a']) roll -= 1;
    if (keys['arrowright'] || keys['d']) roll += 1;
    if (keys['w'] || keys['shift']) throttleDelta += 0.85;
    if (keys['s'] || keys['control']) throttleDelta -= 0.85;
    // Holding the mouse button steers toward the pointer instead.
    if (mouse.down && mouse.active) {
      roll = BC.clamp((mouse.x - 640) / 330, -1, 1);
      pitch = BC.clamp((360 - mouse.y) / 260, -1, 1);
    }
    return {
      pitch: pitch, roll: roll, throttleDelta: throttleDelta,
      drop: !!pressed[' ']
    };
  }

  function wasPressed(k) { return !!pressed[k]; }
  function endFrame() { pressed = {}; mouse.clicked = false; }

  BC.input = { bindCanvas: bindCanvas, read: read, wasPressed: wasPressed, endFrame: endFrame, mouse: mouse, keys: keys };
})();
