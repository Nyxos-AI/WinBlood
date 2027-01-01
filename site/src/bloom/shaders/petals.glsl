// Petals carry two shapes, silk and blood, and the light that was baked for both.
uniform sampler2D silkLight, bloodLight;
vec4 baked(int id) {
  ivec2 at = ivec2(id % 256, id / 256);
  return mix(texelFetch(silkLight, at, 0), texelFetch(bloodLight, at, 0), smoothstep(.2, .9, fuse));
}
float turned(float ring, float v) {
  return smoothstep(0., 1., clamp(fuse * 1.9 - .35 - ring * .25 - v * .25, 0., 1.));
}
// The whole flower breathes, and every heartbeat runs outwards through it.
vec3 alive(vec3 p, float ring, float seed, float v) {
  float w = phase - length(p.xz) * .09;
  p *= 1. + beat * .022 * (exp(-pow((w - .06) / .06, 2.)) + .6 * exp(-pow((w - .26) / .07, 2.)));
  p.y += sin(time * .8 + p.x * 1.7 + p.z * 1.3) * .020 * v;
  return p;
}
void project(vec3 p) {
  float z = 5.6 - p.z;
  gl_Position =
      vec4(p.xy * zoom * 2.4 * vec2(1. / aspect, 1.) + shift * z, ((z - 2.) / 7. * 2. - 1.) * z, z);
}
