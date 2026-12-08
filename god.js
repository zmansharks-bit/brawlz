/* A hidden word typed during a fight ends it on every screen: a god throws one punch, the screen breaks, and the game
 * pretends to start again like an old computer. The fight stands still while the scene plays.
 * It runs on the clock, so both players see the same thing. */

/* ---- the pictures: small shader programs. Everything is computed, there are no image files ---- */
const GOD_LIB = `precision highp float;
uniform vec2 R; uniform float T, U, V, X, Y; uniform vec2 C; uniform vec4 Q; uniform float INK; uniform sampler2D N;
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); i.z = mod(i.z, 256.); vec2 g = texture2D(N, (i.xy + vec2(37., 239.) * i.z + f.xy + .5) / 256.).yx; return mix(g.x, g.y, f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
float fb3(vec3 p){ return n3(p) * .55 + n3(p * 2.1 + 3.) * .29 + n3(p * 4.3 + 9.) * .16; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float stars(vec3 d, float k){ vec3 p = d * k, i = floor(p), f = fract(p) - .5; float h = h3(i); return h > .93 ? smoothstep(.22, 0., length(f + (h3(i + 3.) - .5) * .4)) * (h - .93) * 14. : 0.; }
vec3 space(vec3 d, float t){
  float a = fbm(d * 2.2 + vec3(0, t * .02, 0)), b = fbm(d * 3.1 + a * 2. + 5.), e = fbm(d * 5. + b * 1.6 + 11.);
  vec3 c = vec3(.012, .008, .035);
  c += vec3(.42, .07, .62) * pow(a * b * 2.3, 2.2) * 1.5 + vec3(.05, .22, .78) * pow(b, 3.6) * 1.6 + vec3(1., .33, .12) * pow(e * a * 1.9, 4.2) * 2.2;
  return c + (stars(d, 42.) + stars(d + 2., 90.) * .7) * vec3(1., .95, .88); }
float lines(vec2 p, float n, float s){ float a = atan(p.y, p.x) / 6.28318 * n, i = floor(a); float h = h1(vec2(i, s)), w = abs(fract(a) - .5); return step(w, .46 * h * smoothstep(.5 + h1(vec2(i, s + 3.)) * .6, 1.9, length(p))); }
vec3 finish(vec3 c, vec2 p){
  c = c / (1. + c * .42); c = pow(max(c, 0.), vec3(.82));
  return c * (1. - .34 * dot(p, p) * .5) + (h1(p * 911. + fract(T)) - .5) * .035; }
`;
/* 1: the match, pulled into a hole. U: how far */
const GOD_HOLE = GOD_LIB + `uniform sampler2D S;
void main(){
  vec2 uv = gl_FragCoord.xy / R, asp = vec2(R.x / R.y, 1.), c = mix(C, vec2(.5), smoothstep(.25, .8, U)), d = (uv - c) * asp;
  float r = length(d), rs = .006 + .2 * pow(U, 2.) + max(0., U - .86) * 9., m = smoothstep(0., 1., U);
  float pull = rs * rs * 3.4 / (r * r + .0004), sw = m * m * 1.5 / (r * 2.4 + .12) + pull * .4;
  vec2 q = rot(sw * step(.001, U)) * d * (1. + m * m * 2.4 * smoothstep(1.2, .0, r) ) * (1. - pull);
  vec2 s = c + q / asp; float ca = .004 * m / (r + .15);
  vec3 g = vec3(texture2D(S, s + d * ca).r, texture2D(S, s).g, texture2D(S, s - d * ca).b);
  float out1 = smoothstep(0., .03, s.x) * smoothstep(1., .97, s.x) * smoothstep(0., .03, s.y) * smoothstep(1., .97, s.y);
  vec3 sp = space(normalize(vec3(q * 1.2, 1.)), T);
  float lu = dot(g, vec3(.3, .59, .11));
  g = mix(g, vec3(lu) * vec3(.82, .84, .98), .9 * smoothstep(0., .12, V)) * (1. - .55 * m);
  g = mix(sp, g, mix(1., out1, smoothstep(.06, .2, U)));
  /* the disc of fire: seen from the side, and bent over the top */
  vec2 e = rot(-.16) * d; float a = atan(e.y, e.x), dr = length(e * vec2(1., 5.5)), disc = exp(-pow((dr - rs * 2.5) / (rs * 1.15), 2.));
  float st = fbm(vec3(dr / rs * 2.6, a * 2.5 + T * 4., T * .7)), ring = exp(-pow((r - rs * 1.2) / (rs * .13 + .001), 2.)), gl = exp(-max(0., r - rs) / (rs * 1.5 + .004));
  vec3 fire = vec3(1., .62, .2) * gl * .95 + vec3(1., .9, .7) * ring * 2.4;
  g = mix(g, vec3(0.), smoothstep(rs * 1.04, rs * .97, r));
  g += fire * smoothstep(rs * .96, rs * 1.06, r) * smoothstep(0., .05, U);
  g += (vec3(1., .5, .12) * 2.2 + vec3(1., .85, .6) * 1.6 * st) * disc * (st * 1.5 + .15) * (1. - .55 * sin(a)) * smoothstep(0., .1, U) * (e.y < 0. || r > rs ? 1. : 0.);
  if (U < .001) g = texture2D(S, uv).rgb;
  gl_FragColor = vec4(mix(U < .001 ? g : finish(g, d * 1.2), vec3(0.), smoothstep(.93, 1., U)), 1.); }`;
/* 2: the flight, then the titan. U: arrival 0..1, V: eyes and halo, X: the punch (0 rest, 0..0.4 wind up, 1 at the glass), Y: flight 1..0.
 * C.x: how hard he strains before the blow. INK: a still in flat colours K, Q: its centre, zoom and tilt */
