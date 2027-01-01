// Blood in the air: hanging from a tip with a neck that gets thinner, or falling
// and wobbling as a ball.
layout(location = 0) in vec2 a;
layout(location = 1) in vec4 at;
layout(location = 2) in vec2 form;  // neck length in radii (negative: a ball), wobble
out vec3 N, P;
out float thick;
float outline(float y, float l) {
  float s = sqrt(max(1. - (y + l + 1.) * (y + l + 1.), 0.)), w = clamp(-y / max(l, .001), 0., 1.),
        k = mix(.50, .16 / (1. + l * 1.6), smoothstep(0., .75, w)) *
            (1. - smoothstep(l * .9, l + .9, -y));
  return max(s, k) + .10 * exp(-pow((s - k) / .22, 2.)) * step(.02, s + k);
}
vec3 body(float t, float f) {
  if (form.x < 0.) {
    float q = 1. + form.y;
    return vec3(sin(t) * cos(f) / sqrt(q), cos(t) * q, sin(t) * sin(f) / sqrt(q));
  }
  float l = form.x,
        y = t < 1.1 ? -l * t / 1.1 * 1.05
                    : -(l * 1.05 + (2. - l * .05) * (.5 - .5 * cos((t - 1.1) / 2.0416 * PI))),
        r = outline(y, l) * (t > 3.1415 ? 0. : 1.);
  return vec3(r * cos(f), y, r * sin(f));
}
void main() {
  float t = a.y * PI, f = -a.x * 2. * PI, h = .03;
  vec3 q = body(t, f), n = cross(body(t, f + h) - body(t, f - h),
                                 body(min(t + h, PI), f) - body(max(t - h, 0.), f));
  N = length(n) > 1e-7 ? normalize(n) : vec3(0, form.x < 0. && t < 1. ? 1. : -1., 0);
  P = at.xyz + q * at.w;
  thick = at.w;
  project(P);
}
