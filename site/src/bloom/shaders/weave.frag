// A tiling picture of fibres (slope in rg, height in b) and clouds (a).
out vec4 o;
float h(vec2 p, vec2 w) {
  p = mod(p, w);
  p = fract(p * vec2(.1031, .1137) + .07);
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.y * 17.17);
}
float n(vec2 p, vec2 w) {
  p *= w;
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(h(i, w), h(i + vec2(1, 0), w), f.x),
             mix(h(i + vec2(0, 1), w), h(i + vec2(1, 1), w), f.x), f.y);
}
float fib(vec2 p) {
  p.x += .012 * (n(p, vec2(3., 5.)) - .5);
  float a = n(p, vec2(26., 4.)) * .5 + n(p, vec2(61., 7.)) * .32 + n(p, vec2(127., 13.)) * .18;
  return mix(a, n(p, vec2(9., 11.)), .25);
}
void main() {
  vec2 p = gl_FragCoord.xy / 512., e = vec2(1. / 512., 0.);
  float a = fib(p);
  o = vec4(
      (fib(p + e.xy) - fib(p - e.xy)) * 1.6 + .5, (fib(p + e.yx) - fib(p - e.yx)) * 1.6 + .5,
      smoothstep(.25, .75, a),
      smoothstep(.18, .82,
                 n(p, vec2(6.)) * .55 + n(p + .3, vec2(13.)) * .30 + n(p + .7, vec2(29.)) * .15));
}