const GOD_TITAN = GOD_LIB + `uniform vec3 K[5]; uniform float HA;
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r){ float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }
float cap(vec3 p, vec3 a, vec3 b, float ra, float rb){ vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(ra, rb, h); }
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
vec3 H, E; mat3 HM; float FS;
/* a fist in its own space: knuckles to +z, back of the hand to +y */
float fist(vec3 p){
  float d = box(p - vec3(.0, .005, -.06), vec3(.18, .13, .16), .08);
  for (int i = 0; i < 4; i++) { float f = float(i), x = -.135 + f * .09, k = abs(f - 1.2) * .012;
    vec3 a = vec3(x, .085 - k, .1 - k), b = vec3(x, -.055, .15 - k), c = vec3(x, -.115, .035);
    float q = min(cap(p, a, b, .054, .047), cap(p, b, c, .046, .042)); q = smin(q, length(p - a) - .06, .015);
    q = smin(q, cap(p, vec3(x * .85, .105, -.12), a, .022, .03), .03); d = smin(d, q, .006); }
  float t = min(cap(p, vec3(-.17, .0, -.14), vec3(-.215, -.05, .03), .07, .056), cap(p, vec3(-.215, -.05, .03), vec3(-.12, -.1, .165), .053, .042));
  return smin(d, t, .008); }
float arm(vec3 p, vec3 s, vec3 e, vec3 h, float k){
  float d = cap(p, s, e, .205, .145);
  d = smin(d, ell(p - mix(s, e, .5) - vec3(0., .035, .05), vec3(.17)), .1);
  vec3 f = normalize(h - e);
  return smin(d, smin(cap(p, e, e + (h - e) * .45, .15 * mix(1., k, .3), .165 * mix(1., k, .5)), cap(p, e + (h - e) * .4, h - f * .1 * k, .16 * mix(1., k, .5), .098 * k), .05), .07); }
float hairy; /* how near the last point was to hair or beard */
float head(vec3 p){
  vec3 k = (p - vec3(0., 1.6, .09)) / 1.3; k.yz = rot(-.1 - X * .12) * k.yz; vec3 m = vec3(abs(k.x), k.yz);
  float d = ell(k - vec3(0., .07, -.03), vec3(.215, .25, .26));
  d = smin(d, box(k - vec3(0., -.15, .085), vec3(.135, .12, .13), .085), .09);
  d = smin(d, cap(m, vec3(.015, .052, .226), vec3(.15, .092, .168), .034, .04), .022);
  d = smin(d, cap(k, vec3(0., .05, .225), vec3(0., -.07, .285), .024, .038), .022);
  d = smin(d, ell(m - vec3(.125, -.045, .15), vec3(.066, .045, .07)), .03);
  d = smax(d, -ell(m - vec3(.085, .008, .25), vec3(.06, .028, .05)), .018);
  /* hair swept back and a full beard, both combed into strands */
  float a = atan(k.x, k.z + .05), st = sin(a * 26. + sin(k.y * 17.) * 1.6) * .008 + sin(k.y * 26. + a * 9.) * .006;
  float hr = ell(k - vec3(0., .13, -.085), vec3(.262, .27, .285)) + st; hr = smin(hr, ell(k - vec3(0., -.1, -.2), vec3(.25, .3, .17)) + st, .08); hr = smax(hr, (k.z - .115) + (k.y - .17) * -.55, .03);
  float bd = ell(k - vec3(0., -.275, .12), vec3(.15, .2, .13)) + st * 1.3; bd = smin(bd, cap(m, vec3(.17, -.02, .04), vec3(.1, -.2, .13), .05, .075) + st, .05); bd = smin(bd, cap(m, vec3(.02, -.118, .238), vec3(.1, -.165, .19), .026, .022) + st * .5, .02);
  hr = min(hr, bd); hairy = max(hr, (hr - d)) * 1.3; return min(d, hr) * 1.3; }
float map(vec3 p){
  vec3 q = vec3(abs(p.x), p.yz); hairy = 1.;
  float b = box(p - vec3(0., .1, -.04), vec3(.75, 1.15, .42), .3);
  if (b < .12) {
    b = ell(p - vec3(0., .6, -.05), vec3(.69, .5, .34));
    b = smin(b, ell(p - vec3(0., -.2, -.02), vec3(.42, .8, .25)), .2);
    b = smin(b, ell(q - vec3(.44, .42, -.12), vec3(.25, .46, .2)), .14);
    b = smin(b, cap(q, vec3(.08, 1.2, -.08), vec3(.66, 1., -.06), .23, .17), .14);
    float pc = ell(q - vec3(.31, .7, .19), vec3(.33, .2, .115)); pc = smax(pc, -(q.x - .012), .03); b = smin(b, pc, .05);
    for (int i = 0; i < 3; i++) { float f = float(i); b = smin(b, box(q - vec3(.105, .3 - f * .19, .215 - f * .02), vec3(.092, .08, .05), .045), .03); }
    for (int i = 0; i < 3; i++) { float f = float(i); b = smin(b, cap(q, vec3(.4 - f * .03, .36 - f * .15, .12), vec3(.29 - f * .01, .27 - f * .15, .19), .045, .035), .05); }
  }
  b = smin(b, cap(p, vec3(0., 1., -.03), vec3(0., 1.4, .04), .25, .2), .12);
  b = smin(b, ell(q - vec3(.84, .89, -.03), vec3(.29, .3, .27)), .08);
  float hb = length(p - vec3(0., 1.58, .08)) - .52; b = hb > .1 ? min(b, hb) : smin(b, head(p), .03);
  b = smin(b, arm(p, vec3(.88, .86, -.04), E, H, FS), .06);
  b = smin(b, arm(p, vec3(-.88, .86, -.04), vec3(-1.14, .1, -.12), vec3(-1.02, -.6, .2), 1.), .06);
  float fd = length(p - H) - .37 * FS; return fd > .12 ? min(b, fd) : smin(b, fist((p - H) * HM / FS) * FS, .03); }
void main(){
  vec2 p = (gl_FragCoord.xy * 2. - R) / R.y; p = rot(Q.w) * p / Q.z + Q.xy; float pt = X, ten = INK > .5 ? 0. : C.x, up = smoothstep(0., .4, pt), go = smoothstep(.42, 1., pt); go *= go;
  if (Y > 0.) { /* flying: a tunnel of stars and gas */
    vec3 c = vec3(0.); float a = atan(p.y, p.x), r = length(p), z = .5 / (r + .04);
    vec3 w = vec3(cos(a + z * .22), sin(a + z * .22), 0.) * 1.7 + vec3(0., 0., z * .8 + T * 7.);
    float f = fbm(w), g = fbm(w * 1.7 + f * 2.);
    c += vec3(.5, .08, .95) * pow(f, 2.4) * 2.5 + vec3(.03, .38, 1.1) * pow(g, 3.) * 2.8 + vec3(1.3, .3, .1) * pow(f * g * 1.9, 3.4) * 4.;
    c = pow(c, vec3(1.35)) * smoothstep(0., .7, r) * .8;
    for (int i = 0; i < 4; i++) { float n = 55. + float(i) * 45., s = floor(a / 6.28318 * n), h = h1(vec2(s, float(i))), v = fract(h * 9. - T * (1.3 + h)); float l = fract(a / 6.28318 * n) - .5; float q = 1. / (v * 5. + .12) * .34;
      c += vec3(.8 + h * .4, .95, 1.5 - h * .7) * smoothstep(.2, 0., abs(l)) * smoothstep(q * .55, q, r) * smoothstep(q * 1.02, q, r) * 2.4 * step(.4, h1(vec2(s, float(i) + 9.))); }
    c += vec3(1., .85, .6) * (.035 + pow(1. - Y, 3.) * 1.4) / (r * r + .02);
    gl_FragColor = vec4(finish(c, p), 1.); return; }
  /* the striking arm */
  vec3 rest = vec3(.98, -.5, .28), back = vec3(1.62, 1.62, -.05) + vec3(.05, .1, -.2) * ten + vec3(sin(T * 61.), sin(T * 53. + 1.), 0.) * .006 * ten * C.y, hit = vec3(.35, 1.02, 1.7); FS = 1. + up * .45 + ten * .3 + go * (.8 - ten * .3);
  H = mix(mix(rest, back, up), hit, go);
  vec3 S0 = vec3(.86, .86, -.04); E = mix(mix(vec3(1.1, .12, -.12), vec3(1.62, .92, -.36) + vec3(.03, .05, -.14) * ten, up), mix(S0, H, .5) + vec3(.2, -.14, 0.), smoothstep(0., .5, go));
  vec3 fz = normalize(mix(mix(vec3(0., -.95, .3), vec3(-.1, .05, 1.), up), normalize(vec3(-.95, -.1, 1.)), go)), fx = normalize(cross(vec3(.0, 1., .12 + (1. - up) * .9), fz)); float tw = .9 * (1. - go) * up - .1 * go;
  vec3 fy = cross(fz, fx); HM = mat3(fx * cos(tw) + fy * sin(tw), fy * cos(tw) - fx * sin(tw), fz);
  /* camera: from the belly up to the face, then straight down the arm */
  float u = smoothstep(0., 1., U);
  float cw = smoothstep(0., .4, pt), cm = smoothstep(.42, .8, pt);
  vec3 ro = mix(vec3(-1.3 * (1. - u), mix(-.7, .55, u), mix(1.9, 3.3, u)), vec3(.1, .2, 3.4) + vec3(.22, -.2, -.75) * ten, cw), ta = mix(vec3(0., mix(.9, 1.2, u), 0.), vec3(1.02, 1.2, 0.), cw);
  ro = mix(ro, vec3(-2., .5, 2.45), cm); ta = mix(ta, vec3(.42, 1.1, .95), cm);
  ro.x += sin(T * .5) * .04 * (1. - cw); vec3 f = normalize(ta - ro), r = normalize(cross(f, vec3(.06 * pt, 1., 0.))), rd = normalize(p.x * r + p.y * cross(r, f) + f * mix(mix(1.75, 1.6, cw), 1.3, cm)), ro0 = ro, rd0 = rd;
  /* he turns his shoulder away and sinks into the stance: the same as moving the eye the other way */
  mat2 tw2 = rot(-.2 * up * (1. - go) - .12 * ten * (1. - go)); ro.xz = tw2 * ro.xz; rd.xz = tw2 * rd.xz; r.xz = tw2 * r.xz; f.xz = tw2 * f.xz; ro.y += (.05 * up + .13 * ten) * (1. - go);
  float t = .7, d = 0., mn = 9.; bool on = false;
  for (int i = 0; i < 64; i++) { d = map(ro + rd * t); if (d < .0015 * t) { on = true; break; } mn = min(mn, d / t); t += d * .94; if (t > 5.8) break; }
  /* behind: gas, a wheel of light. Only where it can be seen */
  vec3 bg = vec3(0.); if (INK < .5 && (!on || ro.y + rd.y * t < -.2)) { bg = space(rd0, T) * .55; float bz = (-.75 - ro0.z) / rd0.z; vec2 w = (ro0 + rd0 * bz).xy - vec2(0., 1.6); w *= .82; float wr = length(w), wa = atan(w.y, w.x);
  float fl = fbm(vec3(w * 1.5 - vec2(0., T * .55), T * .25));
  bg += vec3(1., .42, .08) * exp(-wr * 1.05) * (1.2 + fl) * V * 1.1;
  float gear = abs(fract(wa / 6.28318 * 24. + T * .12) - .5), big = abs(fract(wa / 6.28318 * 12. - T * .07) - .5), rg = 0.;
  rg += smoothstep(.03, .015, abs(wr - 1.02)) + smoothstep(.012, .004, abs(wr - .9)) + smoothstep(.01, .003, abs(wr - 1.12));
  rg += smoothstep(.02, 0., (wr - 1.12) - (.34 * pow(1. - gear * 2., 2.2))) * step(1.1, wr) * .9 + smoothstep(.02, 0., (wr - 1.12) - .85 * pow(max(0., 1. - big * 4.4), 2.)) * step(1.1, wr) * .6;
  rg += smoothstep(.06, .0, abs(gear - .25) ) * smoothstep(.05, .03, abs(wr - .96)) * .5;
  bg += vec3(1., .68, .22) * rg * V * 1.7 + vec3(1., .5, .1) * exp(-abs(wr - 1.02) * 7.) * V * .9;
  bg += vec3(1., .8, .45) * pow(max(0., fbm(vec3(cos(wa) * 5., sin(wa) * 5., T * .6)) - .38), 2.) * 7. * V / (1. + wr * .8);
  }
  vec3 c = bg; float li = 0.;
  if (on) {
    vec3 q = ro + rd * t; vec2 e = vec2(.0016 * t, 0.); map(q); float hm = smoothstep(.02, .004, hairy); vec3 k = vec3(1., -1., 0.); vec3 n = normalize(k.xyy * map(q + k.xyy * e.x) + k.yyx * map(q + k.yyx * e.x) + k.yxy * map(q + k.yxy * e.x) + k.xxx * map(q + k.xxx * e.x));
    float ao = clamp(.35 + map(q + n * .12) * 5.5, 0., 1.), fr = pow(1. - max(0., dot(n, -rd)), 2.6);
    vec3 k1 = normalize(vec3(-.65, .75, .55)), k2 = normalize(vec3(.8, .25, -.55)); float l1 = max(0., dot(n, k1)), l2 = max(0., dot(n, k2));
    /* skin of night sky over polished stone */
    vec3 gal = space(normalize(q * vec3(1., .8, 1.) + n * .55 + 3.), T * 3.);
    gal = pow(gal, vec3(1.5)) * 1.5; c = gal * (.35 + 1.1 * l1) + vec3(.1, .12, .3) * l1 * l1 * ao * 1.3 + vec3(1., .42, .1) * l2 * l2 * 1.3 * (.3 + V);
    c += vec3(.75, .82, 1.) * pow(max(0., dot(reflect(rd, n), k1)), 26.) * .85 * ao;
    c += mix(vec3(.28, .42, 1.2), vec3(1.5, .68, .16), smoothstep(-.4, .6, n.y * .5 + n.x * .5 + V * .5)) * fr * 1.5;
    /* gold running through the cracks */
    vec3 v = q + .22 * (vec3(fb3(q * 3.), fb3(q * 3. + 5.), fb3(q * 3. + 9.)) - .5); float cr = abs(fb3(v * 3.1) - .5), c2 = abs(fb3(v * 6.5 + 4.) - .5);
    float zn = smoothstep(.42, .6, fb3(q * 1.7 + 2.)); float cg = smoothstep(.012, .002, cr) * (.25 + zn) + smoothstep(.007, .001, c2) * .5 * zn; c += vec3(1., .62, .16) * cg * (.75 + 1.9 * V + pt * 2.) + vec3(1., .33, .04) * smoothstep(.06, 0., cr) * .35 * zn * (V + pt);
    c *= mix(.45, 1., ao); c = mix(c, vec3(1., .74, .36) * (.1 + l1 * .75 + fr * 1.1 + l2 * .6) * ao * (.5 + V * .7), hm);
    c = mix(c, bg, smoothstep(-.2, -.9, q.y) * (1. - go)); li = l1 * .75 * ao + l2 * .5 + fr * .75 + cg * .5 * (1. - hm);
    /* the fist burns where it meets the air */
    float hf = smoothstep(.75, .0, length(q - H)) * go; c += vec3(1., .4, .07) * hf * (fr * 2.6 + pow(fb3(q * 8. - vec3(0., 0., T * 9.)), 3.) * 1.3);
  }
  if (INK > .5) { /* a still: flat colours, an outline and pen strokes. K: ground, speed lines, shadow, light, outline */
    float s = lines((p - C) * 1.3 * pow(Q.z, .8), 64., INK), w = step(.63, li); vec2 sc = gl_FragCoord.xy / R.y;
    float hh = abs(fract(dot(sc, vec2(.8, .6)) * 62. + n3(vec3(sc * 14., INK)) * .7) - .5) * 2.; w = max(w, step(.2, li) * step(hh, (li - .2) * 1.7) * HA);
    vec3 z = on ? mix(K[2], K[3], w) : mix(K[0], K[1], s); if (!on) z = mix(z, K[4], step(mn * Q.z, .009 + .006 * n3(vec3(sc * 20., 3.))));
    for (int i = 0; i < 2; i++) { vec3 o = vec3(i == 0 ? .085 : -.085, .02, .255); o.yz = rot(.1 + X * .12) * o.yz; o = o * 1.3 + vec3(0., 1.6, .09) - ro; float a = dot(o, rd); vec3 y = rd * a - o; if (!on || t > a - .12) z = mix(z, K[4], step(length(y * vec3(.5, 1.6, 1.)), .022)); }
    gl_FragColor = vec4(z, 1.); return; }
  /* eyes */
  vec3 hd = vec3(0., 1.6, .09); for (int i = 0; i < 2; i++) { vec3 o = vec3(i == 0 ? .085 : -.085, .02, .255); o.yz = rot(.1 + X * .12) * o.yz; o = o * 1.3 + hd; vec3 z = o - ro; float a = dot(z, rd); vec3 y = ro + rd * a - o; float g = length(y * vec3(.62, 1.7, 1.)), vis = on && t < a - .12 ? 0. : 1.;
    c += (vec3(1., .93, .75) * smoothstep(.04, .012, g) * 3.5 + vec3(1., .6, .16) * .0032 / (g * g + .003) + vec3(1., .7, .3) * .0016 / (abs(y.y) + .004) * exp(-abs(y.x) * 3.4)) * V * vis; }
  /* power drawn into the raised fist */
  if (ten > 0. && go < .01) { vec3 z = H - ro; vec2 g = p - vec2(dot(z, r), dot(z, cross(r, f))) / dot(z, f) * 1.6; float l = length(g), an = atan(g.y, g.x), k = floor(an * 14.), v = fract(h1(vec2(k, 2.)) + T * (.5 + .5 * h1(vec2(k, 5.)))), m = (1. - v) * .95 + .16;
    c += vec3(1., .72, .34) * smoothstep(.09, 0., abs(l - m)) * smoothstep(.42, .1, abs(fract(an * 14.) - .5)) * step(.45, h1(vec2(k, 8.))) * v * ten * 1.3 * C.y;
    c += (vec3(1., .5, .1) * .02 / (l * l + .03) + vec3(1., .42, .07) * pow(fb3(vec3(cos(an) * 3., sin(an) * 3., T * 1.6 + l * 5.)), 3.) * 3.2 * exp(-l * 3.2)) * ten * (on && t < dot(z, rd) + .3 ? .12 : 1.); }
  /* the wake of the blow: fire and bent light round the fist */
  if (go > 0. && INK < .5) { vec3 z = H - ro; float a = dot(z, rd); vec2 hp = vec2(dot(z, r), dot(z, cross(r, f))) / max(.2, dot(z, f)) * 1.3, g = p - hp; float l = length(g), an = atan(g.y, g.x), s = fbm(vec3(cos(an) * 4., sin(an) * 4., T * 5. - l * 2.6));
    float size = .28 * FS / max(.3, dot(z, f)); l = length(g - vec2(-.1, 0.)); c += vec3(1., .42, .07) * pow(s, 2.4) * 5.5 * smoothstep(size * .75, size * 1.35, l) * exp(-(l - size) * .95) * go * (on && t < a ? .35 : 1.);
    c += vec3(1., .75, .45) * lines(g * .62, 90., floor(T * 15.)) * go * .6 * (on && t < a + .6 ? 0. : 1.); c += vec3(1., .86, .6) * smoothstep(.04, 0., abs(l - size * 1.75)) * go * .7; }
  gl_FragColor = vec4(finish(c, p), 1.); }`;
