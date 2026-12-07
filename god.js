/* A hidden word typed during a fight ends it, and the timeline with it, on every screen.
 * The fight stands still while the scene plays. It runs on the clock, so both players see the same thing. */

/* ---- the pictures: three small shader programs. Everything is computed, there are no image files ---- */
const GOD_LIB = `precision highp float;
uniform vec2 R; uniform float T, U, V, X, Y; uniform vec2 C; uniform vec3 Q; uniform float INK; uniform sampler2D N;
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
/* 2: the flight, then the titan. U: arrival 0..1, V: eyes and halo, X: the punch (0 rest, 0..0.4 wind up, 1 at the glass), Y: flight 1..0 */
const GOD_TITAN = GOD_LIB + `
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
  vec2 p = (gl_FragCoord.xy * 2. - R) / R.y; p = p / Q.z + Q.xy; float pt = X, up = smoothstep(0., .4, pt), go = smoothstep(.42, 1., pt); go *= go;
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
  vec3 rest = vec3(.98, -.5, .28), back = vec3(1.24, .62, -.75), hit = vec3(.35, 1.02, 1.7); FS = 1. + go * 1.25;
  H = mix(mix(rest, back, up), hit, go);
  vec3 S0 = vec3(.86, .86, -.04); E = mix(mix(vec3(1.1, .12, -.12), vec3(1.42, .42, -.1) , up), mix(S0, H, .5) + vec3(.2, -.14, 0.), smoothstep(0., .5, go));
  vec3 fz = normalize(mix(mix(vec3(0., -.95, .3), vec3(-.1, .05, 1.), up), normalize(vec3(-.95, -.1, 1.)), go)), fx = normalize(cross(vec3(.0, 1., .12 + (1. - up) * .9), fz)); float tw = .9 * (1. - go) * up - .1 * go;
  vec3 fy = cross(fz, fx); HM = mat3(fx * cos(tw) + fy * sin(tw), fy * cos(tw) - fx * sin(tw), fz);
  /* camera: from the belly up to the face, then straight down the arm */
  float u = smoothstep(0., 1., U);
  float cm = smoothstep(.0, .5, pt); vec3 ro = mix(vec3(-1.3 * (1. - u), mix(-.7, .55, u), mix(1.9, 3.3, u)), vec3(-2., .5, 2.45), cm), ta = mix(vec3(0., mix(.9, 1.2, u), 0.), vec3(.42, 1.1, .95), cm);
  ro.x += sin(T * .5) * .04 * (1. - cm); vec3 f = normalize(ta - ro), r = normalize(cross(f, vec3(.06 * pt, 1., 0.))), rd = normalize(p.x * r + p.y * cross(r, f) + f * mix(1.75, 1.3, cm));
  float t = .7, d = 0.; bool on = false;
  for (int i = 0; i < 64; i++) { d = map(ro + rd * t); if (d < .0015 * t) { on = true; break; } t += d * .94; if (t > 5.8) break; }
  /* behind: gas, a wheel of light */
  vec3 bg = space(rd, T) * .55; float bz = (-.75 - ro.z) / rd.z; vec2 w = (ro + rd * bz).xy - vec2(0., 1.6); w *= .82; float wr = length(w), wa = atan(w.y, w.x);
  float fl = fbm(vec3(w * 1.5 - vec2(0., T * .55), T * .25));
  bg += vec3(1., .42, .08) * exp(-wr * 1.05) * (1.2 + fl) * V * 1.1;
  float gear = abs(fract(wa / 6.28318 * 24. + T * .12) - .5), big = abs(fract(wa / 6.28318 * 12. - T * .07) - .5), rg = 0.;
  rg += smoothstep(.03, .015, abs(wr - 1.02)) + smoothstep(.012, .004, abs(wr - .9)) + smoothstep(.01, .003, abs(wr - 1.12));
  rg += smoothstep(.02, 0., (wr - 1.12) - (.34 * pow(1. - gear * 2., 2.2))) * step(1.1, wr) * .9 + smoothstep(.02, 0., (wr - 1.12) - .85 * pow(max(0., 1. - big * 4.4), 2.)) * step(1.1, wr) * .6;
  rg += smoothstep(.06, .0, abs(gear - .25) ) * smoothstep(.05, .03, abs(wr - .96)) * .5;
  bg += vec3(1., .68, .22) * rg * V * 1.7 + vec3(1., .5, .1) * exp(-abs(wr - 1.02) * 7.) * V * .9;
  bg += vec3(1., .8, .45) * pow(max(0., fbm(vec3(cos(wa) * 5., sin(wa) * 5., T * .6)) - .38), 2.) * 7. * V / (1. + wr * .8);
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
  if (INK > .5) { /* a still: two or three flat colours */
    float s = lines((p - C) * 1.3, 80., INK), w = smoothstep(.6, .66, li), m = on ? 1. : 0.; vec3 A = vec3(0.), B = vec3(1.), D = vec3(1.);
    if (INK > 1.5) { A = vec3(.8, .02, .05); B = vec3(.05, 0., .01); D = vec3(1., .16, .12); } if (INK > 2.5) { A = vec3(1.); B = vec3(0.); D = vec3(1.); } if (INK > 3.5) { A = vec3(.03, 0., .06); B = D = vec3(1., .68, .1); }
    gl_FragColor = vec4(mix(mix(A, B, s), mix(vec3(.0), D, w), m), 1.); return; }
  /* eyes */
  vec3 hd = vec3(0., 1.6, .09); for (int i = 0; i < 2; i++) { vec3 o = vec3(i == 0 ? .085 : -.085, .02, .255); o.yz = rot(.1 + X * .12) * o.yz; o = o * 1.3 + hd; vec3 z = o - ro; float a = dot(z, rd); vec3 y = ro + rd * a - o; float g = length(y * vec3(.62, 1.7, 1.)), vis = on && t < a - .12 ? 0. : 1.;
    c += (vec3(1., .93, .75) * smoothstep(.04, .012, g) * 3.5 + vec3(1., .6, .16) * .0032 / (g * g + .003) + vec3(1., .7, .3) * .0016 / (abs(y.y) + .004) * exp(-abs(y.x) * 3.4)) * V * vis; }
  /* the wake of the blow: fire and bent light round the fist */
  if (go > 0. && INK < .5) { vec3 z = H - ro; float a = dot(z, rd); vec2 hp = vec2(dot(z, r), dot(z, cross(r, f))) / max(.2, dot(z, f)) * 1.3, g = p - hp; float l = length(g), an = atan(g.y, g.x), s = fbm(vec3(cos(an) * 4., sin(an) * 4., T * 5. - l * 2.6));
    float size = .28 * FS / max(.3, dot(z, f)); l = length(g - vec2(-.1, 0.)); c += vec3(1., .42, .07) * pow(s, 2.4) * 5.5 * smoothstep(size * .75, size * 1.35, l) * exp(-(l - size) * .95) * go * (on && t < a ? .35 : 1.);
    c += vec3(1., .75, .45) * lines(g * .62, 90., floor(T * 15.)) * go * .6 * (on && t < a + .6 ? 0. : 1.); c += vec3(1., .86, .6) * smoothstep(.04, 0., abs(l - size * 1.75)) * go * .7; }
  gl_FragColor = vec4(finish(c, p), 1.); }`;
/* 3: the world. U: charge, V: the thin line, X: the strike 0..1, Y: the burst 0..1 */
const GOD_WORLD = GOD_LIB + `
vec2 cell(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(float(x), float(y), float(z)), o = vec3(h3(i + g), h3(i + g + 17.), h3(i + g + 41.)); float d = dot(g + o - f, g + o - f); if (d < a) { b = a; a = d; id = h3(i + g + 71.); } else if (d < b) b = d; } return vec2(sqrt(b) - sqrt(a), id); }
void main(){
  vec2 p = (gl_FragCoord.xy * 2. - R) / R.y; float low = 1. - smoothstep(.1, 1., X) ; float zoom = mix(1.05, 1.62, low) ; vec2 cp = vec2(0., mix(0., -1.28, low)); vec3 sd = normalize(vec3(0., mix(.6, .82, low), mix(.8, .57, low)));
  float y2 = Y * Y, grow = 1. + Y * 1.9, rr = zoom * .82; vec2 q = (p - cp) / rr; float r = length(q), a = atan(q.y, q.x);
  vec3 c = space(normalize(vec3(p * .55, 1.3)), T) * .95 * (1. - Y * .5);
  c += vec3(.22, .5, 1.2) * exp(-max(0., r - 1.) * 11.) * step(1., r) * (1. - Y) * (.55 + .45 * smoothstep(-1., 1., q.x * -.5 + q.y));
  /* the burst moves every piece outwards: find where this one came from */
  vec2 q0 = q / grow; float r0 = length(q0);
  if (r0 < 1.) {
    vec3 n = vec3(q0, sqrt(1. - r0 * r0)); vec3 s = n; s.xz = rot(T * .05) * s.xz; s.yz = rot(.35) * s.yz;
    float h = fbm(s * 2.1 + 4.2) + .28 * fbm(s * 7.) - .12, land = smoothstep(.515, .535, h), dry = fbm(s * 3.3 + 20.);
    vec3 k = mix(vec3(.012, .07, .19) + vec3(.02, .2, .28) * smoothstep(.43, .52, h), mix(vec3(.07, .16, .045), vec3(.42, .3, .14), smoothstep(.4, .6, dry)), land); k = mix(k, vec3(.85, .9, .95), smoothstep(.86, .93, abs(s.x) + h * .12));
    vec3 L = normalize(vec3(-.62, .5, .6)); float df = max(0., dot(n, L)), sp = pow(max(0., dot(reflect(-L, n), vec3(0., 0., 1.))), 30.) * (1. - land);
    float cl = smoothstep(.52, .78, fbm(s * 3.2 + vec3(fbm(s * 4.), 0., T * .04) * 1.3 + 9.));
    vec3 g = k * (df * 1.9 + .025) + vec3(1., .9, .7) * sp * .5; g = mix(g, vec3(1.) * (df * 1.35 + .02), cl * .9);
    g += vec3(1., .62, .22) * land * step(.6, n3(s * 60.)) * smoothstep(.45, .7, n3(s * 12.)) * smoothstep(.15, -.1, dot(n, L)) * .9;
    g += vec3(.2, .48, 1.1) * pow(r0, 5.) * (.25 + df) * .75;
    /* the strike: a wall of fire that runs round the world, and the crust behind it splitting */
    float an = acos(clamp(dot(n, sd), -1., 1.)), wv = X * X * 3.3, fr = fbm(s * 9. + T * 1.4), ed = an + (fr - .5) * .25; vec2 ce = X > 0. ? cell(s * 3.7 + 1.1 * vec3(fb3(s * 3.), fb3(s * 3. + 4.), fb3(s * 3. + 8.)) + .25 * n3(s * 14.)) : vec2(1.);
    if (X > 0.) { float in1 = smoothstep(wv, wv - .12, ed), w = exp(-pow((ed - wv) / .07, 2.)); g = mix(g, vec3(.07, .022, .012) * (.4 + df * 1.2) + vec3(1., .2, .02) * pow(fr, 3.) * 2.2, in1);
      float ck = smoothstep(.1 * X + .012, .0, ce.x) * in1; g += vec3(1.4, .5, .08) * ck * 2.4 + vec3(1.6, 1.2, .6) * smoothstep(.035, 0., ce.x) * in1 * 1.5; g += vec3(2.4, 1.35, .45) * w * 1.9; g += vec3(2., 1.6, 1.) * exp(-an * mix(16., 2.6, X)) * 2.2; }
    g += vec3(1.3, .3, .12) * exp(-an * 55.) * V * 2.5 * step(X, 0.);
    if (Y > 0.) { float gap = .03 + Y * .42 * (.5 + ce.y), kp = smoothstep(gap, gap + .035, ce.x); vec3 ho = mix(vec3(2.6, 2.1, 1.3), vec3(1.5, .33, .04), clamp(r0 * .8 + Y * .5, 0., 1.)) * (1.35 - Y * .7) * (.55 + fbm(vec3(q * 2.2, T * 1.3)) );
      vec3 ro = g * (.35 + .5 * ce.y) * smoothstep(.0, .25, ce.x - gap + .12) + vec3(1.8, .55, .08) * smoothstep(gap + .13, gap + .02, ce.x); g = mix(mix(c, ho, smoothstep(1., .55, r0 + Y * .25)), ro, kp); }
    c = mix(c, g, smoothstep(1., .992, r0)); }
  if (Y > 0.) { c += vec3(2.2, 1.5, .7) * exp(-r * mix(2.2, 3.4, Y)) * (2.4 - Y * 1.5) + vec3(1., .3, .04) * exp(-r * .9) * (.7 - Y * .4) * fbm(vec3(cos(a) * 3., sin(a) * 3., r * 1.5 - T * 2.)) * 2.4;
    vec2 e = rot(.22) * p; float el = length(e * vec2(1., 5.2)), wr = .35 + sqrt(Y) * 3.6; c += vec3(1., .86, .66) * exp(-pow((el - wr) / (.06 + Y * .3), 2.)) * 2.6 * (1.1 - Y); float d2 = length(p) - Y * 3.; c += vec3(.5, .7, 1.2) * exp(-d2 * d2 * 60.) * (1. - Y); }
  /* from above */
  vec2 hp = cp + sd.xy * rr; float bx = abs(p.x - hp.x), ab = smoothstep(hp.y - .03, hp.y + .02, p.y);
  c += vec3(1.8, .45, .25) * smoothstep(.012, .0, bx) * ab * V * step(X, 0.) * 1.8 + vec3(1., .2, .1) * exp(-bx * 40.) * ab * V * step(X, 0.) * .6;
  vec2 o = p - vec2(0., mix(.62, .62, U)); float on = U * step(X, 0.);
  if (on > 0.) { float l = length(o), al = atan(o.y, o.x); c += vec3(1., .72, .3) * on * on * .012 / (l * l + .004) + vec3(1., .9, .7) * on * .0022 / (abs(o.y) + .003) * exp(-abs(o.x) * 2.2);
    for (int i = 0; i < 3; i++) { float f = float(i), rq = mix(.75 + f * .25, .16 + f * .09, smoothstep(0., 1., U)); vec2 k = rot(f * 1.05 + T * (.5 + f * .3) * (f == 1. ? -1. : 1.)) * o; float e = length(k * vec2(1., mix(1., 2.6, .5 + .5 * sin(T + f * 2.)))); float seg = step(.12, fract(al * (2.5 + f) / 3.14159 + T * .3)); c += vec3(1., .7, .28) * smoothstep(.011, .003, abs(e - rq)) * seg * on * 1.7; }
    float pr = fract(h1(vec2(floor(al * 22.), 3.)) + T * 1.4), pd = (1. - pr) * .8; c += vec3(1., .8, .5) * smoothstep(.05, 0., abs(l - pd)) * step(.55, h1(vec2(floor(al * 22.), 8.))) * on * pr * .9; }
  if (X > 0.) { float w = (.05 + .2 * smoothstep(0., .35, X)) * (1. - smoothstep(.0, .4, Y)), n = fbm(vec3(p.x * 9., p.y * 1.5 + T * 14., T * 3.)); float b = bx / (w * (.82 + n * .4) + .001); if (w > .004) { c += (vec3(2.8, 2.5, 2.) * smoothstep(1., .15, b) + vec3(2., .72, .1) * exp(-b * b * .75) * 1.2 + vec3(1., .16, .03) * exp(-b * .62)) * ab * (1. - Y); }
    c += vec3(2., 1.35, .7) * exp(-length((p - hp) * vec2(1., 2.1)) * mix(7., 2.2, X)) * (1. - Y) * 1.5; }
  gl_FragColor = vec4(finish(c, p), 1.); }`;

/* ---- what happens when. Seconds ---- */
const GOD = { warp: 2, titan: 2.9, wind: 4.55, go: 5.05, hit: 5.4, glass: 6.5, aim: 8, strike: 8.4, burst: 10, rewind: 11, off: 12.5, end: 12.95 };
/* the stills at the moment of the blow: [from, look, zoom on the picture, centre x, centre y] */
const GOD_INK = [[5.4, 1, 1, 0, 0], [5.58, 2, 1.3, 0.16, 0.02], [5.76, 1, 2.5, 0.62, 0.16], [5.98, 3, 1.15, 0.1, 0], [6.1, 4, 1.7, 0.4, 0.06], [6.3, 1, 1.25, 0.14, 0]];
const GOD_HIT = [0.6, 0.06]; /* where the knuckles stop: half screen heights from the middle, up is plus */
const GOD_KEY = [6, 1988655173]; /* only a fingerprint of the word is kept */
const godPrint = w => { let h = 2166136261; for (let r = 0; r < 4000; r++) for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w.charCodeAt(i) ^ r, 16777619); return h >>> 0; };
let godTyped = '';
function godListen(e) {
  if (e.repeat || !/^Key[A-Z]$/.test(e.code)) return;
  if (!game || game.trailer || game.menu || game.god || game.mode === 'story' || game.phase !== PHASE.FIGHT || trainOpen || !e.getModifierState('CapsLock')) { godTyped = ''; return; }
  godTyped = (godTyped + e.code[3]).slice(-GOD_KEY[0]);
  if (godTyped.length === GOD_KEY[0] && godPrint(godTyped) === GOD_KEY[1]) { godTyped = ''; startGod(game.me); }
}

/* ---- WebGL, set up once ---- */
let godGL = null;
function godSetup() {
  if (godGL) return godGL;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return godGL = { bad: true };
  const make = fs => {
    const p = gl.createProgram(), U = {};
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' '));
    for (const n of ['R', 'T', 'U', 'V', 'X', 'Y', 'C', 'Q', 'INK', 'N', 'S']) U[n] = gl.getUniformLocation(p, n);
    return { p, U };
  };
  const tex = (unit, wrap) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
  };
  try {
    const P = { hole: make(GOD_HOLE), titan: make(GOD_TITAN), world: make(GOD_WORLD) };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    /* the table of random numbers. Red holds what green holds one layer further on */
    const rnd = mulberry32(77), px = new Uint8Array(256 * 256 * 4), at = (x, y) => ((y & 255) * 256 + (x & 255)) * 4;
    for (let i = 0; i < px.length; i += 4) px[i + 1] = rnd() * 256;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) px[at(x, y)] = px[at(x + 37, y + 239) + 1];
    tex(1, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    tex(0, gl.CLAMP_TO_EDGE);
    godGL = { cv, gl, P, rows: 620 };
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
  G.rows = 8; for (const n of ['hole', 'titan', 'world']) godShot(c, 1, n, 1, { U: 0.5, X: 0.5 });
  G.rows = rows;
}
/* one picture: name of the program and its dials */
function godShot(c, hw, name, t, d) {
  const G = godGL;
  if (!G || G.bad) { const q = c.createRadialGradient(0, 0, 0, 0, 0, hw * 1.1); q.addColorStop(0, d.INK === 3 ? '#fff' : d.INK ? '#000' : '#ffcf6a'); q.addColorStop(0.35, d.INK === 3 ? '#fff' : d.INK ? '#000' : '#6a2a8c'); q.addColorStop(1, d.INK === 3 ? '#fff' : '#05020c'); c.fillStyle = q; c.fillRect(-hw, -1, hw * 2, 2); return; }
  const { gl, cv } = G, { p, U } = G.P[name], rows = Math.round(G.rows), w = Math.round(rows * hw);
  if (cv.height !== rows || cv.width !== w) { cv.width = w; cv.height = rows; }
  gl.viewport(0, 0, w, rows); gl.useProgram(p);
  gl.uniform2f(U.R, w, rows); gl.uniform1f(U.T, t); gl.uniform1i(U.N, 1); gl.uniform1i(U.S, 0);
  for (const k of ['U', 'V', 'X', 'Y', 'INK']) gl.uniform1f(U[k], d[k] || 0);
  gl.uniform2f(U.C, ...(d.C || [0, 0])); gl.uniform3f(U.Q, ...(d.Q || [0, 0, 1]));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  c.drawImage(cv, -hw, -1, hw * 2, 2);
}

/* late: milliseconds the other screen is already into it */
function startGod(who, late = 0) {
  const got = performance.now(), g = game;
  if (!g || g.god || g.trailer || g.menu || g.mode === 'story' || g.players.length !== 2) return;
  const G = godSetup(), A = g.players[who], o = g.players[1 - who], B = makePlayer(o.idx, o.c);
  B.look = o.look; B.drunk = o.drunk; B.f = -1; B.x = B.rx = 0; B.y = B.ry = 0;
  const D = { t: 0, who, B, cue: 0, last: 0, at: [(view.ox + A.rx * view.scale) / view.w, 1 - (view.oy + (A.ry - 78) * view.scale) / view.h] };
  if (!G.bad) {
    const { gl } = G;
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const s = document.createElement('canvas'), k = Math.min(1, 2048 / canvas.width); s.width = canvas.width * k; s.height = canvas.height * k;
    s.getContext('2d').drawImage(canvas, 0, 0, s.width, s.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
  }
  D.t0 = late ? got - late : performance.now(); g.god = D;
  document.body.classList.add('god');
  fx.shake = 0; fx.slow = 0;
  Music.hush(true);
}
/* every sim step while it plays: the fight stands still, and the other screen is told until it has surely heard */
function godTick(g) {
  if (g.mode === 'host' || g.mode === 'client') netSend({ t: 'god', p: g.god.who, s: Math.round(performance.now() - g.god.t0) });
}
function endGod() {
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000;pointer-events:none;transition:opacity 1.1s ease 0.15s';
  document.body.appendChild(veil);
  leaveGame('home');
  setTimeout(() => { veil.style.opacity = 0; }, 60);
  setTimeout(() => veil.remove(), 1700);
}

const GOD_CUES = [
  [0, () => { Sound.tone(220, 30, 1.2, 'sine', 0.5); Sound.noise(0.5, 900, 90, 0.8, 0.3); }],
  [0.4, () => { Sound.tone(40, 150, 1.6, 'sawtooth', 0.14); Sound.noise(1.6, 90, 1000, 1, 0.26); }],
  [GOD.warp, () => { Sound.noise(0.95, 250, 1300, 1.2, 0.4); Sound.tone(70, 420, 0.9, 'triangle', 0.2); }],
  [GOD.titan, () => { Sound.tone(55, 41, 2, 'sawtooth', 0.22); Sound.tone(82, 62, 2, 'triangle', 0.22); Sound.tone(36, 30, 2.2, 'sine', 0.6); }],
  [3.9, () => { for (const f of [110, 165, 220, 330, 440]) Sound.tone(f, f, 1.1, 'triangle', 0.11); Sound.noise(0.8, 700, 200, 0.8, 0.2); }],
  [GOD.wind, () => { Sound.tone(60, 34, 0.5, 'sine', 0.5); Sound.noise(0.5, 120, 500, 1, 0.25); }],
  [GOD.go, () => { Sound.noise(0.36, 200, 1300, 1.2, 0.55); Sound.tone(70, 400, 0.35, 'sawtooth', 0.15); }],
  [GOD.hit, () => { Sound.tone(150, 22, 1.3, 'sine', 0.95); Sound.noise(0.6, 1100, 50, 0.6, 0.75); gpRumble(600, 1, 1); }],
  [GOD.hit + 0.18, () => { Sound.noise(0.07, 1300, 700, 2, 0.5); Sound.tone(300, 90, 0.08, 'square', 0.14); }],
  [GOD.hit + 0.36, () => { for (let i = 0; i < 4; i++) setTimeout(() => { Sound.noise(0.05, 1300, 500, 3, 0.5); Sound.tone(420 - i * 60, 120, 0.06, 'square', 0.12); }, i * 55); }],
  [GOD.hit + 0.7, () => { Sound.tone(90, 24, 0.5, 'sine', 0.7); }],
  [GOD.glass, () => { for (let i = 0; i < 7; i++) Sound.tone(1300 - i * 120, 500 - i * 40, 0.3 + i * 0.07, 'triangle', 0.09); Sound.noise(0.6, 1300, 500, 1, 0.45); }],
  [7.3, () => { Sound.tone(90, 40, 0.3, 'sine', 0.3); }],
  [GOD.aim, () => { Sound.tone(660, 655, 0.38, 'sine', 0.1); }],
  [GOD.strike, () => { Sound.tone(160, 20, 2.2, 'sine', 0.95); Sound.noise(2, 900, 50, 0.5, 0.8); Sound.tone(41, 28, 2, 'sawtooth', 0.3); gpRumble(1400, 1, 1); }],
  [GOD.burst, () => { Sound.tone(110, 18, 1.4, 'sine', 0.95); Sound.noise(1.2, 700, 40, 0.5, 0.8); }],
  [GOD.rewind, () => { Sound.tone(80, 900, 1.45, 'sawtooth', 0.1); Sound.noise(1.45, 150, 1300, 2, 0.25); }],
  [GOD.off, () => { Sound.tone(700, 40, 0.3, 'sine', 0.3); }],
];

/* ---- the opponent: still a stickman, folded round the fist. [x, y] of every joint, hips at (0, -52), facing left ---- */
const GOD_FOLD = { hip: [-16, -56], sh: [-9, -95], hd: [14, -110], me: [12, -84], mh: [34, -88], oe: [10, -100], oh: [30, -113], kf: [8, -40], ff: [34, -34], kb: [5, -50], fb: [31, -56] };
function godPose(B, t) {
  const o = computePose(B, 0), k = ease01(part01(t, GOD.hit - 0.02, GOD.hit + 0.05));
  for (const j in GOD_FOLD) o[j] = { x: mix(o[j].x, GOD_FOLD[j][0], k), y: mix(o[j].y, GOD_FOLD[j][1], k) };
  if (k > 0) { o.lean = 0.7 * k; o.ht = 0.5 * k; }
  return o;
}
/* x, y: where his belly is. size: his height in half screens */
function godStick(c, D, t, x, y, size, rot) {
  const B = D.B, pose = godPose(B, t);
  c.save(); c.translate(x, -y); c.rotate(rot); c.scale(size / 125, size / 125); c.translate(0, 70);
  /* a thin light edge keeps dark ink readable against the sky */
  c.shadowColor = 'rgba(255,214,140,0.95)'; c.shadowBlur = 14;
  if (t < GOD.hit - 0.02) drawFighter(c, B, 400, 0, 0, 1);
  else { const st = B.st; B.st = ST.KO; B.rag = { pose }; drawFighter(c, B, 400, 0, 0, 1); B.st = st; B.rag = null; }
  c.restore();
}
/* the X-ray: a pale body with every bone in it */
function godBones(c, D, x, y, size, rot, bone, flesh, gap) {
  const P = godPose(D.B, GOD.hit + 1), rnd = mulberry32(9);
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
function godCracks(c, x, y, seed, len, col, w) {
  const rnd = mulberry32(seed);
  c.strokeStyle = col; c.lineJoin = 'miter';
  for (let i = 0; i < 15; i++) {
    let a = (i + rnd() * 0.7) / 15 * TAU, px = x, py = y;
    c.lineWidth = w * (0.4 + rnd()); c.beginPath(); c.moveTo(px, py);
    for (let s = 0; s < 8; s++) { a += (rnd() - 0.5) * 0.8; px += Math.cos(a) * len / 8; py += Math.sin(a) * len / 8; c.lineTo(px, py); }
    c.stroke();
  }
}
/* the last still breaks like glass: every piece is a wedge of the saved picture */
function godShards(c, pic, q, hw) {
  const rnd = mulberry32(5), n = 14, X = GOD_HIT[0] - 0.14, Y = -GOD_HIT[1], ring = [0, 0.35, 0.95, 4], off = Array.from({ length: n * 4 }, () => rnd());
  const pt = (i, r) => { i %= n; const a = (i + off[i] * 0.6 + off[i + n * r] * 0.15) / n * TAU, d = ring[r] * (0.75 + off[i + n * r] * 0.5); return [X + Math.cos(a) * d, Y + Math.sin(a) * d]; };
  for (let r = 2; r >= 0; r--) for (let i = 0; i < n; i++) {
    const p = r ? [pt(i, r), pt(i + 1, r), pt(i + 1, r + 1), pt(i, r + 1)] : [[X, Y], pt(i, 1), pt(i + 1, 1)];
    const a = (i + 0.5) / n * TAU, m = [X + Math.cos(a) * ring[r], Y + Math.sin(a) * ring[r]], k = q * q, v = rnd(), sp = 1 + k * (1.2 + v * 1.6);
    c.save(); c.globalAlpha = 1 - part01(q, 0.55 + v * 0.2, 1);
    c.translate(m[0] + Math.cos(a) * k * (1 + v * 2), m[1] + Math.sin(a) * k * (1 + v * 2) + k * 0.7); c.rotate((v - 0.5) * 3 * k); c.scale(sp * Math.cos(k * v * 1.2), sp); c.translate(-m[0], -m[1]);
    c.beginPath(); p.forEach(u => c.lineTo(...u)); c.closePath();
    c.save(); c.clip(); c.drawImage(pic, -hw, -1, hw * 2, 2); c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.004; c.stroke(); c.restore();
  }
}
function godWords(c, txt, q, hw, y, col) {
  if (q <= 0) return;
  const s = Math.min(0.34, hw * 0.19), z = 1 + Math.pow(1 - Math.min(1, q * 5), 3) * 2.5;
  c.save(); c.translate(0, y); c.scale(z * s / 100, z * s / 100); c.transform(1, 0, -0.12, 1, 0, 0); c.globalAlpha = Math.min(1, q * 8);
  c.font = `900 100px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.strokeStyle = '#0a0208'; c.lineWidth = 16; c.strokeText(txt, 0, 0); c.fillStyle = col; c.fillText(txt, 0, 0); c.restore();
}

