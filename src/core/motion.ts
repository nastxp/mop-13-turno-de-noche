/** Interpolación exponencial independiente de la frecuencia de dibujo. */
export function blend(rate: number, dt: number) {
  return -Math.expm1(-rate * dt);
}

export function approachAngle(angle: number, target: number, rate: number, dt: number) {
  const d = target - angle;
  return angle + Math.atan2(Math.sin(d), Math.cos(d)) * blend(rate, dt);
}

/** Zona muerta radial. Conserva todo el recorrido útil de una palanca analógica. */
export function stickStrength(radius: number) {
  return Math.max(0, Math.min(1, (radius - 0.12) / 0.88));
}

/** Solución de dv/dt = tracción × (objetivo - v), incluida la distancia recorrida. */
export function integrateAxis(v: number, target: number, traction: number, dt: number) {
  const dv = (target - v) * blend(traction, dt);
  return { speed: v + dv, distance: target * dt - dv / traction };
}

/** Longitud de un paso en casillas. La zancada se alarga al pasar a la carrera. */
export function stepLength(speed: number) {
  return (15 + 4 * Math.min(1, Math.max(0, (speed - 3.875) / 2.13))) / 16;
}

/** Una muestra de red atrasada deja de extrapolar de manera gradual. */
export function predictionTime(age: number) {
  const t = Math.max(0, age);
  if (t <= 0.055) return t;
  const f = Math.min(1, (t - 0.055) / 0.17);
  return 0.055 * (1 - f * f * (3 - 2 * f));
}
