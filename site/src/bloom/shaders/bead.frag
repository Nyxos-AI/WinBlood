in vec3 N, P;
in vec2 uv;
in vec4 lit;
in float red;
uniform bool shade;
out vec4 color;
void main() {
  if (shade) {
    float k = (1. - smoothstep(.45, 1., uv.x)) * .55 * min(lit.x, 1.);
    color = vec4(mix(vec3(.01, .05, .30), vec3(.03, 0., .0), red) * k, k);
    return;
  }
  vec3 n = normalize(N), L = normalize(vec3(-.48, .80, .50));
  float nv = max(n.z, 0.), b = min(lit.x * 1.1 + lit.y * .35, 1.2),
        far = smoothstep(-.35, .95, dot(n, -L) + .35);
  vec3 r = reflect(vec3(0, 0, -1), n);
  vec2 p = r.xy / (1. + max(r.z, -.6));
  float spec = box(p, vec2(-.26, .50), vec2(.15, .09), .05) * 4.5 +
               box(p, vec2(.58, .08), vec2(.03, .30), .05) * 1.2,
        fr = .04 + .96 * pow(1. - nv, 5.);
  vec3 dew = mix(vec3(.05, .30, .92), vec3(.72, .92, 1.), far) * (b * .95 + .10),
       blood = mix(vec3(.060, .0, .004), vec3(.62, .010, .016), far * far) * (b * 1.1 + .08) +
               vec3(.40, .004, .008) * pow(1. - nv, 2.) * b * .5;
  vec3 c = mix(dew, blood, red) + spec * (fr + .05) * mix(.35, 1., min(b, 1.)) +
           mix(vec3(.5, .7, .9), vec3(mix(.35, .10, dark)), red) * fr * b * .8;
  color = vec4(tone(c), 1.);
}
