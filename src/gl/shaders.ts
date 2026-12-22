const light = /* glsl */ `
  vec3 thread(vec3 base, float across, float along) {
    float round = sqrt(max(0.0, 1.0 - across * across));
    float ply = 0.86 + 0.14 * sin(along * 60.0 + across * 2.4);
    float shine = pow(max(0.0, 1.0 - abs(across + 0.28)), 9.0) * 0.32;
    return base * (0.32 + 0.76 * round) * ply + shine * (0.4 + base);
  }`;

export const warpVertex = /* glsl */ `
  precision highp float;
  attribute float aIndex;
  uniform sampler2D uBend, uName;
  uniform vec2 uView;
  uniform vec4 uNameBox;
  uniform vec4 uShuttle;
  uniform vec4 uWeaveBand;
  uniform float uCount, uRows, uWidth, uStrung, uRelief;
  varying float vAcross, vAlong, vName, vVisible;
  void main() {
    float xNorm = (aIndex + 0.5) / uCount;
    // Left-to-right warp stringing: each thread drops top-to-bottom and snaps taut.
    float s = clamp((uStrung * 1.24 - xNorm * 0.88) / 0.36, 0.0, 1.0);
    vVisible = step(0.002, s);
    float drop = smoothstep(0.0, 0.66, s);
    float t = mix(1.0, position.y, drop);
    float snapPhase = max(0.0, s - 0.56) / 0.44;
    float snap = sin(position.y * 3.14159265) * sin(snapPhase * 18.84955)
      * exp(-snapPhase * 4.4) * 0.048 * step(s, 0.998);

    float bend = texture2D(uBend, vec2(t, xNorm)).r + snap;
    vec2 p = vec2((xNorm - 0.5) * uView.x, (t - 0.5) * uView.y);
    vec2 uv = (p - uNameBox.xy) / uNameBox.zw + 0.5;
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    vName = texture2D(uName, uv).r * inside * uRelief * smoothstep(0.6, 1.0, s);

    // Top-to-bottom row coordinate matching weftVertex (row 0 at top t=1, uRows-1 at bottom t=0).
    float rowCoord = (1.0 - t) * uRows - 0.5;
    float abovePrev = 1.0 - smoothstep(uWeaveBand.x - 0.6, uWeaveBand.x + 0.4, rowCoord);
    float inActive = (1.0 - abovePrev)
      * (1.0 - smoothstep(uWeaveBand.y + 0.2, uWeaveBand.y + 1.1, rowCoord));
    float travel = mix(xNorm, 1.0 - xNorm, uWeaveBand.w);
    float crossed = 1.0 - smoothstep(uWeaveBand.z - 0.03, uWeaveBand.z + 0.01, travel);
    float woven = clamp(abovePrev + inActive * crossed, 0.0, 1.0);
    float over = cos(3.14159265 * (rowCoord + aIndex)) * woven;

    // Alternating warp threads part into an open diamond shed right around the crossing shuttle.
    float shedY = exp(-pow((p.y - uShuttle.y) * 4.4, 2.0));
    float shedX = exp(-pow((p.x - uShuttle.x) * 1.45, 2.0));
    float shed = (mod(aIndex, 2.0) * 2.0 - 1.0) * shedY * shedX * uShuttle.z * 0.13;

    float width = uWidth * (1.0 + 0.55 * vName) * vVisible;
    vAcross = position.x;
    vAlong = t * uView.y;
    gl_Position = projectionMatrix * modelViewMatrix *
      vec4(p.x + position.x * width + bend, p.y, over * 0.065 + vName * 0.35 + shed, 1.0);
  }`;

