import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Texture, Vector4 } from 'three';
import { useGame } from '../../store/gameStore';
import { air, at, DECODE, M, mixed } from './air';
import { picture } from './load';
import cityUrl from '../../assets/bar/city.webp?url';
import roadsUrl from '../../assets/bar/roads.png?url';
import roomUrl from '../../assets/bar/env.webp?url';

// The far wall of the casino is glass, and behind it, a long way down, is the strip. The picture hangs at infinity, so
// it slides past the window's bars as you lean; on top of it cars run along the avenues, the big wheels play with
// their lights, beacons blink, beams sweep the clouds, and when somebody wins there are fireworks.

/** The window (metres): half its width, how deep in the hall, its foot and its head (tools/bar/scene.py). */
const WINDOW = { half: 11.5, y: 12.5, z0: -1.6, z1: 4.4 };
/** What the picture shows: half its width (radians) and the slopes of its lower and upper edge (scene.py has the same). */
const VIEW = { half: 0.66323, lo: -0.3705, hi: 0.1822 };
/** Fireworks in the air at once. */
const SHELLS = 4;

const FRAG = /* glsl */ `
uniform sampler2D uCity, uRoads, uRoom;
uniform float uTime, uRain, uFlash, uCalm;
uniform vec3 uLamps, uStreet;
uniform vec4 uShell[${SHELLS}];     // where it burst (azimuth, slope), how long ago, a number of its own
uniform vec3 uHue[${SHELLS}];
varying vec3 vP;
${DECODE}
float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }

// The lights of a big wheel: waves run round the rim and out along the spokes, and the colour turns with the minutes.
vec3 wheel(vec3 c, vec2 uv, vec4 w, float t, float speed) {
  vec2 q = (uv - w.xy) / w.zw;
  float r = length(q);
  if (r > 1.08) return c;
  float tube = smoothstep(0.02, 0.16, max(c.r, c.b) - c.g) * smoothstep(1.08, 1.0, r);
  float a = atan(q.y, q.x), wave = 0.5 + 0.5 * sin(a * 5.0 - t * speed + r * 5.0);
  float spark = step(0.93, fract(a * 6.3662 + floor(r * 9.0) * 0.37 - t * speed * 0.16));
  vec3 lit = c * (0.55 + 1.5 * wave + spark * 1.6);
  float turn = 0.5 + 0.5 * sin(t * 0.21 + w.x * 20.0);
  return mix(c, mix(lit, lit.bgr * vec3(0.9, 1.15, 1.25), turn * 0.75), tube);
}

// A shell: bright heads on fading trails that slow down, droop and go out.
vec3 shell(vec2 p, vec4 s, vec3 hue) {
  if (s.z <= 0.0 || s.z > 3.4) return vec3(0.0);
  float age = s.z, size = 0.07 + 0.045 * h1(s.w);
  vec2 q = p - s.xy;
  float glow = exp(-dot(q, q) / 0.007);
  q.y += 0.011 * age * age;
  float r = length(q), n = 22.0 + floor(h1(s.w + 2.0) * 12.0), a = (atan(q.y, q.x) / 6.2831853 + 0.5) * n + h1(s.w + 5.0);
  float id = floor(a), f = fract(a) - 0.5;
  float len = size * (1.0 - exp(-2.7 * age)) * (0.74 + 0.26 * h1(id + s.w * 13.0));
  float ray = exp(-pow(f * r * 6.2831853 / n / 0.0014, 2.0));
  float head = exp(-pow((r - len) / 0.0042, 2.0)), tail = smoothstep(len * 0.25, len, r) * step(r, len);
  float fade = exp(-1.25 * age) * smoothstep(3.4, 2.4, age) * (0.75 + 0.25 * sin(uTime * 40.0 + id * 9.0));
  return (hue * ray * (head * 9.0 + tail * 2.0) + mix(hue, vec3(1.0), 0.5) * ray * head * 4.0) * fade + hue * glow * (0.08 * fade + 0.45 * exp(-9.0 * age));
}

void main() {
  vec3 d = normalize(vP - cameraPosition);
  vec2 p = vec2(atan(d.x, -d.z), d.y / length(d.xz));
  float t = uTime * (1.0 - uCalm);
  vec2 uv = vec2(0.5 + p.x / ${(2 * VIEW.half).toFixed(5)}, (p.y - (${VIEW.lo})) / ${(VIEW.hi - VIEW.lo).toFixed(5)});
  uv.x = 1.0 - abs(1.0 - mod(uv.x + 2.0, 2.0)); // past its ends the picture is folded back
  float up = smoothstep(${(0.075).toFixed(3)}, 0.16, p.y);
  vec3 c = texture2D(uCity, vec2(uv.x, min(uv.y, 0.994))).rgb;
  float l = dot(c, vec3(0.3, 0.5, 0.2));
#ifdef FINE
  // Windows go on and off, signs stutter.
  vec2 cell = floor(uv * vec2(420.0, 175.0));
  float s = h2(cell);
  c *= 1.0 + smoothstep(0.10, 0.4, l) * (0.35 * sin(t * (0.5 + s * 2.6) + s * 40.0) - step(0.985, s) * step(0.8, vn(vec2(t * 8.0, s * 99.0))) * 0.8) * (1.0 - uCalm);
#endif
  c = wheel(c, uv, vec4(0.4033, 0.3625, 0.0957, 0.2617), t, 2.6);
  c = wheel(c, uv, vec4(0.5996, 0.7000, 0.0277, 0.1016), t + 40.0, 2.0);
  // Cars: tail lights drawing away, headlights coming on.
  vec3 road = texture2D(uRoads, uv).rgb;
  float along = road.g * 22.0, to = road.b > 0.5 ? 1.0 : -1.0;
  float car = smoothstep(0.62, 0.95, vn(vec2(along + to * t * 0.9, road.b * 7.0))) + 0.6 * smoothstep(0.7, 0.95, vn(vec2(along * 2.3 + to * t * 1.5, 3.0 + road.b * 7.0)));
  c += road.r * car * mix(vec3(0.85, 0.06, 0.02), vec3(0.9, 0.66, 0.36), step(0.5, road.b));
  // The picture is a photograph's: give its lights back their strength.
  c = c * (1.05 + 1.9 * smoothstep(0.22, 0.95, l)) * uStreet;
#ifdef FINE
  // Red beacons on the roofs, a beam or two over the casinos, a plane on its way in.
  for (int k = 0; k < 5; k++) {
    vec2 b = k == 0 ? vec2(0.4260, 0.8240) : k == 1 ? vec2(0.6045, 0.8250) : k == 2 ? vec2(0.7210, 0.8275) : k == 3 ? vec2(0.6533, 0.8440) : vec2(0.7910, 0.7180);
    vec2 q = (uv - b) * vec2(2.4, 1.0);
    c += vec3(1.6, 0.10, 0.05) * exp(-dot(q, q) * 90000.0) * pow(0.5 + 0.5 * sin(t * 2.1 + float(k) * 1.9), 6.0);
  }
  for (int k = 0; k < 3; k++) {
    float fk = float(k), lean = 0.5 * sin(t * (0.11 + 0.035 * fk) + fk * 2.1);
    vec2 q = p - vec2(-0.30 + fk * 0.27, 0.045);
    float w = 0.0035 + q.y * 0.035;
    c += vec3(0.20, 0.17, 0.30) * exp(-pow((q.x - lean * q.y) / w, 2.0)) * smoothstep(0.0, 0.02, q.y) * exp(-q.y * 6.0) * 0.55;
  }
  float fly = mod(t * 0.011, 1.6) - 0.8;
  vec2 q = p - vec2(fly, 0.135 - fly * 0.02);
  c += vec3(1.0, 0.95, 0.85) * exp(-dot(q, q) * 1.1e6) * 1.4 + vec3(1.0, 0.06, 0.04) * exp(-dot(q - vec2(0.0022, 0.0), q - vec2(0.0022, 0.0)) * 1.4e6) * step(0.72, fract(t * 0.9)) * 3.0;
#endif
  // Thunder over the hills, the city sunk in rain.
  float cloud = vn(p * vec2(6.0, 14.0) + vec2(t * 0.01, 0.0)) * 0.7 + vn(p * vec2(15.0, 30.0) - vec2(t * 0.02, 0.0)) * 0.3;
  vec3 murk = vec3(0.050, 0.042, 0.066) * (0.6 + 0.8 * cloud) * uStreet;
  c = mix(c, murk, uRain * (0.30 + 0.45 * smoothstep(-0.12, 0.09, p.y)));
  c += vec3(0.42, 0.48, 0.78) * uFlash * (0.10 + 0.9 * smoothstep(0.03, 0.16, p.y) * cloud);
  float fall = smoothstep(0.90, 1.0, vn(vec2(p.x * 420.0 + p.y * 34.0, p.y * 9.0 + uTime * 11.0))) + 0.6 * smoothstep(0.92, 1.0, vn(vec2(p.x * 800.0 + p.y * 60.0, p.y * 14.0 + uTime * 15.0)));
  c += vec3(0.070, 0.074, 0.095) * fall * uRain * uRain * (1.0 - uCalm * 0.7);
  for (int k = 0; k < ${SHELLS}; k++) c += shell(p, uShell[k], uHue[k]) * smoothstep(-0.11, 0.01, p.y);
  // The hall, faintly, in the glass.
  vec3 room = traced(texture2D(uRoom, vec2(0.5 + atan(d.x, d.z) / 6.2831853, 0.5 + asin(d.y) / 3.1415927)).rgb);
  c += min(room, vec3(3.0)) * uLamps * (0.018 + 0.10 * pow(1.0 - abs(d.z), 3.0));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Something to celebrate: a shell goes up over the strip. */
export const fireworks: { hue: string; at?: number }[] = [];

export function Street() {
  const fine = useGame((s) => s.settings.quality !== 'low');
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        defines: fine ? { FINE: 1 } : {},
        uniforms: {
          uCity: { value: null as Texture | null },
          uRoads: { value: null as Texture | null },
          uRoom: { value: null as Texture | null },
          uRain: { value: 0 },
          uFlash: { value: 0 },
          uCalm: { value: 0 },
          uShell: { value: Array.from({ length: SHELLS }, () => new Vector4(0, 0, 0, 0)) },
          uHue: { value: Array.from({ length: SHELLS }, () => new Color('#ffffff')) },
          ...mixed,
        },
        vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
        fragmentShader: FRAG,
      }),
    [fine],
  );
  const pane = useMemo(() => {
    const m = new Mesh(new PlaneGeometry(2 * WINDOW.half * M, (WINDOW.z1 - WINDOW.z0) * M), mat);
    m.position.copy(at(0, WINDOW.y + 0.06, (WINDOW.z0 + WINDOW.z1) / 2));
    // After everything that may stand in front of it: what is hidden is never drawn.
    m.renderOrder = 6;
    m.visible = false;
    return m;
  }, [mat]);
  useEffect(() => {
    let live = true;
    Promise.all([picture(cityUrl, { aniso: 4 }), picture(roadsUrl, { data: true }), picture(roomUrl, { data: true, mips: false })]).then(([city, roads, room]) => {
      if (!live) return;
      mat.uniforms.uCity.value = city;
      mat.uniforms.uRoads.value = roads;
      mat.uniforms.uRoom.value = room;
      pane.visible = true;
    });
    return () => {
      live = false;
      pane.geometry.dispose();
      mat.dispose();
    };
  }, [mat, pane]);
  const next = useRef(0);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    const u = mat.uniforms;
    const wet = Math.max(0, air.storm - 0.15) / 0.85;
    u.uRain.value += (wet - u.uRain.value) * Math.min(1, dt * 0.8);
    u.uFlash.value = air.flash;
    u.uCalm.value = useGame.getState().settings.reduceMotion ? 1 : 0;
    const shells = u.uShell.value as Vector4[];
    for (const s of shells) if (s.z > 0) s.z += dt;
    while (fireworks.length) {
      const f = fireworks.shift()!;
      const k = next.current++ % SHELLS;
      // To either side of whoever sits opposite.
      const side = Math.random() < 0.5 ? -1 : 1;
      shells[k].set(f.at ?? side * (0.14 + Math.random() * 0.34), 0.055 + Math.random() * 0.07, 0.001, Math.random() * 50);
      (u.uHue.value as Color[])[k].set(f.hue);
    }
  });
  return <primitive object={pane} />;
}
