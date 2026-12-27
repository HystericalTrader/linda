/* The glass heart, drawn directly with WebGL. */
const COLOURS = {
  rust: ['#5e1a08', '#c8431a', '#f0c874', '#fffaf0', '#fbe0b0', '#e8602f', '#b8350f', '#ffffff'],
  teal: ['#083a3d', '#0e7272', '#f0c874', '#fffaf0', '#bfe0d4', '#e8893a', '#0e5a5c', '#ffffff'],
  plum: ['#3d0f26', '#8f2f5c', '#f0c874', '#fffaf0', '#f6d3c2', '#e2683f', '#6d1f45', '#ffffff'],
  ochre: ['#43200a', '#a85a1a', '#f0c874', '#fffaf0', '#fbe6b0', '#d9552b', '#7c3a10', '#ffffff'],
  clay: ['#4a1a0d', '#a63f1f', '#eab491', '#fff6ec', '#f3d9b8', '#e06a3d', '#7b3520', '#ffffff'],
  moss: ['#1f2b10', '#5f7a30', '#c5d197', '#fdfdf0', '#e9e0b4', '#c98a4a', '#42581f', '#ffffff'],
  dusk: ['#123049', '#3f739b', '#b5d0e4', '#ffffff', '#dbe9f2', '#e8715a', '#24496a', '#ffffff'],
  lipstick: ['#5a0f0c', '#c92a18', '#f7b8ac', '#fffafa', '#ffdcd2', '#f0563f', '#8a1a12', '#ffffff'],
  violet: ['#342496', '#7a60eb', '#d6beff', '#fafaff', '#bed7ff', '#ff96aa', '#966ef5', '#ffffff']
};
const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const palette = theme => new Float32Array((COLOURS[theme] ?? COLOURS.rust).flatMap(toRgb));

const VERTEX = `attribute vec3 a, b; uniform mat3 m; varying vec3 n, p;
void main() { p = a; n = m * b; vec3 v = m * a; gl_Position = vec4(v.xy / 1.42, -v.z / 3., 1.); }`;

const FRAGMENT = `precision highp float; varying vec3 n, p; uniform float t; uniform vec3 k[8];
vec3 ramp(float v) {
  vec3 c = mix(k[0], k[1], smoothstep(-1.6, -1., v)); c = mix(c, k[2], smoothstep(-1., -.55, v));
  c = mix(c, k[3], smoothstep(-.55, -.15, v)); c = mix(c, k[4], smoothstep(-.15, .2, v)); c = mix(c, k[5], smoothstep(.2, .5, v));
  c = mix(c, k[6], smoothstep(.5, .85, v)); return mix(c, k[7], smoothstep(.85, 1.5, v));
}
void main() {
  vec3 m = normalize(normalize(n) + .11 * vec3(sin(5. * p.x + 4. * p.y + 2. + t * .4), sin(6. * p.y - 3. * p.x + t * .3), 0.));
  vec3 r = 2. * m.z * m - vec3(0., 0., 1.);
  vec3 c = ramp(r.x * .55 + r.y * .8 + .75 * sin(5. * r.x + 2. * r.y + t * .2));
  c += pow(max(dot(r, normalize(vec3(-.45, .65, .62))), 0.), 40.) * 1.1;
  gl_FragColor = vec4(min(mix(c, k[2], .5 * pow(1. - clamp(m.z, 0., 1.), 3.)), 1.), 1.);
}`;

