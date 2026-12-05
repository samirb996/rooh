/**
 * Pure Qibla & Compass Astronomical/Sensor Math Engine.
 * Handles:
 * 1. Exact Haversine distance to the Sacred Kaaba & Haram courtyard proximity check
 * 2. Shortest-path circular angle math & continuous unwrapped CSS dial rotation (prevents 359° -> 1° spin bugs)
 * 3. W3C DeviceOrientation (iOS webkitCompassHeading + Android absolute/relative Euler) &
 *    W3C AbsoluteOrientationSensor quaternion -> screen-compensated compass heading
 * 4. Real-time offline Solar Azimuth & Altitude computation (so users can verify Qibla by the Sun
 *    even inside restricted iframes or uncalibrated magnetometers)
 */

export const KAABA_LATITUDE = 21.4225241;
export const KAABA_LONGITUDE = 39.8261818;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_RADIUS_KM = 6371.0088;

export function normalizeDegrees(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((deg % 360) + 360) % 360;
}

/**
 * Returns the signed shortest angular difference `(toDeg - fromDeg)` in `[-180, 180)`.
 * Positive => clockwise (turn right); Negative => counter-clockwise (turn left).
 */
export function shortestSignedAngleDiff(fromDeg: number, toDeg: number): number {
  const diff = normalizeDegrees(toDeg - fromDeg + 180) - 180;
  return Math.round(diff * 10) / 10;
}

/**
 * Smoothly steps a continuous CSS rotation angle (unbounded degrees) toward `nextNormalizedDeg`
 * along the shortest arc so crossing 0°/360° never causes a 358° backward spin.
 */
export function stepUnwrappedAngle(prevUnwrappedDeg: number, nextNormalizedDeg: number): number {
  const currentNorm = normalizeDegrees(prevUnwrappedDeg);
  const delta = shortestSignedAngleDiff(currentNorm, nextNormalizedDeg);
  return Math.round((prevUnwrappedDeg + delta) * 10) / 10;
}

/**
 * Great-circle Haversine distance from `(latitude, longitude)` to the Sacred Kaaba in kilometers.
 */
export function computeDistanceToKaabaKm(latitude: number, longitude: number): number {
  const dLat = (KAABA_LATITUDE - latitude) * DEG_TO_RAD;
  const dLng = (KAABA_LONGITUDE - longitude) * DEG_TO_RAD;
  const lat1 = latitude * DEG_TO_RAD;
  const lat2 = KAABA_LATITUDE * DEG_TO_RAD;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_KM * c;
}

/**
 * Returns true if the coordinates are right inside Al-Masjid Al-Haram (< 0.45 km from Kaaba).
 */
export function isInsideSacredMosque(latitude: number, longitude: number): boolean {
  return computeDistanceToKaabaKm(latitude, longitude) < 0.45;
}

export interface OrientationEventInput {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute?: boolean;
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
  screenOrientationAngle?: number;
}

export interface ExtractedCompassReading {
  headingDeg: number;
  isAbsolute: boolean;
  accuracyDeg: number | null;
}

/**
 * Extracts a screen-compensated clockwise compass heading (0° = North, 90° = East)
 * from iOS Safari (`webkitCompassHeading`) or Android/W3C `DeviceOrientationEvent`.
 */
export function extractCompassHeading(input: OrientationEventInput): ExtractedCompassReading | null {
  const screenAngle = Number.isFinite(input.screenOrientationAngle)
    ? (input.screenOrientationAngle as number)
    : 0;

  // 1. iOS Safari / WebKit calibrated magnetic/true compass heading
  if (
    typeof input.webkitCompassHeading === 'number' &&
    Number.isFinite(input.webkitCompassHeading) &&
    input.webkitCompassHeading >= 0
  ) {
    const accuracy =
      typeof input.webkitCompassAccuracy === 'number' && input.webkitCompassAccuracy >= 0
        ? Math.round(input.webkitCompassAccuracy)
        : null;
    return {
      headingDeg: Math.round(normalizeDegrees(input.webkitCompassHeading + screenAngle) * 10) / 10,
      isAbsolute: true,
      accuracyDeg: accuracy,
    };
  }

  // 2. Standard W3C / Android Euler angles (alpha, beta, gamma)
  if (typeof input.alpha === 'number' && Number.isFinite(input.alpha)) {
    const alpha = input.alpha;
    const beta = typeof input.beta === 'number' && Number.isFinite(input.beta) ? input.beta : 0;
    const gamma = typeof input.gamma === 'number' && Number.isFinite(input.gamma) ? input.gamma : 0;

    let rawHeading: number;

    // When phone is held nearly upright (> 65° tilt), project forward camera axis (-Z_device) onto horizontal ENU plane
    if (Math.abs(beta) > 65) {
      const x = beta * DEG_TO_RAD;
      const y = gamma * DEG_TO_RAD;
      const z = alpha * DEG_TO_RAD;
      const cX = Math.cos(x);
      const cY = Math.cos(y);
      const cZ = Math.cos(z);
      const sX = Math.sin(x);
      const sY = Math.sin(y);
      const sZ = Math.sin(z);
      const vx = -cZ * sY - sZ * sX * cY;
      const vy = -sZ * sY + cZ * sX * cY;
      rawHeading = Math.atan2(vx, vy) * RAD_TO_DEG;
    } else {
      // Flat or naturally tilted in hand (< 65°): project top edge (+Y_device) onto horizontal ENU plane
      // R_z(alpha) * R_x(beta) * [0, 1, 0]^T = [-sin(alpha)*cos(beta), cos(alpha)*cos(beta), sin(beta)]
      const cosBeta = Math.cos(beta * DEG_TO_RAD);
      const east = -Math.sin(alpha * DEG_TO_RAD) * cosBeta;
      const north = Math.cos(alpha * DEG_TO_RAD) * cosBeta;
      rawHeading = Math.atan2(east, north) * RAD_TO_DEG;
    }

    return {
      headingDeg: Math.round(normalizeDegrees(rawHeading + screenAngle) * 10) / 10,
      isAbsolute: Boolean(input.absolute),
      accuracyDeg: null,
    };
  }

  return null;
}

