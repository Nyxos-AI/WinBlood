in vec3 N, P;
in float thick;
out vec4 color;
void main() {
  vec3 n = normalize(N);
  float nv = max(n.z, 0.);
  vec3 r = reflect(vec3(0, 0, -1), n);
  vec2 p = r.xy / (1. + max(r.z, -.6));
  // The room behind shines through, upside down and brightest at the thin rim.
  float through = smoothstep(.95, -.9, n.y) * (.35 + .65 * (1. - nv)), body = exp(-nv * 3.2);
  vec3 room = mix(vec3(1., .93, .92), vec3(.34, .10, .12), dark);
  vec3 c = vec3(.050, .0, .004) + vec3(.60, .006, .014) * through * mix(1., .75, dark) +
           room * vec3(.85, .05, .05) * body * .30;
  float fr = .045 + .955 * pow(1. - nv, 5.);
  c += (box(p, vec2(-.26, .50), vec2(.13, .10), .025) * 5. +
        box(p, vec2(.60, .06), vec2(.03, .30), .03) * 1.6) *
           (fr + .06) +
       mix(vec3(.10, .002, .005), room * .55, smoothstep(-.3, .8, r.y)) * fr;
  color = vec4(tone(c), 1.);
}
