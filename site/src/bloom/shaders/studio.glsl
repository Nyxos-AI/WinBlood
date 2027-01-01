// Soft boxes of light, and the curve of the film.
float box(vec2 p, vec2 c, vec2 r, float k) {
  vec2 d = abs(p - c) - r;
  return smoothstep(k, -k, max(d.x, d.y));
}
vec3 tone(vec3 c) {
  c = max(c, 0.);
  return pow(c / (1. + .16 * c * c), vec3(1. / 2.2));
}