/* 3: the screen as a sheet of glass, cut into pieces. U: seconds since it broke, X: how far the cracks have run, C: where it was hit */
const GOD_GLASS_V = `attribute vec2 a, b; attribute vec4 r; attribute float e; uniform vec2 C; uniform float U, HW, X; varying vec3 s; varying vec4 q; varying vec3 n; varying float z;
void main(){
  vec2 d = b - C; float L = length(d), t = max(0., U - L * .07 - r.x * .05); vec2 dir = d / (L + .02);
  vec3 k = normalize(vec3(r.y - .5, r.z - .5, (r.w - .5) * .7) + .001); float an = t * (1.2 + 5. * r.x), c = cos(an), i = sin(an);
  vec3 v = vec3(a - b, 0.), w = v * c + cross(k, v) * i + k * dot(k, v) * (1. - c); n = vec3(0., 0., 1.) * c + cross(k, vec3(0., 0., 1.)) * i + k * k.z * (1. - c);
  float near = exp(-L * 1.1);
  w += vec3(b, 0.) + vec3(dir * (.18 + r.y * .55 + near * .45), (.22 + 1.15 * r.z * r.z + near * 1.2 * r.w)) * t + vec3(0., -.95, .42) * t * t;
  z = 1. - w.z / 2.1; s = vec3(a, e); q = vec4(r.xyz, step(L, X)); gl_Position = vec4(w.x / HW, w.y, z - .05, z); }`;
const GOD_GLASS = `precision highp float; uniform sampler2D S; uniform vec2 C; uniform float U, HW, X, Y; varying vec3 s; varying vec4 q; varying vec3 n; varying float z;
void main(){
  if (Y > .5) { vec3 g = normalize(n); gl_FragColor = vec4(vec3(.45, .55, .62) * (.35 + .9 * abs(g.x)) + pow(abs(g.y), 8.), 1.); return; }
  if (abs(s.x) > HW || abs(s.y) > 1.) discard;
  vec2 o = (q.xy - .5) * .035 * q.w; vec3 g = texture2D(S, (s.xy + o) / vec2(HW, 1.) * .5 + .5).rgb;
  float lit = U > 0. ? 1. : 0., m = normalize(n).z, rim = s.z / max(.35, z), ran = step(length(s.xy - C), X);
  g *= mix(1., .82 + q.z * .34, q.w); g += vec3(.05, .065, .08) * q.x * q.w;
  if (lit > .5) { if (m < 0.) g = vec3(dot(g, vec3(.3, .5, .2))) * vec3(.22, .27, .34) + vec3(.03, .045, .06); g *= .55 + .45 * abs(m); vec3 h = normalize(vec3(-.5, .75, .75)); g += vec3(.75, .88, 1.) * pow(abs(dot(normalize(n), h)), 26.) * .55 * step(abs(m), .985); }
  float w = .0022 + .0022 * q.y + .002 * lit; g = mix(g, vec3(.86, .95, 1.), ran * smoothstep(w, w * .4, rim) * (.75 + .25 * lit)); g = mix(g, vec3(.0), ran * smoothstep(w * 2.6, w * 1.2, rim) * smoothstep(w * .8, w * 1.2, rim) * .55);
  gl_FragColor = vec4(g * smoothstep(.04, .4, z), 1.); }`;
/* 4: an old picture tube with a tape running through it. U: switching on, V: bad tracking, X: the picture rolls, Y: colours run */
const GOD_TAPE = GOD_LIB + `uniform sampler2D S; uniform vec2 G;
vec3 px(vec2 u){ return texture2D(S, (floor(u * G) + .5) / G).rgb; }
void main(){
  vec2 p = (gl_FragCoord.xy * 2. - R) / R; p *= 1. + .035 * p.yx * p.yx; float edge = smoothstep(1., .985, abs(p.x)) * smoothstep(1., .98, abs(p.y));
  float hh = mix(.004, 1., smoothstep(.45, 1., U)), ww = smoothstep(0., .4, U); vec2 o = p / vec2(ww + .001, hh); float in1 = step(abs(o.x), 1.) * step(abs(o.y), 1.);
  vec2 u = o * .5 + .5; float row = floor(u.y * G.y), tk = floor(T * 24.);
  float band = smoothstep(.16, 0., abs(u.y - fract(.2 - T * .31))) + smoothstep(.07, 0., abs(u.y - fract(.75 - T * .47))), tear = (h1(vec2(row, tk)) - .5);
  u.x += V * (tear * .05 * band + (n3(vec3(u.y * 9., T * 5., 1.)) - .5) * .03) + .0006 * sin(u.y * 40. + T * 9.);
  float ry = u.y + X; u.y = fract(ry); float seam = smoothstep(.07, .05, min(u.y, 1. - u.y)) * step(.0001, X);
  float y = Y / G.x; vec3 c = vec3(px(u - vec2(y, 0.)).r, px(u).g, px(u + vec2(y, 0.)).b);
  vec3 bl = vec3(0.); for (int i = 1; i < 7; i++) { float f = float(i); bl += texture2D(S, u - vec2(f * (1. + Y) / G.x, 0.)).rgb + texture2D(S, u + vec2(f * .8, f * .5 - 1.5) / G).rgb; }
  c += bl / 12. * (.35 + V * .5) * mix(vec3(1.), vec3(1.1, .75, 1.3), min(1., Y * .4));
  c *= 1. - seam; c += vec3(.012, .02, .03) + vec3(.02, .03, .045) * (1. - dot(p, p) * .4);
  float sn = h1(vec2(floor(u.x * G.x * .8 + tear * 60.), row) + fract(tk * .137) * 61.); c = mix(c, vec3(sn * sn * .75), clamp(V * band * .85 * step(.35, h1(vec2(row, tk + 7.))), 0., 1.)); c += (sn - .5) * .06 * (1. + V * 2.);
  c *= 1.25; c *= .78 + .22 * cos(u.y * G.y * 6.28318); c += vec3(.5, .62, .7) * (1. - smoothstep(.5, 1., U)) * .9;
  gl_FragColor = vec4(c * in1 * edge * (1. - .22 * dot(p, p)), 1.); }`;

