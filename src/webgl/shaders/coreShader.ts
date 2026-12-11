export const CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec2 uPointer;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying float vDisplacement;

  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  void main() {
    vec3 pos = position;
    vLocalPos = pos;
    float t = uTime * 0.45;

    float n1 = snoise(pos * 1.55 + vec3(t, -t * 0.65, t * 0.4));
    float ridge = pow(1.0 - abs(n1), 2.4);

    float pointerBias = dot(normalize(pos.xy + 0.001), normalize(uPointer + vec2(0.001))) * 0.04;
    float disp = (n1 * 0.09 + ridge * 0.11) * (1.0 + uPulse * 0.45) + pointerBias;

    vec3 displaced = pos + normal * disp;
    vDisplacement = disp;

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPosition.xyz;

    vec4 mvPosition = viewMatrix * worldPosition;
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uCoreDeep;
  uniform vec3 uCoreAmber;
  uniform vec3 uCoreCyan;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying float vDisplacement;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);

    // Sharp Fresnel + key directional specular for sculpted metallic/glass feel
    float ndotv = max(dot(normal, viewDir), 0.0);
    float fresnel = pow(1.0 - ndotv, 2.4);
    vec3 keyDir = normalize(vec3(0.6, 0.8, 0.5));
    vec3 halfVec = normalize(keyDir + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 48.0);

    // Precision architectural latitude/longitude lattice lines
    float lat = abs(fract(vLocalPos.y * 6.5) - 0.5);
    float lon = abs(fract(atan(vLocalPos.z, vLocalPos.x) * 3.82) - 0.5);
    float grid = 1.0 - smoothstep(0.015, 0.045, min(lat, lon));

    // Travelling harmonic scan pulse
    float scan = pow(sin(vLocalPos.y * 8.0 - uTime * 2.6) * 0.5 + 0.5, 8.0);
    float ridgeGlow = smoothstep(0.05, 0.18, vDisplacement);

    vec3 base = mix(uCoreDeep, vec3(0.11, 0.14, 0.2), ndotv * 0.85);
    base += uCoreAmber * ridgeGlow * 0.42;
    base += uCoreCyan * grid * (0.35 + uPulse * 0.5);
    base += uCoreAmber * scan * 0.45;

    vec3 rimColor = mix(uCoreAmber, uCoreCyan, 0.5 + 0.4 * sin(uTime * 0.9));
    vec3 color = base + rimColor * fresnel * (1.55 + uPulse * 0.7) + vec3(1.0, 0.94, 0.82) * spec * 0.85;

    gl_FragColor = vec4(color, 1.0);
  }
`;