// Points on the heart: from the middle, walk outwards in every direction until the surface
const surface = (x, y, z) => x * x + 2.25 * z * z + y * y - 1 - y * Math.cbrt(x * x + .1125 * z * z);
function build(across = 72, down = 48) {
  const points = [], faces = [], e = 1e-3;
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) {
    const u = i / across * 2 * Math.PI, w = j / down * Math.PI;
    const x = Math.sin(w) * Math.cos(u), y = Math.cos(w), z = Math.sin(w) * Math.sin(u);
    let a = .3, b = 1.6;
    for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (surface(x * m, y * m, z * m) < 0) a = m; else b = m; }
    const X = x * a, Y = y * a, Z = z * a;
    const n = [surface(X + e, Y, Z) - surface(X - e, Y, Z), surface(X, Y + e, Z) - surface(X, Y - e, Z), surface(X, Y, Z + e) - surface(X, Y, Z - e)];
    const l = Math.hypot(...n) || 1;
    points.push(X, Y - .12, Z, n[0] / l, n[1] / l, n[2] / l);
    if (i < across && j < down) { const q = j * (across + 1) + i; faces.push(q, q + 1, q + across + 1, q + 1, q + across + 2, q + across + 1); }
  }
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}

export function mount(box, theme) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const { points, faces } = build();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  ['a', 'b'].forEach((name, i) => {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 24, i * 12);
  });
  gl.enable(gl.DEPTH_TEST);
  const uniform = name => gl.getUniformLocation(program, name);
  const uTurn = uniform('m'), uTime = uniform('t'), uColours = uniform('k'), cz = Math.cos(.28), sz = Math.sin(.28);

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const page = document.documentElement;
  let time = 0, turn = 0, speed = 0, held = false, x = 0, frame = 0, before = 0, visible = false, alive = true;

  const draw = () => {
    const a = turn + Math.sin(time * .7) * .5, c = Math.cos(a), s = Math.sin(a);
    gl.uniformMatrix3fv(uTurn, false, [cz * c, sz * c, -s, -sz, cz, 0, cz * s, sz * s, c]);
    gl.uniform1f(uTime, time);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
  };
  const resize = () => {
    const size = Math.max(1, Math.round(box.clientWidth * Math.min(devicePixelRatio, 2)));
    if (canvas.width !== size) { canvas.width = canvas.height = size; gl.viewport(0, 0, size, size); }
    draw();
  };
  const tick = now => {
    const d = Math.min((now - before) / 1000, .034), full = 2 * Math.PI;
    before = now;
    if (!page.classList.contains('menu-on')) {
      time += d;
      if (!held) {
        turn += speed * d;
        speed *= Math.exp(-1.5 * d);
        turn += (Math.round(turn / full) * full - turn) * Math.min(1, d * 2) * Math.max(0, 1 - Math.abs(speed) / 2);
      }
      draw();
    }
    frame = requestAnimationFrame(tick);
  };
  // Only runs while it can be seen
  const run = () => {
    cancelAnimationFrame(frame);
    if (!alive || !visible || document.hidden) return;
    if (calm.matches) return draw();
    before = performance.now();
    frame = requestAnimationFrame(tick);
  };

  box.addEventListener('pointerdown', e => { held = true; x = e.clientX; speed = 0; box.setPointerCapture(e.pointerId); });
  box.addEventListener('pointermove', e => {
    if (!held) return;
    const by = (e.clientX - x) * .016;
    x = e.clientX;
    turn += by;
    speed = Math.max(-14, Math.min(14, speed * .6 + by * 24));
    if (calm.matches && alive) draw();
  });
  box.addEventListener('pointerup', () => { if (held && !calm.matches && Math.abs(speed) < .5) speed = 8; held = false; });
  box.addEventListener('pointercancel', () => { held = false; });

  // If the graphics chip drops it, the still picture comes back
  canvas.addEventListener('webglcontextlost', () => { alive = false; cancelAnimationFrame(frame); box.classList.remove('is-live'); canvas.remove(); });
  document.addEventListener('themechange', e => { if (alive) { gl.uniform3fv(uColours, palette(e.detail)); draw(); } });
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', run);

  gl.uniform3fv(uColours, palette(theme));
  resize();
  if (gl.getError() !== gl.NO_ERROR) return;
  box.append(canvas);
  box.classList.add('is-live');
  new ResizeObserver(() => { if (alive) resize(); }).observe(box);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe(box);
}
