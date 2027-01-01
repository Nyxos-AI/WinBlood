precision highp sampler2DShadow;
in vec3 a, b;
flat in float c;
uniform sampler2DShadow map;
uniform vec2 weight;
out vec4 o;
float see(vec3 q) { return texture(map, vec3(q.xy, 1. - q.z - .006)); }
void main() { o = c > 0. ? vec4(weight * c * see(a), 0., 0.) : vec4(0., 0., weight * -c * see(b)); }