export const warpFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uCotton, uDim;
  uniform float uAlpha, uLoomFloor;
  varying float vAcross, vAlong, vName, vVisible;
  ${light}
  void main() {
    if (vVisible < 0.5 || uAlpha <= 0.001 || gl_FragCoord.y < uLoomFloor) discard;
    vec3 base = mix(uDim, uCotton, smoothstep(0.35, 0.65, vName));
    gl_FragColor = vec4(thread(base, vAcross, vAlong), uAlpha);
    #include <colorspace_fragment>
  }`;

export const weftVertex = /* glsl */ `
  precision highp float;
  attribute float aIndex;
  uniform vec2 uView;
  uniform vec4 uShuttle;
  uniform vec4 uWeaveBand;
  uniform float uCount, uRows, uWidth;
  varying float vAcross, vAlong, vShow, vLead;
  void main() {
    // Weave top-to-bottom so cloth, shuttle, and About text lines move down the page together.
    float rowT = 1.0 - (aIndex + 0.5) / uRows;
    float x = position.x;

    float completed = step(aIndex + 0.5, uWeaveBand.x);
    float inBand = (1.0 - completed) * step(aIndex, uWeaveBand.y + 0.01);

    float side = mix(mod(aIndex, 2.0), uWeaveBand.w, inBand);
    float pass = completed + inBand * uWeaveBand.z;
    float travel = mix(x, 1.0 - x, side);
    vShow = pass - travel;
    float rowY = (rowT - 0.5) * uView.y;
    float nearShuttleY = exp(-pow((rowY - uShuttle.y) * 9.0, 2.0));
    vLead = inBand * nearShuttleY * smoothstep(0.14, 0.0, abs(uWeaveBand.z - travel))
      * step(0.01, uWeaveBand.z) * step(uWeaveBand.z, 0.995) * uShuttle.z;

    vAcross = position.y;
    vAlong = x * uView.x;
    float under = -cos(3.14159265 * (aIndex + x * uCount - 0.5)) * 0.065;
    gl_Position = projectionMatrix * modelViewMatrix *
      vec4((x - 0.5) * uView.x, rowY + position.y * uWidth, under, 1.0);
  }`;

export const weftFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uWeft, uZari;
  uniform float uAlpha, uLoomFloor;
  varying float vAcross, vAlong, vShow, vLead;
  ${light}
  void main() {
    if (vShow <= 0.0 || uAlpha <= 0.001 || gl_FragCoord.y < uLoomFloor) discard;
    vec3 tone = mix(uWeft, uZari, vLead * 0.55);
    gl_FragColor = vec4(thread(tone, vAcross, vAlong), uAlpha);
    #include <colorspace_fragment>
  }`;

export const shuttleVertex = /* glsl */ `
  precision highp float;
  attribute float aPart;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying float vPart;
  void main() {
    vPart = aPart;
    vLocal = position;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

export const shuttleFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uCotton, uWeft, uZari;
  uniform float uAlpha, uLoomFloor;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying float vPart;
  void main() {
    if (uAlpha <= 0.001 || gl_FragCoord.y < uLoomFloor) discard;
    vec3 n = normalize(vNormal);
    vec3 key = normalize(vec3(-0.4, 0.55, 0.73));
    vec3 fill = normalize(vec3(0.5, -0.25, 0.83));
    float diff = max(0.0, dot(n, key)) * 0.82 + max(0.0, dot(n, fill)) * 0.28 + 0.24;
    float spec = pow(max(0.0, dot(reflect(-key, n), vec3(0.0, 0.0, 1.0))), 18.0);

    // 0: dark loom hardwood/iron body, 1: wound arakku pirn bobbin, 2: zari nose tips
    vec3 hull = mix(vec3(0.11, 0.14, 0.30), uCotton, 0.18);
    float grain = 0.94 + 0.06 * sin(vLocal.x * 55.0 + vLocal.y * 18.0);
    vec3 pirn = uWeft * (0.85 + 0.15 * sin(vLocal.x * 160.0));
    vec3 base = vPart < 0.5 ? hull * grain : (vPart < 1.5 ? pirn : uZari);
    float sheen = vPart > 1.5 ? spec * 0.65 : spec * 0.22;
    gl_FragColor = vec4(base * diff + sheen, uAlpha);
    #include <colorspace_fragment>
  }`;