/* ---- what happens when. Seconds. The arm goes back, he strains, everything holds its breath (hush), and then the blow ---- */
const GOD = { warp: 2, titan: 2.9, wind: 4.5, strain: 6.5, hush: 7.35, go: 7.85, hit: 8.1, crack: 10, glass: 10.6, dark: 12.5, on: 12.8, text: 13.25, tape: 15.8, home: 16.4, end: 18.2 };
/* the stills at the moment of the blow. at: seconds after it, pal: colours, q: centre, zoom, tilt, pen: how much shading,
 * bones: [bone, flesh, gap]. The whole picture turns from dark to light or back only four times in these two seconds,
 * never more than three times in one second: fast full-screen flashes can make people ill. Variety comes from the drawing */
const GOD_PAL = {
  day: ['#fff', '#000', '#000', '#fff', '#000'], night: ['#000', '#fff', '#000', '#fff', '#fff'], blood: ['#050001', '#b0060f', '#000', '#e01820', '#ff3a30'], gold: ['#060208', '#e09a12', '#0a0206', '#ffbe2c', '#ffe9a8'],
  bare: ['#000', '#000', '#000', '#fff', '#fff'], pen: ['#f4efe2', '#f4efe2', '#8a8578', '#f4efe2', '#111'], red: ['#b4060e', '#000', '#000', '#b4060e', '#fff'], last: ['#07030c', '#cfc6ff', '#05020a', '#ffb31f', '#fff'],
};
const GOD_INK = [
  { at: 0, pal: 'day', q: [0.12, 0.02, 1.1, 0], bones: ['#000', '#000', '#fff'], star: ['#d4101a', 0.5, 0.2], blot: '#000' },
  { at: 0.15, pal: 'day', q: [0.5, 0.06, 2.9, -0.12], pen: 1, bones: ['#000', '#000', '#fff'], rays: '#000' },
  { at: 0.3, pal: 'night', q: [0.1, 0, 1.05, 0], bones: ['#fff', '#33333a', '#000'] },
  { at: 0.5, pal: 'blood', q: [0.56, 0.36, 4.4, 0.2], bones: ['#fff', '#4a0408', '#000'] },
  { at: 0.64, pal: 'bare', q: [0.8, 0.12, 4, -0.35], pen: 1, bones: ['#fff', '#26262c', '#000'], chips: '#fff' },
  { at: 0.78, pal: 'gold', q: [-0.42, 0.2, 3.4, 0.1], pen: 1 },
  { at: 0.92, panels: [['blood', [0.5, 0.37, 4, 0.08], ['#fff', '#4a0408', '#000']], ['night', [0.42, 0.08, 2.9, 0], ['#fff', '#33333a', '#000']], ['gold', [-0.36, 0.2, 3.4, 0.1], null]] },
  { at: 1.18, pal: 'day', q: [0.14, 0, 1.3, 0.14], bones: ['#fff', '#c4101a', '#000'], blot: '#c4101a' },
  { at: 1.34, pal: 'pen', q: [0.36, 0.06, 1.75, -0.1], pen: 1, bones: ['#f4efe2', '#8a8578', '#111'], star: ['#d4101a', 0.16, 0.07] },
  { at: 1.5, pal: 'red', q: [0.62, 0.02, 2.5, 0.5], bones: ['#fff', '#000', '#000'], chips: '#fff' },
  { at: 1.65, pal: 'last', q: [0.12, 0, 1.12, 0], pen: 1, bones: ['#fff', '#a30d16', '#000'], blot: '#a30d16' },
];
const GOD_HIT = [0.6, 0.06]; /* where the knuckles stop: half screen heights from the middle, up is plus */
const GOD_KEY = [6, 1988655173]; /* only a fingerprint of the word is kept */
const godPrint = w => { let h = 2166136261; for (let r = 0; r < 4000; r++) for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i) ^ r, 16777619); return h >>> 0; };
let godTyped = '';
function godListen(e) {
  if (e.repeat || !/^Key[A-Z]$/.test(e.code)) return;
  if (!game || game.trailer || game.menu || game.watch || game.god || game.mode === 'story' || game.phase !== PHASE.FIGHT || trainOpen || !e.getModifierState('CapsLock')) { godTyped = ''; return; }
  godTyped = (godTyped + e.code[3]).slice(-GOD_KEY[0]);
  if (godTyped.length === GOD_KEY[0] && godPrint(godTyped) === GOD_KEY[1]) { godTyped = ''; startGod(game.me); }
}

/* ---- WebGL, set up once ---- */
let godGL = null;
const godHex = h => { h = h.length < 5 ? h.replace(/\w/g, '$&$&') : h; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
function godSetup() {
  if (godGL) return godGL;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return godGL = { bad: true };
  const make = (fs, vs = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }') => {
    const p = gl.createProgram(), U = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    ['a', 'b', 'r', 'e'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    return { p, U };
  };
  const tex = (unit, wrap) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
  };
  try {
    const P = { hole: make(GOD_HOLE), titan: make(GOD_TITAN), glass: make(GOD_GLASS, GOD_GLASS_V), tape: make(GOD_TAPE) };
    /* all four were started first, so the browser can build them side by side */
    for (const { p, U } of Object.values(P)) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' '));
      for (const n of ['R', 'T', 'U', 'V', 'X', 'Y', 'C', 'Q', 'INK', 'N', 'S', 'K', 'HA', 'HW', 'G']) U[n] = gl.getUniformLocation(p, n);
    }
    const full = gl.createBuffer(), bits = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, full);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    /* the table of random numbers. Red holds what green holds one layer further on */
    const rnd = mulberry32(77), px = new Uint8Array(256 * 256 * 4), at = (x, y) => ((y & 255) * 256 + (x & 255)) * 4;
    for (let i = 0; i < px.length; i += 4) px[i + 1] = rnd() * 256;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) px[at(x, y)] = px[at(x + 37, y + 239) + 1];
    tex(1, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    /* 0: the match, 2: the picture that breaks, 3: the old computer's screen */
    for (const n of [2, 3, 0]) { tex(n, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
    godGL = { cv, gl, P, full, bits, rows: 620 };
    cv.addEventListener('webglcontextlost', () => { godGL = { bad: true }; });
  } catch (e) { console.error('[Brawlz]', e); godGL = { bad: true }; }
  return godGL;
}
/* while the fighters walk in: everything is built and drawn once, very small, so nothing stutters later */
function godWarm() {
  if (godGL) return;
  const G = godSetup();
  if (G.bad) return;
  const c = document.createElement('canvas').getContext('2d'), rows = G.rows;
  G.rows = 8; for (const n of ['hole', 'titan', 'tape']) godShot(c, 1, n, 1, { U: 0.5, X: 0.5 });
  godGlass(c, view.w / view.h, 0.1, 9, 8); /* also cuts the glass */
  G.rows = rows;
}
/* a canvas goes to the graphics chip, 2048 pixels wide at most */
function godLoad(unit, src) {
  const { gl } = godGL, k = Math.min(1, 2048 / src.width); let s = src;
  if (k < 1) { s = document.createElement('canvas'); s.width = 2048; s.height = src.height * k; s.getContext('2d').drawImage(src, 0, 0, s.width, s.height); }
  gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
}
function godSize(rows, hw) {
  const { cv, gl } = godGL, w = Math.round(rows * hw);
  if (cv.height !== rows || cv.width !== w) { cv.width = w; cv.height = rows; }
  gl.viewport(0, 0, w, rows);
  return w;
}
/* one picture: name of the program and its dials. box: only the part between these two x is needed */
function godShot(c, hw, name, t, d) {
  const G = godGL;
  if (!G || G.bad) {
    const q = c.createRadialGradient(0, 0, 0, 0, 0, hw * 1.1), k = d.K;
    q.addColorStop(0, k ? k[0] : '#ffcf6a'); q.addColorStop(0.35, k ? k[0] : '#6a2a8c'); q.addColorStop(1, k ? k[0] : '#05020c'); c.fillStyle = q; c.fillRect(-hw, -1, hw * 2, 2);
    if (k) godRays(c, 0.46, -0.06, k[1], d.INK);
    return;
  }
  const { gl, cv } = G, { p, U } = G.P[name], rows = Math.round(d.rows || G.rows), w = godSize(rows, hw);
  gl.useProgram(p);
  gl.uniform2f(U.R, w, rows); gl.uniform1f(U.T, t); gl.uniform1i(U.N, 1); gl.uniform1i(U.S, d.S || 0);
  for (const k of ['U', 'V', 'X', 'Y', 'INK']) gl.uniform1f(U[k], d[k] || 0);
  gl.uniform2f(U.C, ...(d.C || [0, 0])); gl.uniform4f(U.Q, ...(d.Q || [0, 0, 1, 0]));
  if (d.K) { gl.uniform3fv(U.K, d.K.flatMap(godHex)); gl.uniform1f(U.HA, d.pen || 0); }
  if (d.G) gl.uniform2f(U.G, ...d.G);
  if (d.box) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, (d.box[0] / hw + 1) / 2 * w | 0), 0, Math.ceil((d.box[1] - d.box[0]) / hw / 2 * w) + 1, rows); }
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  c.drawImage(cv, -hw, -1, hw * 2, 2);
}

