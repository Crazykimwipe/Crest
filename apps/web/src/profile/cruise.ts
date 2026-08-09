/** design-spec §4.2: the absolute WPM-equivalent represented by 1.00×. */
export const DEFAULT_BASE_SPEED = 300;

export function baseSpeedToCruiseMultiplier(baseSpeed: number): number {
  return Number.isFinite(baseSpeed) && baseSpeed > 0
    ? baseSpeed / DEFAULT_BASE_SPEED
    : 1;
}

export function cruiseMultiplierToBaseSpeed(multiplier: number): number {
  return Number.isFinite(multiplier) && multiplier > 0
    ? DEFAULT_BASE_SPEED * multiplier
    : DEFAULT_BASE_SPEED;
}

export function baseSpeedAfterSession(
  previousBaseSpeed: number,
  finalMultiplier: number,
  completed: boolean,
): number {
  return completed ? cruiseMultiplierToBaseSpeed(finalMultiplier) : previousBaseSpeed;
}