export const tapestryVertex = /* glsl */ `
  precision highp float;
  uniform float uTime, uMotion, uSeed;
  uniform vec3 uPointer;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vFold;

  float clothZ(vec2 uv) {
    // Pinned along the top hanging rod (uv.y = 1.0), draping more freely toward the lower hem.
    float hang = smoothstep(1.0, 0.86, uv.y);
    float weight = 0.35 + 0.65 * (1.0 - uv.y);
    float scallop = -sin(uv.x * 3.14159265 * 4.0) * 0.008 * (1.0 - hang);
    float flutes = sin(uv.x * 15.0 + uSeed) * 0.022 + sin(uv.x * 29.0 - uv.y * 3.2) * 0.009;
    float sway = sin(uTime * 1.15 + uSeed + uv.x * 2.1 - uv.y * 1.6) * 0.016 * uMotion;
    vec2 dp = uv - uPointer.xy;
    dp.y *= 1.25;
    float d2 = dot(dp, dp);
    float push = -exp(-d2 * 28.0) * uPointer.z * 0.095;
    float ripple = sin(sqrt(d2) * 26.0 - uTime * 7.0) * exp(-d2 * 14.0) * abs(uPointer.z) * 0.024;
    return scallop + hang * weight * (flutes + sway) + hang * (push + ripple);
  }

  void main() {
    vUv = uv;
    float eps = 0.012;
    float z = clothZ(uv);
    float zx = clothZ(uv + vec2(eps, 0.0)) - z;
    float zy = clothZ(uv + vec2(0.0, eps)) - z;
    vFold = z;
    vec3 localNormal = normalize(vec3(-zx / eps * 0.42, -zy / eps * 0.42, 1.0));
    vNormal = normalize(normalMatrix * localNormal);

    float swayX = sin(uTime * 0.95 + uSeed) * 0.008 * (1.0 - uv.y) * uMotion;
    vec3 displaced = vec3(position.x + swayX, position.y, position.z + z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }`;

export const tapestryFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uProgress;
  uniform vec3 uZari, uArakku, uCotton, uVatDeep;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vFold;

  void main() {
    vec2 grid = vec2(160.0, 200.0);
    vec2 coord = vUv * grid;
    vec2 cell = floor(coord);
    vec2 f = fract(coord);

    // Above the active weaving fell line, show bare tensioned vertical warp ends on the loom.
    if (vUv.y > uProgress) {
      float across = (f.x - 0.5) * 3.1;
      if (abs(across) > 1.0) discard;
      float round = sqrt(max(0.0, 1.0 - across * across));
      vec3 bare = mix(uVatDeep, uCotton, 0.36) * (0.38 + 0.68 * round);
      gl_FragColor = vec4(bare, 0.72);
      #include <colorspace_fragment>
      return;
    }

    // Bottom cotton warp fringe tassels along the lower edge.
    if (vUv.y < 0.016) {
      float tassel = mod(cell.x, 2.0);
      float across = (f.x - 0.5) * 2.5;
      if (tassel < 0.5 || abs(across) > 1.0) discard;
      float round = sqrt(max(0.0, 1.0 - across * across));
      gl_FragColor = vec4(uCotton * (0.45 + 0.55 * round), 0.95);
      #include <colorspace_fragment>
      return;
    }

    vec3 ink = texture2D(uMap, (cell + 0.5) / grid).rgb;

    // Micro-relief of individual warp and weft thread floats on the 160x200 Jacquard grid.
    bool warpFloat = mod(cell.x + cell.y, 2.0) < 0.5;
    float across = ((warpFloat ? f.x : f.y) - 0.5) * 2.0;
    float along = warpFloat ? f.y : f.x;
    float round = sqrt(max(0.06, 1.0 - across * across * 0.86));
    float groove = smoothstep(1.0, 0.74, abs(across));
    float ply = 0.91 + 0.09 * sin((along + cell.x * 0.31) * 18.84955 + across * 2.2);

    vec3 n = normalize(vNormal + vec3(
      warpFloat ? across * 0.22 : 0.0,
      warpFloat ? 0.0 : across * 0.22,
      0.0
    ));
    vec3 key = normalize(vec3(-0.46, 0.52, 0.72));
    vec3 fill = normalize(vec3(0.55, -0.22, 0.80));
    float keyLight = max(0.0, dot(n, key));
    float fillLight = max(0.0, dot(n, fill));
    float valley = clamp(0.96 + vFold * 3.2, 0.76, 1.12);
    float aniso = pow(max(0.0, 1.0 - abs(across + 0.25)), 7.0) * 0.16;

    vec3 shaded = ink * (0.30 + 0.78 * keyLight + 0.24 * fillLight) * round * (0.68 + 0.32 * groove) * ply * valley
      + aniso * (0.25 + ink);

    // Active golden/lac fell pick right where the tapestry is currently weaving upward.
    float fell = smoothstep(0.011, 0.0, abs(vUv.y - uProgress)) * step(0.02, uProgress) * step(uProgress, 0.985);
    shaded = mix(shaded, mix(uArakku, uZari, 0.65), fell * 0.85);

    // Top suspension rod bar shadow.
    float rod = smoothstep(0.982, 0.996, vUv.y);
    shaded = mix(shaded, mix(uVatDeep, uCotton, 0.28), rod * 0.6);

    gl_FragColor = vec4(shaded, 1.0);
    #include <colorspace_fragment>
  }`;
