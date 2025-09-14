
// This file is now deprecated for the main application logic,
// as data is fetched directly from Firestore.
// It is kept here for reference or for fallback testing purposes.

import type { Vehicle, Route, Stop, Coordinates } from './types';

const amritsarStops: Stop[] = [
  { id: 'ASR-STOP-1', name: 'Golden Temple', location: { lat: 31.6200, lng: 74.8765 } },
  { id: 'ASR-STOP-2', name: 'Jallianwala Bagh', location: { lat: 31.6207, lng: 74.8801 } },
  { id: 'ASR-STOP-3', name: 'Amritsar Bus Stand', location: { lat: 31.6366, lng: 74.8754 } },
  { id: 'ASR-STOP-4', name: 'Railway Station', location: { lat: 31.6499, lng: 74.8614 } },
];

const ludhianaStops: Stop[] = [
  { id: 'LDH-STOP-1', name: 'Ludhiana Railway Station', location: { lat: 30.9110, lng: 75.8516 } },
  { id: 'LDH-STOP-2', name: 'Chaura Bazaar', location: { lat: 30.9062, lng: 75.8560 } },
  { id: 'LDH-STOP-3', name: 'PAU Gate 1', location: { lat: 30.8969, lng: 75.8166 } },
  { id: 'LDH-STOP-4', name: 'Samrala Chowk', location: { lat: 30.9084, lng: 75.8757 } },
];

export const routes: Route[] = [
  {
    id: 'ASR-R1',
    name: 'Golden Temple Express',
    stops: amritsarStops,
    price: 5.75, // price per km after admin margin
    path: [
      { lat: 31.6200, lng: 74.8765 },
      { lat: 31.6207, lng: 74.8801 },
      { lat: 31.6250, lng: 74.8780 },
      { lat: 31.6366, lng: 74.8754 },
      { lat: 31.6450, lng: 74.8700 },
      { lat: 31.6499, lng: 74.8614 },
    ],
  },
  {
    id: 'LDH-R1',
    name: 'Ludhiana City Circular',
    stops: ludhianaStops,
    price: 8.05, // price per km after admin margin
    path: [
      { lat: 30.9110, lng: 75.8516 },
      { lat: 30.9080, lng: 75.8550 },
      { lat: 30.9062, lng: 75.8560 },
      { lat: 30.9075, lng: 75.8650 },
      { lat: 30.9084, lng: 75.8757 },
      { lat: 30.9000, lng: 75.8600 },
      { lat: 30.8969, lng: 75.8166 },
      { lat: 30.9050, lng: 75.8200 },
    ],
  },
];

export const vehicles: Vehicle[] = [
  {
    id: 'VH-123',
    routeId: 'ASR-R1',
    location: routes[0].path[0],
    status: 'On Time',
    delayMinutes: 0,
  },
  {
    id: 'VH-456',
    routeId: 'LDH-R1',
    location: routes[1].path[2],
    status: 'Delayed',
    delayMinutes: 8,
  },
  {
    id: 'VH-789',
    routeId: 'ASR-R1',
    location: routes[0].path[3],
    status: 'On Time',
    delayMinutes: 0,
  },
];