/* ---- the glass. A real break: cracks run out from the blow and fork on the way, others go round it ---- */
const godHole = hw => [Math.min(GOD_HIT[0] - 0.14, hw * 0.7), GOD_HIT[1]];
function godPieces(hw, fine) {
  const rnd = mulberry32(5), [X, Y] = godHole(hw), out = [], N = fine ? 13 : 8, top = fine ? 4 : 2;
  const ring = fine ? [0, 0.045, 0.1, 0.17, 0.26, 0.37, 0.5, 0.66, 0.85, 1.08, 1.36, 1.7, 2.1, 2.6, 3.2, 4] : [0, 0.14, 0.34, 0.65, 1.1, 1.7, 2.5, 4];
  let an = Array.from({ length: N }, (_, i) => (i + (rnd() - 0.5) * 0.75) / N * TAU);
  for (let n = 1; n < top; n *= 2) an = an.flatMap((a, i) => [a, mix(a, i + 1 < an.length ? an[i + 1] : an[0] + TAU, 0.3 + rnd() * 0.4)]);
  const A = an.length, step = r => (fine ? r < 4 ? 4 : r < 8 ? 2 : 1 : r < 3 ? 2 : 1), V = ring.map((d, r) => an.map(a => { const u = a + (rnd() - 0.5) * 2.6 / A, v = d * (1 + (rnd() - 0.5) * 0.3); return [X + Math.cos(u) * v, Y + Math.sin(u) * v]; }));
  const add = p => {
    if (p.every(q => q[0] < -hw) || p.every(q => q[0] > hw) || p.every(q => q[1] < -1) || p.every(q => q[1] > 1)) return;
    out.push({ p, m: [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length), r: [rnd(), rnd(), rnd(), rnd()] });
  };
  for (let r = 0; r + 1 < ring.length; r++) for (let i = 0, s = step(r); i < A; i += s) {
    const j = (i + s) % A, o = step(r + 1), far = [];
    for (let k = i + s; k >= i; k -= o) far.push(V[r + 1][k % A]);
    if (!r) { add([[X, Y], ...far]); continue; }
    const p = [V[r][i], V[r][j], ...far];
    if (p.length === 4 && rnd() < 0.42) { const k = rnd() < 0.5 ? 0 : 1; add([p[k], p[k + 1], p[k + 2]]); add([p[k + 2], p[(k + 3) % 4], p[k]]); } else add(p);
  }
  return out;
}
/* u: seconds since it broke (0: still whole), reach: how far the cracks have run */
function godGlass(c, hw, u, reach, rows) {
  const G = godGL, { gl, cv } = G, { p, U } = G.P.glass;
  gl.bindBuffer(gl.ARRAY_BUFFER, G.bits);
  if (G.cut !== hw) {
    G.cut = hw; const v = [], rnd = mulberry32(3), [X, Y] = godHole(hw), L = godPieces(hw, true); G.pieces = L.length;
    for (const { p: q, m, r } of L) q.forEach((a, i) => { const b = q[(i + 1) % q.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = Math.abs((b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0])) / len; v.push(...a, ...m, ...r, 0, ...b, ...m, ...r, 0, ...m, ...m, ...r, e); });
    G.n = v.length / 9;
    /* splinters */
    for (let i = 0; i < 260; i++) { const a = rnd() * TAU, d = rnd() * rnd() * 1.3, m = [X + Math.cos(a) * d, Y + Math.sin(a) * d], r = [rnd(), rnd(), rnd(), rnd()], s = 0.003 + rnd() * 0.009; for (let k = 0; k < 3; k++) v.push(m[0] + (rnd() - 0.5) * s * 2, m[1] + (rnd() - 0.5) * s * 2, ...m, ...r, 1); }
    G.all = v.length / 9; gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  }
  godSize(rows, hw); gl.useProgram(p);
  [[2, 0], [2, 8], [4, 16], [1, 32]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at); });
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform1i(U.S, 2); gl.uniform2f(U.C, ...godHole(hw)); gl.uniform1f(U.HW, hw); gl.uniform1f(U.U, u); gl.uniform1f(U.X, reach); gl.uniform1f(U.Y, 0);
  gl.drawArrays(gl.TRIANGLES, 0, G.n);
  if (u > 0) { gl.uniform1f(U.Y, 1); gl.drawArrays(gl.TRIANGLES, G.n, G.all - G.n); }
  gl.disable(gl.DEPTH_TEST); for (const i of [1, 2, 3]) gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER, G.full); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  c.drawImage(cv, -hw, -1, hw * 2, 2);
}
/* the same without WebGL: fewer and flatter pieces */
function godFlatGlass(c, D, hw, u, reach) {
  const L = D.bits || (D.bits = godPieces(hw, false)), [X, Y] = godHole(hw);
  if (!u) c.drawImage(D.pic, -hw, -1, hw * 2, 2);
  for (const { p, m, r } of L) {
    const dx = m[0] - X, dy = m[1] - Y, d = Math.hypot(dx, dy), t = Math.max(0, u - d * 0.07), z = 1 - (0.3 + r[2]) * t * 0.6 - 0.2 * t * t;
    if (z < 0.08 || (!u && d > reach)) continue;
    c.save(); c.translate((m[0] + dx / (d + 0.02) * (0.2 + r[1] * 0.8) * t) / z, -(m[1] + dy / (d + 0.02) * (0.2 + r[1] * 0.8) * t - 0.95 * t * t) / z);
    c.rotate((r[0] - 0.5) * 5 * t); c.scale(Math.cos(t * r[3] * 5) / z, 1 / z); c.translate(-m[0], m[1]);
    c.beginPath(); for (const q of p) c.lineTo(q[0], -q[1]); c.closePath();
    if (u) { c.save(); c.clip(); c.drawImage(D.pic, -hw, -1, hw * 2, 2); c.restore(); }
    c.strokeStyle = 'rgba(220,240,255,0.85)'; c.lineWidth = 0.004; c.stroke(); c.restore();
  }
}

/* late: milliseconds the other screen is already into it */
function startGod(who, late = 0) {
  const got = performance.now(), g = game;
  if (!g || g.god || g.trailer || g.menu || g.mode === 'story' || g.players.length !== 2) return;
  const G = godSetup(), A = g.players[who], o = g.players[1 - who], B = makePlayer(o.idx, o.c);
  B.look = o.look; B.osk = o.osk; B.wsk = o.wsk; B.drunk = o.drunk; B.f = -1; B.x = B.rx = 0; B.y = B.ry = 0;
  const D = { t: 0, who, B, cue: 0, last: 0, at: [(view.ox + A.rx * view.scale) / view.w, 1 - (view.oy + (A.ry - 78) * view.scale) / view.h] };
  if (!G.bad) godLoad(0, canvas);
  godStick(document.createElement('canvas').getContext('2d'), D, 0, 0, 1, 0); /* drawn now, not in the middle of it */
  D.t0 = late ? got - late : performance.now(); g.god = D;
  document.body.classList.add('god');
  fx.shake = 0; fx.slow = 0;
  Music.hush(true);
}
/* every sim step while it plays: the fight stands still, and the other screen is told until it has surely heard */
function godTick(g) {
  if (g.mode !== 'host' && g.mode !== 'client') return;
  const m = { t: 'god', p: g.god.who, s: Math.round(performance.now() - g.god.t0) };
  netSend(m);
  if ((g.god.told = (g.god.told | 0) + 1) % 6 === 1) fansTell(m);
}

