export const CRYSTAL_CORE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    float wave = sin(position.y * 5.0 + uTime * 2.2) * 0.025 * (1.0 + uPulse);
    vec3 pos = position + normal * wave;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CRYSTAL_CORE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uBaseColor;
  uniform vec3 uElectricBlue;
  uniform vec3 uTitaniumGold;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float ndotv = max(dot(n, v), 0.0);
    float fresnel = pow(1.0 - ndotv, 2.6);

    vec3 key = normalize(vec3(0.55, 0.8, 0.5));
    vec3 halfV = normalize(key + v);
    float spec = pow(max(dot(n, halfV), 0.0), 64.0);

    float scan = pow(sin(vLocalPos.y * 10.0 - uTime * 3.0) * 0.5 + 0.5, 10.0);
    vec3 color = mix(uBaseColor, vec3(0.08, 0.12, 0.2), ndotv * 0.7);
    color += mix(uElectricBlue, uTitaniumGold, 0.28 + 0.2 * sin(uTime)) * fresnel * (1.5 + uPulse * 0.9);
    color += uElectricBlue * scan * (0.45 + uPulse * 0.6);
    color += vec3(0.92, 0.97, 1.0) * spec * 0.9;

    gl_FragColor = vec4(color, 0.92);
  }
`;

export const GLOBE_ATMOSPHERE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

export const GLOBE_ATMOSPHERE_FRAG = /* glsl */ `
  uniform vec3 uGlowColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 3.2);
    gl_FragColor = vec4(uGlowColor * rim * 1.4, rim * 0.65);
  }
`;
