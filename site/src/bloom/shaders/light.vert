layout(location = 0) in vec3 p;
layout(location = 1) in vec3 n;
uniform vec2 room;
out vec3 a, b;
flat out float c;
void main() {
  vec2 at = vec2(gl_VertexID % 256, gl_VertexID / 256) + .5;
  gl_Position = vec4(at / room * 2. - 1., 0., 1.);
  gl_PointSize = 1.;
  vec3 m = normalize(n);
  a = sun * (p + m * .035) / reach * .5 + .5;
  b = sun * (p - m * .035) / reach * .5 + .5;
  c = dot(m, vec3(sun[0][2], sun[1][2], sun[2][2]));
}
