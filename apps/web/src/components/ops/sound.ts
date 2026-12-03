"use client";
/** Short notification chimes via WebAudio (no asset files; works offline). */
let ctx: AudioContext | null = null;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}

export function chime(kind: "order" | "call" | "bill" | "alert" = "order") {
  try {
    unlockAudio();
    if (!ctx) return;
    const notes = { order: [880, 1320], call: [660, 880, 660], bill: [523, 784], alert: [440, 330, 440, 330] }[kind];
    let t = ctx.currentTime;
    for (const f of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.24);
      t += 0.18;
    }
    navigator.vibrate?.(kind === "alert" ? [120, 60, 120] : 80);
  } catch {
    /* audio not available */
  }
}
