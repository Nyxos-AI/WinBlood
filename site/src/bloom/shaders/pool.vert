layout(location = 0) in vec3 a;
out float y;
void main() {
  y = a.z > .5 ? 0. : a.y;
  gl_Position = vec4(a.x, (a.z > .5 ? a.y : 0.) / size.y * 2. - 1., 0., 1.);
}