/* everything at second t. back: the film is running backwards */
function godScene(c, D, t, hw, back) {
  const E = ease01, q = (a, b) => part01(t, a, b), K = GOD_HIT;
  if (t < GOD.warp) return godShot(c, hw, 'hole', t, { U: q(0.22, GOD.warp), V: t, C: D.at });
  if (t < GOD.titan) return godShot(c, hw, 'titan', t, { Y: 1 - q(GOD.warp, GOD.titan) * 0.98 });
  if (t < GOD.hit || (back && t < GOD.glass)) {
    const X = t < GOD.go ? 0.42 * q(GOD.wind, GOD.go) : 0.42 + 0.58 * q(GOD.go, GOD.hit);
    godShot(c, hw, 'titan', t, { U: q(GOD.titan, 4.5), V: E(q(3.7, 4.1)), X });
    /* he hangs in front of the god, then drifts to where the fist will be */
    const m = E(q(GOD.wind, GOD.go)), bob = Math.sin(t * 2.4) * 0.02;
    godStick(c, D, Math.min(t, GOD.hit - 0.03), mix(hw * 0.52, K[0] + 0.14, m), mix(-0.5 + bob, K[1], m), mix(0.34, 0.95, m), mix(0.06, 0, m));
    if (!back && t > 4) godWords(c, 'GOD MODE', q(4, 4.6) * (t < GOD.wind + 0.15 ? 1 : 0), hw, 0.66, '#ffc93d');
    const f = 1 - q(GOD.titan, GOD.titan + 0.25); if (f > 0) { c.fillStyle = `rgba(255,244,214,${f})`; c.fillRect(-hw, -1, hw * 2, 2); }
    return;
  }
  if (t < GOD.glass) {
    const s = GOD_INK.filter(a => t >= a[0]).pop(), [from, ink, z0, cx, cy] = s, z = z0 * (1 + (t - from) * 0.35);
    godShot(c, hw, 'titan', GOD.hit, { U: 1, V: 1, X: 1, INK: ink, C: K, Q: [cx, cy, z] });
    c.save(); c.scale(z, z); c.translate(-cx, cy);
    const look = { 1: ['#fff', '#3a3a40', '#000'], 2: ['#fff', '#1a0004', '#1a0004'], 3: ['#fff', '#c4101a', '#000'], 4: ['#fff6d2', '#5a1a08', '#140208'] }[ink];
    godBones(c, D, K[0] + 0.06, K[1], 1, -0.05, ...look);
    c.restore();
    if (t > 6.3) { godCracks(c, K[0] - 0.14, -K[1], 8, 2.6, '#fff', 0.014); }
    return;
  }
  const line = t >= GOD.aim && t < GOD.strike ? Math.min(1, (t - GOD.aim) * 12) : 0;
  godShot(c, hw, 'world', t, { U: E(q(7, GOD.aim)), V: line, X: t < GOD.strike ? 0 : 0.02 + 0.98 * q(GOD.strike, GOD.burst), Y: q(GOD.burst, GOD.rewind) });
  /* a burning speck: the punch sent him down to the planet */
  const f = q(6.6, 7.3);
  if (f > 0 && t < 7.75) {
    const u = f * f, x = mix(hw * 0.9, 0, f), y = mix(-1.15, -0.19, u), b = q(7.3, 7.75);
    c.save(); c.globalCompositeOperation = 'lighter';
    if (f < 1) {
      for (let i = 0; i < 16; i++) { const g = Math.max(0, f - i * 0.022); c.fillStyle = `rgba(255,${200 - i * 10},${110 - i * 7},${0.5 - i * 0.03})`; c.beginPath(); c.arc(mix(hw * 0.9, 0, g), mix(-1.15, -0.19, g * g), 0.034 * (1 - i / 18) * (1.5 - f), 0, TAU); c.fill(); }
      c.restore(); if (f < 0.8) godStick(c, D, GOD.hit + 1, x, -y, 0.24 * (1 - f), f * 14);
    } else {
      const r = 0.05 + b * 0.16, G = c.createRadialGradient(0, -0.19, 0, 0, -0.19, r); G.addColorStop(0, `rgba(255,240,200,${1 - b})`); G.addColorStop(1, 'rgba(255,120,20,0)');
      c.fillStyle = G; c.fillRect(-r, -0.19 - r, r * 2, r * 2); c.restore();
    }
  }
  if (!back && t < GOD.glass + 0.75 && D.pic) godShards(c, D.pic, q(GOD.glass, GOD.glass + 0.75), hw);
}

