// Dew in front of the silk, blood in front of the velvet: beads that sit on the
// petals and lean with gravity.
layout(location = 0) in vec2 a;
layout(location = 1) in vec3 silk;
layout(location = 2) in vec3 blood;
layout(location = 3) in vec3 silkN;
layout(location = 4) in vec3 bloodN;
layout(location = 5) in vec4 about;  // v, ring, seed, size
layout(location = 6) in vec2 more;   // vertex of the petal, stretch
uniform bool shade;
out vec3 N, P;
out vec2 uv;
out vec4 lit;
out float red;
void main() {
  float t = turned(about.y, about.x),
        grow = smoothstep(.9, 1., open) * smoothstep(0., .25, abs(t - .5));
  vec3 n = normalize(mix(silkN, bloodN, t)),
       c = alive(mix(silk, blood, t), about.y, about.z, about.x);
  vec3 down = turn * n;
  n = down;
  c = turn * c;
  down = vec3(0, -1, 0) - n * dot(vec3(0, -1, 0), n);
  float lean = length(down);
  down = lean > 1e-3 ? down / lean : vec3(1, 0, 0);
  vec3 side = cross(n, down);
  float s = about.w * grow * mix(.85, 1.4, t);
  if (shade) {
    vec2 q = vec2(cos(a.x * 2. * PI), sin(a.x * 2. * PI)) * a.y * 1.55;
    uv = vec2(a.y, 0.);
    N = n;
    P = c + (side * q.x + down * (q.y + .35)) * s + n * .006;
    lit = vec4(grow);
    red = t;
    project(P);
    return;
  }
  float f = a.x * 2. * PI, th = a.y * 1.75;
  vec3 q = vec3(sin(th) * cos(f), sin(th) * sin(f), cos(th));
  q.y *= 1. + (q.y < 0. ? more.y : .12 * lean);
  q.y += lean * .28 * q.z;
  float flat_ = .66;
  P = c + (side * q.x + down * q.y + n * (q.z * flat_ + .06)) * s;
  N = normalize(side * q.x + down * (sin(th) * sin(f) + .28 * lean * .4) + n * q.z / flat_ * .75);
  uv = q.xy;
  lit = baked(int(more.x));
  red = t;
  project(P);
}