/**
 * Converts a W3C `AbsoluteOrientationSensor` quaternion `[x, y, z, w]` (Device -> Earth ENU)
 * into a clockwise compass heading from True/Magnetic North (0°..360°), honoring screen rotation.
 */
export function headingFromQuaternion(
  quaternion: readonly number[],
  screenOrientationAngle = 0
): number | null {
  if (!Array.isArray(quaternion) || quaternion.length < 4) return null;
  const [qx, qy, qz, qw] = quaternion;
  if (
    !Number.isFinite(qx) ||
    !Number.isFinite(qy) ||
    !Number.isFinite(qz) ||
    !Number.isFinite(qw)
  ) {
    return null;
  }

  // Rotate device +Y axis [0, 1, 0] into ENU using q * v * q^-1:
  const eastY = 2 * (qx * qy - qw * qz);
  const northY = 1 - 2 * (qx * qx + qz * qz);
  const upY = 2 * (qy * qz + qw * qx);

  let headingDeg: number;
  // If phone is held nearly vertical (|upY| > 0.92), use forward -Z axis [0, 0, -1]
  if (Math.abs(upY) > 0.92) {
    const eastNegZ = -2 * (qx * qz + qw * qy);
    const northNegZ = -2 * (qy * qz - qw * qx);
    headingDeg = Math.atan2(eastNegZ, northNegZ) * RAD_TO_DEG;
  } else {
    headingDeg = Math.atan2(eastY, northY) * RAD_TO_DEG;
  }

  return Math.round(normalizeDegrees(headingDeg + screenOrientationAngle) * 10) / 10;
}

export interface SolarPosition {
  azimuthDeg: number; // 0° = North, 90° = East, 180° = South, 270° = West
  altitudeDeg: number; // > 0° during daytime
  isDaylight: boolean;
}

/**
 * Computes real-time Solar Azimuth & Altitude offline for `(date, latitude, longitude)`
 * using standard NOAA astronomical equations (~0.2° accuracy).
 * Enables physical Sun-alignment Qibla verification when magnetometers are uncalibrated or blocked.
 */
export function computeSolarPosition(
  date: Date,
  latitude: number,
  longitude: number
): SolarPosition {
  // Julian Day from Unix epoch
  const jd = date.getTime() / 86_400_000 + 2440587.5;
  const n = jd - 2451545.0; // Days since J2000.0

  // Mean longitude & mean anomaly of the Sun (degrees)
  const meanLong = normalizeDegrees(280.46 + 0.9856474 * n);
  const meanAnomalyRad = normalizeDegrees(357.528 + 0.9856003 * n) * DEG_TO_RAD;

  // Ecliptic longitude & obliquity
  const eclipticLongRad =
    normalizeDegrees(
      meanLong + 1.915 * Math.sin(meanAnomalyRad) + 0.02 * Math.sin(2 * meanAnomalyRad)
    ) * DEG_TO_RAD;
  const obliquityRad = (23.439 - 0.0000004 * n) * DEG_TO_RAD;

  // Right ascension & declination
  const sinDec = Math.sin(obliquityRad) * Math.sin(eclipticLongRad);
  const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const raRad = Math.atan2(
    Math.cos(obliquityRad) * Math.sin(eclipticLongRad),
    Math.cos(eclipticLongRad)
  );

  // Greenwich Mean Sidereal Time -> Local Sidereal Time -> Hour Angle
  const gmstDeg = normalizeDegrees(280.46061837 + 360.98564736629 * n);
  const lstRad = normalizeDegrees(gmstDeg + longitude) * DEG_TO_RAD;
  const hourAngleRad = lstRad - raRad;

  const latRad = latitude * DEG_TO_RAD;
  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourAngleRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  // Azimuth clockwise from True North
  const y = -Math.sin(hourAngleRad) * Math.cos(decRad);
  const x =
    Math.sin(decRad) * Math.cos(latRad) -
    Math.cos(decRad) * Math.sin(latRad) * Math.cos(hourAngleRad);
  const azimuthDeg = Math.round(normalizeDegrees(Math.atan2(y, x) * RAD_TO_DEG) * 10) / 10;
  const altitudeDeg = Math.round(altRad * RAD_TO_DEG * 10) / 10;

  return {
    azimuthDeg,
    altitudeDeg,
    isDaylight: altitudeDeg > 0,
  };
}
