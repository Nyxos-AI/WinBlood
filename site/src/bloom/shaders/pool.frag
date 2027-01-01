in float y;
uniform float scale;
out vec4 color;
void main() {
  float d = y / scale;
  vec3 c = mix(vec3(.66, .0, .065), mix(vec3(.80, .03, .10), vec3(.30, .0, .035), dark),
               smoothstep(0., 30., d));
  c = mix(c, vec3(.90, .10, .13), smoothstep(5., 1.5, d) * .7);
  c += vec3(1., .74, .70) * smoothstep(1., 0., abs(d - 2.2)) * .6;
  color = vec4(c, 1.) * smoothstep(0., 1.2, d);
}