/* ---- sounds. [second, what]. Cues rather than timers, so leaving early also ends the noise ---- */
const GOD_CUES = [
  [0, () => { Sound.tone(220, 30, 1.2, 'sine', 0.5); Sound.noise(0.5, 900, 90, 0.8, 0.3); }],
  [0.4, () => { Sound.tone(40, 150, 1.6, 'sawtooth', 0.14); Sound.noise(1.6, 90, 1000, 1, 0.26); }],
  [GOD.warp, () => { Sound.noise(0.95, 250, 1300, 1.2, 0.4); Sound.tone(70, 420, 0.9, 'triangle', 0.2); }],
  [GOD.titan, () => { Sound.tone(55, 41, 2, 'sawtooth', 0.22); Sound.tone(82, 62, 2, 'triangle', 0.22); Sound.tone(36, 30, 2.2, 'sine', 0.6); }],
  [3.9, () => { for (const f of [110, 165, 220, 330, 440]) Sound.tone(f, f, 1.1, 'triangle', 0.11); Sound.noise(0.8, 700, 200, 0.8, 0.2); }],
  /* the arm goes back like a great door, then the power builds. Nothing at all in the last half second */
  [GOD.wind, () => { Sound.tone(52, 34, 2, 'sawtooth', 0.2); Sound.noise(2, 90, 260, 2, 0.4); }],
  ...[0.25, 0.7, 1.1, 1.5].map((s, i) => [GOD.wind + s, () => { Sound.noise(0.28, 260 + i * 40, 150, 7, 0.7); Sound.tone(74 + i * 8, 60, 0.3, 'sawtooth', 0.1); }]),
  [GOD.strain, () => { Sound.tone(50, 190, 0.85, 'sawtooth', 0.16); Sound.tone(75, 290, 0.85, 'triangle', 0.16); Sound.noise(0.85, 150, 1200, 1.4, 0.16); }],
  ...[0, 0.42].map(s => [GOD.strain + s, () => { Sound.tone(62, 38, 0.2, 'sine', 0.8); }]),
  [GOD.go, () => { Sound.noise(0.26, 200, 1500, 1.2, 0.6); Sound.tone(70, 420, 0.25, 'sawtooth', 0.15); }],
  [GOD.hit, () => { Sound.tone(150, 22, 1.5, 'sine', 0.95); Sound.noise(0.6, 1100, 50, 0.6, 0.8); gpRumble(700, 1, 1); }],
  /* every still has a hit of its own */
  ...GOD_INK.slice(1).map((s, i) => [GOD.hit + s.at, () => { Sound.noise(0.09, 1500 - i % 3 * 350, 400, 2, 0.45); Sound.tone(i % 2 ? 320 : 110, 40, 0.14, i % 2 ? 'square' : 'sine', i % 2 ? 0.1 : 0.6); }]),
  ...[0, 0.18, 0.36].map((s, i) => [GOD.crack + s, () => { Sound.noise(0.06 + i * 0.03, 5200, 2600, 1.5, 0.5); Sound.noise(0.16, 2400, 900, 4, 0.3); Sound.tone(1150 - i * 130, 700, 0.07, 'triangle', 0.14); }]),
  [GOD.glass, () => { Sound.noise(0.5, 6500, 2400, 0.7, 0.9); Sound.noise(1.1, 4200, 1800, 1.2, 0.4); Sound.tone(120, 30, 0.6, 'sine', 0.7); for (let i = 0; i < 6; i++) Sound.tone(1350 - i * 117, 1300 - i * 120, 0.3 + i * 0.08, 'triangle', 0.07); gpRumble(500, 1, 0.6); }],
  /* pieces land, fewer and fewer */
  ...Array.from({ length: 17 }, (_, i) => [GOD.glass + 0.15 + 2 * Math.pow(i / 16, 1.25), () => { const f = 900 + i * 397 % 480; Sound.tone(f, f * 0.98, 0.13, 'sine', 0.13 * (1 - i / 22)); Sound.noise(0.05, 5000 + i * 733 % 2500, 4000, 3, 0.3 * (1 - i / 20)); }]),
  [GOD.on, () => { Sound.noise(0.05, 300, 120, 1, 0.8); Sound.tone(58, 50, 0.6, 'sawtooth', 0.14); Sound.tone(300, 1200, 0.35, 'sine', 0.04); }],
  [GOD.text, () => { Sound.tone(880, 880, 0.14, 'square', 0.07); }],
  ...Array.from({ length: 9 }, (_, i) => [GOD.text + 0.2 + i * 0.055, () => { Sound.tone(520, 500, 0.02, 'square', 0.045); }]),
  ...Array.from({ length: 6 }, (_, i) => [GOD.text + 0.85 + i * 0.25, () => { Sound.noise(0.05, 700 + i * 613 % 500, 500, 5, 0.4); Sound.noise(0.1, 240, 200, 5, 0.4); }]),
  [GOD.tape, () => { Sound.noise(0.06, 500, 160, 1, 0.9); Sound.tone(130, 60, 0.12, 'square', 0.12); Sound.noise(0.9, 3000, 2600, 0.5, 0.14); Sound.tone(48, 66, 0.6, 'sawtooth', 0.08); }],
].sort((a, b) => a[0] - b[0]);

/* ---- the opponent: still a stickman, folded round the fist. [x, y] of every joint, hips at (0, -52), facing left ---- */
const GOD_FOLD = { hip: [-16, -56], sh: [-9, -95], hd: [14, -110], me: [12, -84], mh: [34, -88], oe: [10, -100], oh: [30, -113], kf: [8, -40], ff: [34, -34], kb: [5, -50], fb: [31, -56] };
function godPose(B) {
  const o = computePose(B, 0);
  for (const j in GOD_FOLD) o[j] = { x: GOD_FOLD[j][0], y: GOD_FOLD[j][1] };
  o.lean = 0.7; o.ht = 0.5;
  return o;
}
/* x, y: where his belly is. size: his height in half screens. He is drawn once and kept: his glow is slow to draw */
function godStick(c, D, x, y, size, rot) {
  if (!D.man) {
    const cv = D.man = document.createElement('canvas'), k = Math.min(4, Math.max(1.5, canvas.height / 260)), m = cv.getContext('2d');
    cv.width = 300 * k; cv.height = 260 * k; m.scale(k, k); m.translate(150, 190);
    /* a thin light edge keeps dark ink readable against the sky */
    m.shadowColor = 'rgba(255,214,140,0.95)'; m.shadowBlur = 14; drawFighter(m, D.B, 400, 0, 0, 1);
  }
  c.save(); c.translate(x, -y); c.rotate(rot); c.scale(size / 125, size / 125); c.drawImage(D.man, -150, -120, 300, 260); c.restore();
}
/* the X-ray: a pale body with every bone in it */
function godBones(c, D, x, y, size, rot, bone, flesh, gap) {
  const P = godPose(D.B), rnd = mulberry32(9);
  c.save(); c.translate(x, -y); c.rotate(rot); c.scale(size / 125, size / 125); c.translate(0, 70); c.scale(-1, 1);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const path = (pts, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); };
  const arms = [[P.sh, P.oe, P.oh], [P.sh, P.me, P.mh]], legs = [[P.hip, P.kb, P.fb], [P.hip, P.kf, P.ff]];
  for (const [col, g] of [[gap, 3], [flesh, 0]]) {
    for (const l of arms) path(l, col, 9 + g);
    for (const l of legs) path(l, col, 11 + g);
    path([P.hip, P.sh], col, 25 + g); path([P.sh, P.hd], col, 9 + g);
    c.fillStyle = col; c.beginPath(); c.arc(P.hd.x, P.hd.y, 14.5 + g / 2, 0, TAU); c.fill();
  }
  /* a long bone: two knobs at each end, and a break in the middle where it is snapped */
  const long = (a, b, w, snap) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y), an = Math.atan2(b.y - a.y, b.x - a.x);
    c.save(); c.translate(a.x, a.y); c.rotate(an); c.fillStyle = c.strokeStyle = bone; c.lineWidth = w;
    c.beginPath();
    if (snap) { c.moveTo(3, 0); c.lineTo(L * 0.44, -1.6); c.moveTo(L * 0.6, 2); c.lineTo(L - 3, 0); } else { c.moveTo(3, 0); c.lineTo(L - 3, 0); }
    c.stroke();
    for (const ex of [2.4, L - 2.4]) for (const s of [-1, 1]) { c.beginPath(); c.arc(ex, s * w * 0.52, w * 0.66, 0, TAU); c.fill(); }
    if (snap) for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(L * (0.46 + rnd() * 0.12), (rnd() - 0.5) * 13, 0.5 + rnd() * 0.7, 0, TAU); c.fill(); }
    c.restore();
  };
  arms.forEach((l, i) => { long(l[0], l[1], 2.3); long(l[1], l[2], 2, i === 1); });
  legs.forEach((l, i) => { long(l[0], l[1], 3, i === 1); long(l[1], l[2], 2.5); });
  for (const l of [...arms, ...legs]) { const a = Math.atan2(l[2].y - l[1].y, l[2].x - l[1].x); for (let i = -2; i < 3; i++) path([l[2], { x: l[2].x + Math.cos(a + i * 0.3) * 6.5, y: l[2].y + Math.sin(a + i * 0.3) * 6.5 }], bone, 0.95); }
  /* spine, ribs and pelvis, in the line of the body */
  c.save(); c.translate(P.hip.x, P.hip.y); c.rotate(Math.atan2(P.sh.y - P.hip.y, P.sh.x - P.hip.x) + Math.PI / 2);
  const L = Math.hypot(P.sh.x - P.hip.x, P.sh.y - P.hip.y); c.strokeStyle = c.fillStyle = bone;
  for (let i = 0; i < 10; i++) { const v = i / 9, bx = -5 * Math.sin(v * Math.PI); c.save(); c.translate(bx, -L * v); c.rotate((0.5 - v) * 0.6); c.fillRect(-2.5, -1.5, 5, 2.9); c.restore(); }
  for (let i = 0; i < 7; i++) {
    const v = 0.42 + i * 0.088, yy = -L * v, w = 10.5 - Math.abs(i - 3) * 0.9, bx = -5 * Math.sin(v * Math.PI);
    for (const s of [-1, 1]) {
      const hurt = s > 0 && i < 5; c.lineWidth = 1.45; c.beginPath(); c.moveTo(bx, yy);
      if (hurt) { c.quadraticCurveTo(bx + w * 0.6, yy - 2.6, bx + w * 0.72, yy + 0.2); c.moveTo(bx + w * 0.98, yy - 1.6 + i % 2 * 3); c.lineTo(bx + w * 0.55, yy + 4.6); }
      else c.bezierCurveTo(bx + s * w * 0.9, yy - 3, bx + s * w * 1.25, yy + 2.5, bx + s * w * 0.4, yy + 4.6);
      c.stroke();
    }
  }
  c.beginPath(); c.moveTo(0, -5); c.bezierCurveTo(-14, -9, -11, 3, -4, 4); c.lineTo(0, 1); c.lineTo(4, 4); c.bezierCurveTo(11, 3, 14, -9, 0, -5); c.fill();
  c.fillStyle = flesh; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 4.6, 0.4, 1.7, 1.3, 0, 0, TAU); c.fill(); }
  c.restore();
  long({ x: P.sh.x - 9, y: P.sh.y + 1 }, { x: P.sh.x + 9, y: P.sh.y - 1 }, 1.5);
  /* skull, mouth wide open, looking at the fist */
  c.save(); c.translate(P.hd.x, P.hd.y); c.rotate(0.35); c.fillStyle = bone;
  c.beginPath(); c.ellipse(-1, -2.5, 11, 9.8, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(-2, 2); c.lineTo(10, 0); c.lineTo(10.6, 6.2); c.lineTo(1, 7); c.closePath(); c.fill();
  c.save(); c.translate(-1, 6); c.rotate(0.42); c.beginPath(); c.moveTo(-1.5, -2); c.lineTo(1.6, 3.4); c.lineTo(10.4, 3); c.lineTo(10.8, 6.3); c.lineTo(0, 7.2); c.lineTo(-4.6, -1); c.closePath(); c.fill(); c.restore();
  c.fillStyle = gap;
  c.beginPath(); c.ellipse(4.2, -1.8, 3, 3.3, 0.2, 0, TAU); c.fill(); c.beginPath(); c.ellipse(9.4, -1.2, 1.3, 2.6, 0.1, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(7.4, 1.2); c.lineTo(8.9, 3.6); c.lineTo(6.6, 3.5); c.closePath(); c.fill();
  c.strokeStyle = gap; c.lineWidth = 0.7; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(3 + i * 1.7, 4.8); c.lineTo(3 + i * 1.7, 7); c.stroke(); }
  c.lineWidth = 0.9; c.beginPath(); c.moveTo(-3, -12); c.lineTo(-1, -8); c.lineTo(-4, -6); c.lineTo(-1.5, -2.5); c.moveTo(-1, -8); c.lineTo(2, -7); c.stroke();
  c.restore(); c.restore();
}
/* ---- ink. Everything here is in half screen heights, down is plus ---- */
function godRays(c, x, y, col, seed) {
  const rnd = mulberry32(seed * 31 + 7);
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 46; i++) { const a = rnd() * TAU, w = 0.006 + rnd() * 0.035, r = 0.55 + rnd() * 0.7; c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(a - w) * 5, y + Math.sin(a - w) * 5); c.lineTo(x + Math.cos(a + w) * 5, y + Math.sin(a + w) * 5); }
  c.fill();
}
function godStar(c, x, y, col, far, near) {
  const rnd = mulberry32(21);
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 34; i++) { const a = (i + rnd() * 0.5) / 34 * TAU, r = i % 2 ? near * (0.8 + rnd() * 0.4) : far * (0.55 + rnd() * 0.9); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  c.closePath(); c.fill();
}
/* drops of ink thrown away from the fist */
function godBlot(c, x, y, col) {
  const rnd = mulberry32(33);
  c.fillStyle = col;
  for (let i = 0; i < 46; i++) {
    const a = (rnd() - 0.5) * 2.5, d = 0.22 + rnd() * rnd() * 1.1, s = 0.005 + rnd() * rnd() * 0.034;
    c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); c.rotate(a);
    c.beginPath(); c.ellipse(0, 0, s * (1 + d * 1.5), s, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(0, -s * 0.8); c.lineTo(-s * (3 + d * 6), 0); c.lineTo(0, s * 0.8); c.fill(); c.restore();
  }
}
function godChips(c, x, y, col) {
  const rnd = mulberry32(12);
  c.fillStyle = col;
  for (let i = 0; i < 26; i++) { const a = rnd() * TAU, d = 0.12 + rnd() * 0.34, s = 0.004 + rnd() * 0.011; c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); c.rotate(rnd() * 6); c.beginPath(); c.moveTo(-s, -s * 0.5); c.lineTo(s * 1.4, -s * 0.2); c.lineTo(s * 0.3, s * 0.8); c.fill(); c.restore(); }
}
/* one still. It is drawn once and kept */
function godStill(D, i, hw) {
  const cv = D.cel || (D.cel = document.createElement('canvas')), h = Math.min(1200, canvas.height), w = Math.round(h * hw), s = GOD_INK[i], K = GOD_HIT, X = K[0] + 0.06;
  if (D.celAt === i && cv.width === w && cv.height === h) return cv;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'), rows = Math.min(h, (godGL.rows || 620) * 1.45);
  D.celAt = i; c.setTransform(h / 2, 0, 0, h / 2, w / 2, h / 2);
  const art = (pal, q, bones, o, box) => {
    godShot(c, hw, 'titan', GOD.hit, { U: 1, V: 1, X: 1, INK: i + 1, C: K, Q: q, K: GOD_PAL[pal], pen: o.pen, rows, box });
    c.save(); c.scale(q[2], q[2]); c.rotate(q[3]); c.translate(-q[0], q[1]);
    if (o.rays) godRays(c, X, -K[1], o.rays, i);
    if (o.star) godStar(c, K[0] - 0.04, -K[1], ...o.star);
    if (o.blot) godBlot(c, X, -K[1], o.blot);
    if (bones) godBones(c, D, X, K[1], 1, -0.05, ...bones);
    if (o.chips) godChips(c, X + 0.12, -K[1], o.chips);
    c.restore();
  };
  if (s.panels) {
    /* three pictures side by side, cut on the slant like a comic page */
    c.fillStyle = '#000'; c.fillRect(-hw, -1, hw * 2, 2);
    s.panels.forEach(([pal, q, bones], n) => {
      const W = hw * 2 / 3, x = -hw + n * W, k = 0.16, l = n ? x + 0.02 : x - 1, r = n < 2 ? x + W - 0.02 : x + W + 1, mid = x + W / 2;
      c.save(); c.beginPath(); c.moveTo(l + k, -1); c.lineTo(r + k, -1); c.lineTo(r - k, 1); c.lineTo(l - k, 1); c.closePath(); c.clip();
      c.translate(mid, 0); /* each crop sits in the middle of its strip */ art(pal, q, bones, {}, [-W / 2 - k - 0.05, W / 2 + k + 0.05]); c.restore();
    });
  } else art(s.pal, s.q, s.bones, s);
  return cv;
}

