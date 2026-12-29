/** What the Play button does. At the end of a scenario, Play starts it again. */
export const togglePlay = (
  now: { readonly playing: boolean; readonly t: number },
  durationS: number,
): { readonly playing: boolean; readonly t: number } =>
  now.playing ? { playing: false, t: now.t } : { playing: true, t: now.t >= durationS ? 0 : now.t };