function drawGod(c, now) {
  const D = game.god, { dpr, w, h } = view, hw = w / h, t = D.t = D.still != null ? D.still : (performance.now() - D.t0) / 1000;
  if (t >= GOD.end) { endGod(); return; }
  for (; D.still == null && D.cue < GOD_CUES.length && t >= GOD_CUES[D.cue][0]; D.cue++) if (t - GOD_CUES[D.cue][0] < 0.4) GOD_CUES[D.cue][1]();
  /* fewer pixels when a device cannot keep up, more when it has time to spare */
  if (godGL && !godGL.bad && D.still == null) {
    const ms = now - D.last; D.last = now;
    if (t > 0.5 && ms > 0 && ms < 200) D.ms = mix(D.ms || 16.7, Math.min(ms, 40), 0.07); /* one hiccup is not a slow device */
    if (D.ms > 20 && godGL.rows > 360) { godGL.rows = Math.max(360, godGL.rows * 0.88); D.ms = 16.7; }
    (D.log || (D.log = [])).push(ms);
  }
  const boom = t < GOD.warp ? 0 : t < GOD.titan ? 0.006 : t < GOD.wind ? 0.002 : t < GOD.hit ? 0.004 + 0.02 * part01(t, GOD.go, GOD.hit) : t < GOD.glass ? 0.02 : t < GOD.strike ? 0 : t < GOD.burst ? 0.022 : t < GOD.rewind ? 0.035 * (1 - part01(t, GOD.burst, GOD.rewind)) : 0;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height);
  const u = h * dpr / 2; c.setTransform(u, 0, 0, u, w * dpr / 2, u);
  c.save(); if (boom) { c.scale(1 + boom * 2, 1 + boom * 2); c.translate((Math.random() - 0.5) * boom * 2, (Math.random() - 0.5) * boom * 2); }
  if (t < GOD.rewind) {
    godScene(c, D, t, hw, false);
    if (t > 6.3 && t < GOD.glass) { const P = D.pic || (D.pic = document.createElement('canvas')); if (P.width !== canvas.width) { P.width = canvas.width; P.height = canvas.height; } P.getContext('2d').drawImage(canvas, 0, 0); }
    c.restore();
  } else {
    /* the whole film backwards, and the screen goes dark like an old television */
    const off = part01(t, GOD.off, GOD.end), b = part01(t, GOD.rewind, GOD.off);
    if (off > 0) c.scale(off < 0.5 ? 1 : 1 - part01(off, 0.5, 1) * 0.99, Math.max(0.006, 1 - part01(off, 0, 0.45)));
    godScene(c, D, GOD.rewind * (1 - b), hw, true);
    if (off > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(1, off * 2)})`; c.fillRect(-hw, -1, hw * 2, 2); }
    c.restore();
    if (!off) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = -1; y < 1; y += 0.016) c.fillRect(-hw, y, hw * 2, 0.006);
      godWords(c, 'TIMELINE RESET', part01(t, GOD.rewind, GOD.rewind + 0.8), hw, 0, '#fff');
    }
  }
  c.restore();
}
