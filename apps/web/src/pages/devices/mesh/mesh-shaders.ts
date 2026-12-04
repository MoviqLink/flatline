export const vertex = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in float style;
uniform mat4 projection;
uniform float pixels;
uniform int selected;
out float value;
flat out int focused;
void main() {
  gl_Position = projection * vec4(position, 1.0);
  value = style;
  focused = int(gl_VertexID == selected);
  float diameter = style < 0.5 ? 3.5 : (style > 2.5 ? 15.0 : 11.0);
  gl_PointSize = pixels * (focused == 1 ? 18.0 : diameter);
}
`;

export const fragment = `#version 300 es
precision highp float;
in float value;
flat in int focused;
uniform int renderPass;
uniform vec3 reporting;
uniform vec3 quiet;
uniform vec3 unknown;
uniform vec3 edge;
uniform vec3 highlight;
out vec4 color;

void main() {
  if (renderPass == 0) {
    float opacity = value < 0.5 ? 0.35 : 0.85;
    vec3 link = value < 0.5 ? edge : (value < 1.5 ? reporting : quiet);
    color = vec4(link * opacity, opacity);
    return;
  }
  bool known = value >= 0.5;
  if ((renderPass == 1 && (known || focused == 1)) ||
      (renderPass == 2 && (!known || focused == 1)) ||
      (renderPass == 3 && focused == 0)) discard;
  float radius = length(gl_PointCoord - 0.5);
  vec3 tone = !known ? unknown : (value < 1.5 ? reporting : quiet);
  float diameter = focused == 1 ? 18.0 : (!known ? 3.5 : (value > 2.5 ? 15.0 : 11.0));
  float coreRadius = (!known ? 1.15 : 2.15) / diameter;
  float core = 1.0 - smoothstep(coreRadius - 0.045, coreRadius + 0.05, radius);
  float alpha = known ? core : core * 0.32;
  vec3 rgb = mix(tone, vec3(1.0), core * (known ? 0.49 : 0.0));
  if (known) {
    float bloom = max(0.0, 1.0 - radius * 2.0);
    alpha = max(alpha, (value > 2.5 ? 0.70 : 0.53) * bloom * bloom);
  }
  vec3 premultiplied = rgb * alpha;
  if (focused == 1) {
    float ring = 1.0 - smoothstep(0.033, 0.070, abs(radius - 0.38));
    premultiplied = mix(premultiplied, highlight, ring);
    alpha = max(alpha, ring);
  }
  color = vec4(premultiplied, alpha);
}
`;
