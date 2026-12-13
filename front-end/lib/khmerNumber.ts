const khmerDigits = "០១២៣៤៥៦៧៨៩";

/** 12 → "១២". */
export const khmerNumber = (n: number): string =>
  String(n).replace(/[0-9]/g, (d) => khmerDigits[Number(d)]);
