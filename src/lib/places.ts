import type { LatLon } from './coords'

export interface Place extends LatLon {
  id: string
  /** Suggested zoom (>= 15.5 so 3D buildings are visible). */
  zoom: number
}

// Coordinates are city-centre points checked against OpenFreeMap tiles for rich building heights.
export const PLACES: Place[] = [
  { id: 'nyc', lat: 40.758, lon: -73.9855, zoom: 16 },
  { id: 'barcelona', lat: 41.3917, lon: 2.1649, zoom: 16 },
  { id: 'santiago', lat: -33.4172, lon: -70.6064, zoom: 16 },
  { id: 'dubai', lat: 25.1972, lon: 55.2744, zoom: 16 },
  { id: 'minneapolis', lat: 44.9778, lon: -93.265, zoom: 16 },
]
