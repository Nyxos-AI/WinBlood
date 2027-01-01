layout(location = 0) in vec3 silk;
layout(location = 1) in vec3 blood;
layout(location = 2) in vec3 silkN;
layout(location = 3) in vec3 bloodN;
layout(location = 4) in vec4 about;  // u, v, ring, seed
layout(location = 5) in float angle;
out vec3 N, P;
out vec2 uv;
out vec4 lit;
out float ring, seed, bud;
void main() {
  float u = about.x * 2. - 1., v = about.y;
  ring = about.z;
  seed = about.w;
  float t = turned(ring, v),
        e = smoothstep(0., 1., clamp(open * 1.45 - (1. - ring) * .22 - v * .23, 0., 1.));
  vec3 p = alive(mix(silk, blood, t), ring, seed, v), n = mix(silkN, bloodN, t);
  if (e < 1.) {  // closed, all petals together have the shape of the drop
    float a = PI * (1. - v), f = angle + u * .62 + v * 1.1, s = sin(a), h = sin(a * .5),
          q = .80 * (1. - .20 * (1. - ring)), r = s * pow(h, 1.25) * q,
          d = (cos(a) * pow(h, 1.25) + s * 1.25 * pow(max(h, 1e-3), .25) * .5 * cos(a * .5)) * q;
    p = mix(vec3(r * cos(f), cos(a) * .98 - .02, r * sin(f)), p, e);
    n = mix(-normalize(vec3(.98 * s * cos(f), d, .98 * s * sin(f)) +
                       vec3(-sin(f), 0., cos(f)) * u * .34 * s),
            n, e);
  }
  bud = 1. - e;
  lit = mix(baked(gl_VertexID), vec4(.8, .8, .2, .2), bud);
  N = turn * n;
  P = turn * p;
  uv = vec2(u, v);
  project(P);
}
