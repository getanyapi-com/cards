import * as THREE from 'three';

// One shader for every printed surface: card fronts, card backs, the pack.
// `finish` selects the treatment (0 matte, 1 foil, 2 holo, 3 prism) and `tilt`
// is where the viewer is holding the card, from the pointer or the gyroscope.
// The foil mask (white where the print is metallic) lets text and frame flash
// while the ground stays ink. `puff` inflates the pack pouch in the vertex stage.

const vertex = /* glsl */ `
  uniform float puff;
  float pouch(vec2 uv) {
    float sx = sin(uv.x * 3.14159);
    float sy = sin(uv.y * 3.14159);
    float crimp = smoothstep(0.0, 0.07, uv.y) * smoothstep(1.0, 0.93, uv.y);
    // Two incommensurate ripples read as creased foil, not corduroy.
    float wave = (0.009 * sin(uv.x * 31.0 + uv.y * 7.0) + 0.006 * sin(uv.x * 53.0 - uv.y * 19.0 + 1.7)) * (1.0 - crimp * 0.6);
    return puff * pow(sx, 0.5) * pow(sy, 0.42) * crimp + wave * puff * 6.0;
  }
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec3 p = position;
    vec3 n = normal;
    if (puff != 0.0) {
      float h = pouch(uv);
      p.z += h;
      // Finite differences give the inflated surface a true normal, which is
      // what makes the pouch read as fat foil instead of a flat print.
      float e = 0.01;
      float hx = pouch(uv + vec2(e, 0.0)) - pouch(uv - vec2(e, 0.0));
      float hy = pouch(uv + vec2(0.0, e)) - pouch(uv - vec2(0.0, e));
      n = normalize(vec3(-hx / (2.0 * e) * 0.38, -hy / (2.0 * e) * 0.27, 1.0));
    }
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vNormal = normalize(normalMatrix * n);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  uniform sampler2D map;
  uniform sampler2D maskMap;
  uniform float hasMask;
  uniform float finish;
  uniform float time;
  uniform vec2 tilt;
  uniform float flash;
  uniform float opacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  vec3 hsv2rgb(vec3 c) {
    vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
    return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
  }
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec4 base = texture2D(map, vUv);
    float mask = hasMask > 0.5 ? texture2D(maskMap, vUv).r : 0.0;
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewDir);
    vec3 l = normalize(vec3(tilt.x * 1.6, 0.5 + tilt.y * 1.6, 1.0));
    vec3 h = normalize(l + v);
    float spec = pow(max(dot(n, h), 0.0), 70.0);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 col = base.rgb;

    // Matte: a soft key light and a whisper of edge light so even a common
    // card has a surface.
    col += spec * 0.14 + fres * 0.06;

    // Foil: a metallic band sweeps across the mask as the card tilts.
    float foilAmt = clamp(finish, 0.0, 1.0);
    float band = vUv.x * 0.8 + vUv.y * 0.6 + tilt.x * 1.1 - tilt.y * 0.7 + flash * 1.5;
    float fb = fract(band);
    float sheen = smoothstep(0.30, 0.50, fb) * (1.0 - smoothstep(0.50, 0.70, fb));
    col += (sheen * 1.1 + spec * 0.8) * mask * foilAmt * vec3(1.0, 0.97, 0.88);
    col += spec * 0.25 * foilAmt;

    // Holo: rainbow diffraction over the whole face, full strength on the foil.
    float holoAmt = clamp(finish - 1.0, 0.0, 1.0);
    float hue = fract(vUv.x * 1.4 - vUv.y * 1.1 + tilt.x * 1.3 + tilt.y * 0.9 + time * 0.03 + flash);
    float stripes = 0.55 + 0.45 * sin((vUv.x * 0.7 + vUv.y) * 70.0 + tilt.x * 24.0 - tilt.y * 12.0);
    vec3 rainbow = hsv2rgb(vec3(hue, 0.9, 1.0));
    float holoField = mix(0.14, 1.0, mask);
    float drive = 0.35 + 0.65 * min(length(tilt) * 1.4, 1.0) + fres + flash;
    col += rainbow * stripes * holoAmt * holoField * 0.5 * drive;
    // Glints: sparse round sparkles at a hashed spot in each cell, so they
    // read as points of light and move as the card tilts.
    vec2 gridUv = vUv * vec2(90.0, 126.0);
    vec2 cell = floor(gridUv);
    vec2 shift = floor((tilt + flash) * 6.0);
    float pick = hash(cell + shift);
    vec2 center = vec2(hash(cell + shift + 7.1), hash(cell + shift + 13.7));
    float dist = length(gridUv - cell - center) * 2.2;
    float glint = smoothstep(0.994, 1.0, pick) * (1.0 - smoothstep(0.0, 1.0, dist)) * holoAmt * (0.9 + flash);
    col += glint * mix(0.6, 1.0, mask);

    // Prism: the whole surface turns iridescent at the edges and breathes on
    // its own, so an ultra never sits still.
    float prismAmt = clamp(finish - 2.0, 0.0, 1.0);
    vec3 irid = hsv2rgb(vec3(fract(fres * 1.8 + time * 0.12 + tilt.x * 0.5), 0.75, 1.0));
    col += irid * (fres * 0.9 + 0.08) * prismAmt;
    col += rainbow * 0.12 * prismAmt * (0.5 + 0.5 * sin(time * 1.5 + vUv.y * 6.0));

    col += flash * 0.35;
    gl_FragColor = vec4(col, base.a * opacity);
  }
`;

export interface FoilUniforms {
  map: { value: THREE.Texture | null };
  maskMap: { value: THREE.Texture | null };
  hasMask: { value: number };
  finish: { value: number };
  time: { value: number };
  tilt: { value: THREE.Vector2 };
  flash: { value: number };
  opacity: { value: number };
  puff: { value: number };
}

export function createFoilMaterial(opts: {
  map: THREE.Texture;
  mask?: THREE.Texture;
  finish: number;
  puff?: number;
  side?: THREE.Side;
}): THREE.ShaderMaterial & { uniforms: FoilUniforms } {
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    side: opts.side ?? THREE.FrontSide,
    uniforms: {
      map: { value: opts.map },
      maskMap: { value: opts.mask ?? null },
      hasMask: { value: opts.mask ? 1 : 0 },
      finish: { value: opts.finish },
      time: { value: 0 },
      tilt: { value: new THREE.Vector2(0, 0) },
      flash: { value: 0 },
      opacity: { value: 1 },
      puff: { value: opts.puff ?? 0 },
    },
  });
  return material as THREE.ShaderMaterial & { uniforms: FoilUniforms };
}

export function canvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}
