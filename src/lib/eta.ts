// Delivery ETA = dish prep time + travel time from restaurant to customer.
// Travel assumes an average city speed of 20 km/h (3 minutes per km)
// plus 5 minutes for pickup and handover.

const EARTH_RADIUS_KM = 6371;
const AVG_SPEED_KMPH = 20;
const HANDOVER_MINUTES = 5;

type Point = { lat: number; lng: number };

// Straight-line distance between two points on the Earth (haversine formula)
export function distanceKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function travelMinutes(km: number): number {
  return Math.ceil((km / AVG_SPEED_KMPH) * 60) + HANDOVER_MINUTES;
}

export function etaMinutes(prepMinutes: number, km: number): number {
  return prepMinutes + travelMinutes(km);
}