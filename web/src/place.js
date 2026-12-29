const real = (value, most) => typeof value === "number" && Math.abs(value) <= most;
/** Where a map link should point, or null when a message holds no real place. */
export const mapLink = (spot) => (real(spot?.lat, 90) && real(spot?.lon, 180) ? `https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lon}` : null);