/* ---- the old computer. Its letters are five dots wide and seven high, one number per column ---- */
const GOD_FONT = {};
'A7E1111117E B7F49494936 C3E41414122 D7F4141221C E7F49494941 F7F09090901 G3E4149497A H7F0808087F I00417F4100 J2040413F01 K7F08142241 L7F40404040 M7F020C027F N7F0408107F O3E4141413E P7F09090906 Q3E4151215E R7F09192946 S4649494931 T01017F0101 U3F4040403F V1F2040201F W3F4038403F X6314081463 Y0708700807 Z6151494543 03E5149453E 100427F4000 24261514946 32141454B31 41814127F10 52745454539 63C4A494930 70171090503 83649494936 90649493129 .0060600000 ,0050300000 :0036360000 -0808080808 #7F7F7F7F7F >7F3E1C0800'
  .split(' ').forEach(g => { GOD_FONT[g[0]] = [1, 3, 5, 7, 9].map(i => parseInt(g.slice(i, i + 2), 16)); });
function godType(c, txt, x, y, s = 1) {
  for (const ch of txt) { (GOD_FONT[ch] || []).forEach((b, i) => { for (let j = 0; j < 7; j++) if (b >> j & 1) c.fillRect(x + i * s, y + j * s, s, s); }); x += 6 * s; }
}
/* [second, text] */
const GOD_BOOT = [
  [0.2, 'MEMORY'], [0.85, 'SAND ......... OK'], [1.05, 'LIONS ........ HUNGRY'], [1.25, 'CROWD ........ LOUD'], [1.45, 'SCREEN ....... BROKEN'], [1.8, 'SCREEN ....... FIXED IT'],
];
function godPage(D, t, hw) {
  const w = Math.round(Math.max(240, 150 * hw)), h = Math.round(w / hw), P = D.page || (D.page = document.createElement('canvas'));
  if (P.width !== w || P.height !== h) { P.width = w; P.height = h; }
  const c = P.getContext('2d'), x = Math.max(16, (w - 210) / 2 | 0), y = (h - 126) / 2 | 0, s = t - GOD.text;
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  if (t < GOD.tape) {
    if (s < 0) return P;
    c.fillStyle = '#ffb545'; godType(c, 'BRAWLZ', x, y, 3); c.fillStyle = '#b87420'; godType(c, 'ARENA COMPUTER', x + 118, y + 14);
    c.fillStyle = '#ffb545';
    GOD_BOOT.forEach(([at, txt], i) => {
      if (s < at) return;
      const row = Math.min(i, 4), yy = y + 34 + row * 11;
      if (i === 5) { c.fillStyle = '#000'; c.fillRect(x, yy, 200, 8); c.fillStyle = '#ffb545'; }
      godType(c, i ? txt : 'MEMORY ....... ' + Math.min(640, Math.ceil(part01(s, at, at + 0.5) * 10) * 64) + 'K' + (s > at + 0.5 ? ' OK' : ''), x, yy);
    });
    if (s > 1.95) { godType(c, 'LOADING', x, y + 95); godType(c, '#'.repeat(Math.ceil(part01(s, 1.95, 2.45) * 20)), x + 48, y + 95); }
    if (s > 0.6) { c.fillStyle = '#b87420'; godType(c, 'STAY THERE. BACK IN A MOMENT.', x, y + 113); }
    if (s % 0.5 < 0.25) { c.fillStyle = '#ffb545'; c.fillRect(x + (s > 1.95 ? 170 : 0), s > 1.95 ? y + 95 : y + 34 + 11 * GOD_BOOT.filter((b, i) => i < 5 && s >= b[0]).length, 5, 7); }
  } else { c.fillStyle = '#0b1c5c'; c.fillRect(0, 0, w, h); godTapeMark(c, w); }
  return P;
}
function godTapeMark(c, w) { c.fillStyle = '#e8f0ff'; godType(c, 'PLAY >', w - 88, 16, 2); } /* top right, where the menu is empty */
function godTube(c, D, t, hw) {
  const P = godPage(D, t, hw), on = part01(t, GOD.on, GOD.on + 0.45), tape = part01(t, GOD.tape - 0.12, GOD.tape + 0.1), roll = t > GOD.tape && t < GOD.tape + 0.35 ? 1 - part01(t, GOD.tape, GOD.tape + 0.35) : 0;
  if (on <= 0) return;
  if (godGL && !godGL.bad) { godLoad(3, P); godShot(c, hw, 'tape', t, { S: 3, U: on, V: tape, X: roll, Y: 0.4 + tape * 2.4, G: [P.width, P.height], rows: Math.min(canvas.height, 900) }); return; }
  const k = Math.max(0.006, ease01(part01(on, 0.45, 1))), v = ease01(part01(on, 0, 0.4));
  c.imageSmoothingEnabled = false; c.drawImage(P, -hw * v, -k, hw * 2 * v, k * 2); c.imageSmoothingEnabled = true;
  if (on < 1) { c.fillStyle = `rgba(160,190,210,${1 - on})`; c.fillRect(-hw * v, -k, hw * 2 * v, k * 2); }
  c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = -1; y < 1; y += 2 / P.height) c.fillRect(-hw, y, hw * 2, 0.8 / P.height);
}

/* the last part plays over the real menu: it rolls in behind the snow of a worn tape. The fight, and the room online, are over.
 * The room is closed here as it always was, so nobody is left in half a match */
