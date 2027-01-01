out vec4 color;
vec3 blend(vec3 a, vec3 b, vec3 c, float t) {
  return t < .45 ? mix(a, b, smoothstep(0., .45, t)) : mix(b, c, smoothstep(.45, 1.15, t));
}
void main() {
  vec2 uv = gl_FragCoord.xy / size * 2. - 1., p = (uv - shift) * vec2(aspect, 1.);
  float t = length(p * vec2(.62, .80)) * .62;
  vec3 blue =
      mix(blend(vec3(.995, 1., 1.), vec3(.915, .955, .995), vec3(.790, .880, .980), t),
          blend(vec3(.055, .165, .40), vec3(.022, .062, .165), vec3(.012, .022, .055), t), dark);
  vec3 red =
      mix(blend(vec3(1., .990, .984), vec3(.982, .925, .916), vec3(.930, .800, .795), t),
          blend(vec3(.30, .016, .050), vec3(.110, .008, .022), vec3(.030, .004, .010), t), dark);
  float k = step(.5, ink), rim = 0.;
  if (ink > 0. && ink < 1.) {
    float d = length(p),
          n = noise(p * 2.2 + 3.) * .34 + noise(p * 5.5 + time * .15) * .16 + noise(p * 15.) * .06,
          e = ink * (aspect + 2.4) - d - n;
    k = smoothstep(0., .16, e);
    rim = (exp(-pow((e - .06) / .06, 2.)) * .8 +
           smoothstep(0., .1, e) * exp(-max(e, 0.) * 2.4) * .75) *
          smoothstep(0., .06, ink) * smoothstep(1., .72, ink);
  }
  color = vec4(mix(mix(blue, red, k), mix(vec3(.80, .03, .09), vec3(.55, .01, .05), dark),
                   clamp(rim, 0., .92)) +
                   (hash(gl_FragCoord.xy) - .5) / 255.,
               1.);
}
