/** Cuándo se puede avisar. Todo se mide en hora argentina. */
const firstHour = 10;
const lastHour = 21;
const maxHoldSeconds = 4 * 60 * 60;

const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function argentinaTime(date: Date) {
  const part = Object.fromEntries(
    clock.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return {
    day: `${part.year}-${part.month}-${part.day}`,
    hour: Number(part.hour),
    seconds:
      Number(part.hour) * 3600 + Number(part.minute) * 60 + Number(part.second),
  };
}

/** De 10:00 a 20:59. */
export function isSendingHour(now: Date) {
  const { hour } = argentinaTime(now);
  return hour >= firstHour && hour < lastHour;
}

export function wasSentToday(lastSentAt: Date | null, now: Date) {
  return Boolean(
    lastSentAt && argentinaTime(lastSentAt).day === argentinaTime(now).day,
  );
}

/**
 * Cuánto guarda el servicio push un aviso si el celular no está disponible.
 * Nunca más allá de las 21, para que no llegue de madrugada.
 */
export function holdSeconds(now: Date) {
  const untilClose = lastHour * 3600 - argentinaTime(now).seconds;
  return Math.max(0, Math.min(maxHoldSeconds, untilClose));
}
