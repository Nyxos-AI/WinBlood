in vec3 N, P;
in vec2 uv;
in vec4 lit;
in float ring, seed, bud;
uniform sampler2D detail;
out vec4 color;
vec3 studio(vec3 d, float k) {
  vec2 p = d.xy / (1. + max(d.z, -.6));
  return vec3(1., .84, .82) * (box(p, vec2(-.26, .50), vec2(.19, .10), .03 + k) * 3.6 +
                               box(p, vec2(.30, .34), vec2(.10, .045), .03 + k) * 1.6 +
                               box(p, vec2(.58, .08), vec2(.03, .34), .03 + k) * 1.6 +
                               box(p, vec2(-.66, -.04), vec2(.022, .26), .03 + k) * 1.2);
}
vec3 bump(vec3 n, vec2 d) {
  vec3 px = dFdx(P), py = dFdy(P);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(py, n), b = cross(n, px), t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  return normalize(n - (t * d.x + s * d.y) / sqrt(max(max(dot(t, t), dot(s, s)), 1e-9)));
}
// How far the blood has run down a petal, and how thick it lies there.
float flow(vec2 p) {
  float a = texture(detail, vec2(p.x * .21 + seed * 3.7, seed * .9 + p.y * .05)).a,
        b = texture(detail, vec2(p.x * .62 + seed * 1.3, .37 + p.y * .10)).a,
        c = texture(detail, vec2(p.x * .5 + seed, p.y * .9 + seed * 2.)).a;
  float reach = .18 + 1.05 * a + .40 * (b - .5) - .30 * p.x * p.x + (1. - ring) * .35;
  return smoothstep(0., .22, reach - p.y) * (.55 + .9 * (b - .35)) +
         smoothstep(.66, .80, c) * .35 * smoothstep(.15, .4, p.y);
}
void main() {
  vec3 n = normalize(N);
  bool back = !gl_FrontFacing;
  vec4 l = max(back ? lit.zwxy : lit, 0.);
  float side = back ? -1. : 1.;
  n *= side;
  n = normalize(vec3(n.xy, max(n.z, .04)));
  vec4 d = texture(detail, vec2(uv.x * .55 + seed * 5.1, uv.y * .42 + seed)),
       f = texture(detail, vec2(uv.x * 1.9 + seed * 2.3, uv.y * .33 + seed * .7));
  float edge = max(pow(abs(uv.x), 5.), pow(uv.y, 9.)) * (1. - bud),
        along = smoothstep(.02, .75, uv.y);
  // The blood enters at the root and seeps along the veins.
  float front = fuse * 1.75 - (uv.y + (f.b - .5) * .10 + (f.a - .5) * .20 + (d.a - .5) * .24 +
                               (1. - ring) * .08 + seed * .14),
        m = smoothstep(0., .06, front),
        rim = exp(-pow((front - .02) / .045, 2.)) * step(.001, fuse) * step(fuse, .999);
  vec3 fn = bump(n, side * ((f.rg - .5) * vec2(.20, .07) + (d.rg - .5) * .14) * (1. - bud * .8) *
                        mix(1., .8, m));
  vec3 L = normalize(vec3(-.48, .80, .50));
  float nv = max(fn.z, 0.),
        key = mix(l.x * max(1. + .8 * (dot(fn, L) - dot(n, L)), 0.), max(dot(n, L) * .62 + .38, 0.),
                  bud),
        sky = mix(l.y, .55 + .35 * n.y, bud), thru = mix(l.z * .75 + l.w * .45, .25, bud),
        deep = mix(1., smoothstep(.05, .55, sky), .8 * (1. - bud));
  float vein = (f.b - .5) * .34 + (d.b - .5) * .22;
  // Silk: a cool, soft cloth that lets light through.
  vec3 dye =
      mix(mix(vec3(.004, .030, .40), vec3(.012, .19, .96), smoothstep(.1, .70, uv.y + vein * .12)),
          vec3(.40, .76, 1.), smoothstep(.60, 1.12, uv.y * .80 + edge * .35 + vein * .16));
  dye = mix(dye, vec3(.16, .47, .98), bud * .7);
  vec3 silk = dye *
                  (pow(vec3(key), vec3(1.22, 1.06, .90)) * 1.04 + sky * vec3(.15, .19, .50) + .02 +
                   dye * (1. - min(sky * 1.6, 1.)) * .16) *
                  (1. + vein * .30) +
              mix(vec3(.01, .16, .85), vec3(.20, .62, 1.), along) * thru * .50 * (.6 + .4 * along);
  silk +=
      vec3(.55, .78, 1.) * (pow(1. - nv, 3.) * .30 * deep +
                            pow(max(dot(fn, normalize(L + vec3(0, 0, 1))), 0.), 22.) * .16 * key) +
      vec3(.8, .93, 1.) * edge * .22 * (key + sky * .5);
  // Velvet: what the silk becomes underneath.
  vec3 wool =
      mix(mix(vec3(.030, .0, .004), vec3(.17, .001, .010), smoothstep(0., .55, uv.y + vein * .15)),
          vec3(.27, .003, .010), smoothstep(.5, 1.05, uv.y * .85 + edge * .35 + vein * .2));
  vec3 velvet = wool * (key * 1.50 + sky * .34 + .02) * (1. + vein * .9) +
                vec3(.42, .003, .008) * thru * .34 * along +
                vec3(.45, .03, .03) * pow(1. - nv, 3.) * .18 * deep;
  // And the blood that runs over it: nearly black where it is deep, glowing where it is thin.
  vec3 c = silk;
  if (m > 0.) {
    float h = 0., a = 0.;
    vec3 wet = fn;
    if (bud < .5) {
      vec2 q = vec2(.018, 0.);
      h = flow(uv);
      vec2 g = clamp(vec2(flow(uv + q.xy) - h, flow(uv + q.yx) - h) / q.x, -5., 5.);
      vec2 px = fwidth(uv) * size.y / 900.;
      wet = bump(n, side * (g * vec2(.15, .11) + (d.rg - .5) * .09 + (f.rg - .5) * .05) /
                        (1. + dot(px, px) * 9e3));
      h *= smoothstep(.06, .55, front);
      a = smoothstep(.03, .16, h);
    }
    vec3 thin = vec3(.54, .002, .009), thick = vec3(.10, .0, .004);
    float wl = max(dot(wet, L) * .6 + .4, 0.) * key * 1.5 + sky * .30;
    vec3 blood = mix(thin, thick, smoothstep(.10, .85, h)) * (wl + .05) + thin * thru * .18;
    float fr = .045 + .955 * pow(1. - max(wet.z, 0.), 5.);
    vec3 r = reflect(vec3(0, 0, -1), wet);
    blood += (studio(r, .05) * (fr + .02) + mix(vec3(.10, .002, .005),
                                                mix(.30, .12, dark) * vec3(1., .12, .14),
                                                smoothstep(0., .9, r.y)) *
                                                fr) *
             deep;
    c = mix(c, mix(velvet + studio(reflect(vec3(0, 0, -1), fn), .25) * .012 * deep, blood, a), m);
    c += vec3(.55, .012, .016) * exp(-pow((uv.y - phase * 1.7) / .20, 2.)) *
         smoothstep(1., .3, phase) * beat * .20 * deep * m;
  }
  c = mix(c, vec3(.72, .006, .018) * (key + .35), rim * .9);
  color = vec4(tone(c) + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}
