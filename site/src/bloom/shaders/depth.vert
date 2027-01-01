layout(location = 0) in vec3 p;
void main() {
  vec3 q = sun * p / reach;
  gl_Position = vec4(q.xy, -q.z, 1.);
}