const GOD_ROLL = [[0, 100, 100], [0.2, 72, -24], [0.62, 46, -9], [0.92, 14, -3], [1.1, 3, 0], [1.25, 0, 0]]; /* from second, top of the picture in percent: from, to */
function endGod(late) {
  const cv = document.createElement('canvas'), app = $('app'), hw = view.w / view.h, w = cv.width = Math.round(Math.max(240, 150 * hw)), h = cv.height = Math.round(w / hw), c = cv.getContext('2d'), img = c.createImageData(w, h), px = new Uint32Array(img.data.buffer);
  const len = GOD.end - GOD.home, t0 = performance.now() - Math.min(late, 0.2) * 1000;
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9999;pointer-events:none;image-rendering:pixelated';
  const snow = document.createElement('canvas'), n = snow.getContext('2d'); snow.width = w; snow.height = h;
  /* red one way, blue the other */
  const run = document.createElement('div');
  run.innerHTML = '<svg width="0" height="0" style="position:absolute"><filter id="godRun" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="a"/><feOffset in="a" dx="-5" result="a"/><feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="b"/><feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="d"/><feOffset in="d" dx="5" result="d"/><feBlend in="a" in2="b" mode="screen" result="e"/><feBlend in="e" in2="d" mode="screen"/></filter></svg>';
  const off = run.querySelectorAll('feOffset');
  let last = 0, slow = 0, shown1 = 0;
  const done = () => { app.style.transform = app.style.filter = ''; cv.remove(); run.remove(); };
  const draw = () => {
    const now = performance.now(), t = (now - t0) / 1000;
    if (t >= len || (last && curScreen !== 'home')) { done(); return; }
    if (last && t > 0.4 && now - last > 24) slow++;
    const k = GOD_ROLL.filter(a => t >= a[0]).pop(), nx = GOD_ROLL[GOD_ROLL.indexOf(k) + 1] || [len], top = mix(k[1], k[2], ease01(part01(t, k[0], nx[0]))), bad = 1 - ease01(part01(t, 0.9, len)), tick = t * 24 | 0;
    if (tick !== shown1 || !last) {
      shown1 = tick; const r = mulberry32(tick + 3);
      for (let y = 0; y < h; y++) {
        const v = y / h, out = v * 100 < top || v * 100 > 100 + top, b = Math.max(0, 1 - Math.abs(v - ((1.15 - t * 0.55) % 1 + 1) % 1) / 0.1) + Math.max(0, 1 - Math.abs(v - ((0.5 - t * 0.9) % 1 + 1) % 1) / 0.045), line = r(), a = out ? 1 : line < b * 1.2 ? 0.8 * bad : 0.1 * bad;
        for (let x = 0, run1 = 0; x < w; x++) { if (!(run1-- > 0)) { run1 = out ? 0 : r() * 5; } const g = r(), q = out ? 14 + g * g * 120 : g * g * 235; px[y * w + x] = ((a * 255 * (out || g > 0.45 ? 1 : 0.35)) << 24 | (q + 8) << 16 | q << 8 | q) >>> 0; }
      }
      n.putImageData(img, 0, 0);
    }
    c.clearRect(0, 0, w, h); c.drawImage(snow, 0, 0);
    c.fillStyle = `rgba(0,0,10,${0.28 * bad})`; for (let y = 0; y < h; y += 2) c.fillRect(0, y, w, 1);
    if (t < len - 0.45) godTapeMark(c, w);
    const tear = bad > 0.05 && mulberry32(tick)() < 0.3 ? (mulberry32(tick + 9)() - 0.5) * 14 * bad : 0;
    app.style.transform = `translate(${tear.toFixed(1)}px,${top.toFixed(2)}%)`;
    off[0].setAttribute('dx', -7 * bad); off[1].setAttribute('dx', 7 * bad); app.style.filter = slow > 4 || bad < 0.08 ? '' : 'url(#godRun)'; /* some browsers are slow at this: then without */
    last = now; requestAnimationFrame(draw);
  };
  document.body.append(run, cv); draw();
  setTimeout(done, len * 1000 + 300); /* also when the browser stops handing out frames: the menu must never stay crooked */
  leaveGame('home');
  Sound.noise(1.6, 3400, 2400, 0.5, 0.16); Sound.tone(62, 88, 0.9, 'sawtooth', 0.05);
}

/* the picture that will break is kept, and handed to the graphics chip while nothing moves */
function godKeep(D) {
  if (D.pic) return;
  const P = D.pic = document.createElement('canvas'); P.width = canvas.width; P.height = canvas.height; P.getContext('2d').drawImage(canvas, 0, 0);
  if (!godGL.bad) godLoad(2, P);
}
/* everything at second t */
function godScene(c, D, t, hw) {
  const E = ease01, q = (a, b) => part01(t, a, b), K = GOD_HIT;
  if (t < GOD.warp) return godShot(c, hw, 'hole', t, { U: q(0.22, GOD.warp), V: t, C: D.at });
  if (t < GOD.titan) return godShot(c, hw, 'titan', t, { Y: 1 - q(GOD.warp, GOD.titan) * 0.98 });
  if (t < GOD.hit) {
    /* slow: the arm goes back, then everything strains, then he stands quite still */
    const back = q(GOD.wind, GOD.strain), X = t < GOD.go ? 0.4 * back + 0.02 * q(GOD.hush, GOD.go) : 0.42 + 0.58 * q(GOD.go, GOD.hit), ten = E(q(GOD.strain - 0.5, GOD.hush)), shiver = t < GOD.hush ? 1 : 0;
    godShot(c, hw, 'titan', t, { U: q(GOD.titan, 4.4), V: E(q(3.7, 4.1)) + ten * 0.45, X, C: [ten, shiver] });
    /* the opponent hangs in front of the god, then drifts to where the fist will be, and shakes */
    const m = E(q(GOD.wind + 0.2, GOD.strain)), bob = Math.sin(t * 2.4) * 0.02 * (1 - m), sh = Math.sin(t * 70) * 0.004 * ten * shiver;
    godStick(c, D, mix(hw * 0.52, K[0] + 0.14, m) + sh, mix(-0.5 + bob, K[1], m), mix(0.34, 0.95, m), mix(0.06, 0, m));
    /* the edges close in while he waits */
    const dim = ten * (1 - q(GOD.go, GOD.hit));
    if (dim > 0) { const g = c.createRadialGradient(0.2, -0.1, 0.5, 0.2, -0.1, Math.max(1.5, hw * 1.05)); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.85 * dim})`); c.fillStyle = g; c.fillRect(-hw * 1.1, -1.1, hw * 2.2, 2.2); }
    const f = 1 - q(GOD.titan, GOD.titan + 0.25); if (f > 0) { c.fillStyle = `rgba(255,244,214,${f})`; c.fillRect(-hw, -1, hw * 2, 2); }
    return;
  }
  if (t < GOD.crack) {
    let i = GOD_INK.length - 1; while (t < GOD.hit + GOD_INK[i].at) i--;
    const z = 1 + (t - GOD.hit - GOD_INK[i].at) * (i === GOD_INK.length - 1 ? 0.06 : 0.3), cel = godStill(D, i, hw);
    c.drawImage(cel, -hw * z, -z, hw * 2 * z, z * 2);
    return;
  }
  if (t < GOD.dark) {
    if (!D.pic) { godScene(c, D, GOD.crack - 0.01, hw); godKeep(D); } /* this screen joined late */
    /* three jolts, each further, and then it goes */
    const s = t - GOD.crack, reach = s < 0.18 ? 0.42 * E(s / 0.07) : s < 0.36 ? mix(0.42, 1.05, E((s - 0.18) / 0.07)) : mix(1.05, 4, E((s - 0.36) / 0.16)), g = Math.max(0, t - GOD.glass), u = g * 0.5 + g * g * 0.17; /* a little slow motion at first */
    c.fillStyle = '#000'; c.fillRect(-hw, -1, hw * 2, 2);
    if (godGL.bad) godFlatGlass(c, D, hw, u, reach); else godGlass(c, hw, u, reach, Math.round(Math.min(canvas.height, godGL.rows * 1.8)));
    return;
  }
  godTube(c, D, t, hw);
}

function drawGod(c, now) {
  const D = game.god, { dpr, w, h } = view, hw = w / h, t = D.t = D.still != null ? D.still : (performance.now() - D.t0) / 1000;
  if (t >= GOD.home) { endGod(t - GOD.home); return; }
  for (; D.still == null && D.cue < GOD_CUES.length && t >= GOD_CUES[D.cue][0]; D.cue++) if (t - GOD_CUES[D.cue][0] < 0.4) GOD_CUES[D.cue][1]();
  /* fewer pixels when a device cannot keep up */
  if (godGL && !godGL.bad && D.still == null) {
    const ms = now - D.last; D.last = now;
    if (t > 0.5 && t < GOD.hit && ms > 0 && ms < 200) D.ms = mix(D.ms || 16.7, Math.min(ms, 40), 0.07); /* one hiccup is not a slow device */
    if (D.ms > 20 && t < GOD.hit && godGL.rows > 360) { godGL.rows = Math.max(360, godGL.rows * 0.88); D.ms = 16.7; }
    (D.log || (D.log = [])).push(ms);
  }
  const jolt = t - GOD.crack, boom = t < GOD.warp ? 0 : t < GOD.titan ? 0.006 : t < GOD.strain ? 0.002 : t < GOD.hush ? 0.002 + 0.006 * part01(t, GOD.strain, GOD.hush) : t < GOD.go ? 0 : t < GOD.hit ? 0.02 * part01(t, GOD.go, GOD.hit) : t < GOD.hit + 1.65 ? 0.012 : jolt > 0 && jolt < 0.54 && jolt % 0.18 < 0.07 ? 0.01 : 0;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height);
  const u = h * dpr / 2; c.setTransform(u, 0, 0, u, w * dpr / 2, u);
  if (boom) { c.scale(1 + boom * 2, 1 + boom * 2); c.translate((Math.random() - 0.5) * boom * 2, (Math.random() - 0.5) * boom * 2); }
  godScene(c, D, t, hw);
  if (t > GOD.crack - 0.1 && t < GOD.crack) godKeep(D);
  c.restore();
}
