export const QUE_FLUID_SKSL = `
uniform float u_time;
uniform float2 u_resolution;
uniform float4 c0;
uniform float4 c1;
uniform float4 c2;
uniform float4 c3;

float2 blobPosition(float i, float t) {
  float a = i * 0.37;
  float b = 0.6 + fract(i / 3.0) * 0.9;
  float c = 0.8 + fract((i + 1.0) / 4.0);
  return 0.5 + 0.5 * float2(sin(t * b + a), cos(t * c + a * 1.5));
}

half4 main(float2 fragCoord) {
  float2 vUV = fragCoord / u_resolution;
  const float distortion = 0.8;
  const float swirl = 0.1;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  float2 mid = float2(0.5 * aspect, 0.5);
  float2 uv = float2(vUV.x * aspect, vUV.y);
  float t = 0.2 * (u_time + 41.5);
  float radius = smoothstep(0.0, 1.0, length(uv - mid));
  float center = 1.0 - radius;
  for (int ii = 1; ii <= 2; ii++) {
    float i = float(ii);
    float sy = smoothstep(0.0, 1.0, uv.y);
    uv.x += distortion * center / i * sin(t + i * 0.4 * sy) * cos(0.2 * t + i * 2.4 * sy);
    uv.y += distortion * center / i * cos(t + i * 2.0 * smoothstep(0.0, 1.0, uv.x));
  }
  float2 d = uv - mid;
  float ang = -3.0 * swirl * radius;
  float s = sin(ang);
  float co = cos(ang);
  float2 rotated = float2(co * d.x + s * d.y, -s * d.x + co * d.y) + mid;
  float3 color = float3(0.0);
  float totalWeight = 0.0;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float2 pos = blobPosition(i < 4 ? fi : fi + 4.0, t);
    pos.x *= aspect;
    float2 delta = rotated - pos;
    float w = 1.0 / (pow(length(delta), 4.0) + 1e-3);
    float4 col = c0;
    if (i == 0 || i == 4) col = c0;
    else if (i == 1 || i == 5) col = c1;
    else if (i == 2 || i == 6) col = c2;
    else col = c3;
    color += col.rgb * col.a * w;
    totalWeight += w;
  }
  float dist = length(vUV - float2(0.5));
  color *= 0.65 + 0.35 * (1.0 - smoothstep(0.25, 0.85, dist));
  return half4(half3(color / max(totalWeight, 1e-4)), 1.0);
}
`

export const QUE_CLASSIC_SKSL = `
uniform shader albumMap;
uniform float u_time;
uniform float2 u_resolution;

half4 main(float2 fragCoord) {
  float2 vUV = fragCoord / u_resolution;
  float2 c = vUV - float2(0.35);
  float ang = -u_time * 0.24;
  float s = sin(ang);
  float co = cos(ang);
  float2 uv = float2(c.x * co - c.y * s, c.x * s + c.y * co) + float2(0.5);
  half4 color = albumMap.eval(uv * u_resolution);
  float dist = length(vUV - float2(0.5));
  color.rgb *= 0.65 + 0.35 * (1.0 - smoothstep(0.25, 0.85, dist));
  float dither = fract(52.9829189 * fract(dot(fragCoord, float2(0.06711056, 0.00583715)))) / 255.0 - 0.5 / 255.0;
  color.rgb += half3(dither);
  return color;
}
`

export const QUE_LYRIC_FILL_SKSL = `
uniform shader word;
uniform float itemWidthPx;
uniform float fillPx;
uniform float softnessPx;
uniform float unsungAlpha;
uniform float progressOpacity;
uniform float yOffset;
uniform float4 unsungColor;
uniform float4 progressColor;

half4 main(float2 p) {
  half4 c = word.eval(p - float2(0.0, yOffset));
  if (c.a < 1.0 / 255.0) {
    return half4(0.0);
  }
  float soft = max(softnessPx, 1.0);
  float m = smoothstep(fillPx - soft, fillPx, p.x);
  half4 dimmed = half4(unsungColor.rgb, c.a * unsungAlpha);
  half4 progress = half4(progressColor.rgb, c.a * progressOpacity);
  return mix(dimmed, progress, 1.0 - m);
}
`
