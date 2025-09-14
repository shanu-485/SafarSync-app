

export type Coordinates = {
  lat: number;
  lng: number;
};

export type Stop = {
  id: string;
  name: string;
  location: Coordinates;
};

export type Route = {
  id: string;
  name: string;
  path: Coordinates[];
  stops: Stop[];
  price: number; // This will now represent the FINAL price (driver price + admin margin)
  totalSeats: number;
  driverName: string;
  busNumber: string;
  driverUid: string;
  departureTime: string;
  arrivalTime: string;
  ac: 'AC' | 'Non-AC';
};

export type Vehicle = {
  id:string;
  routeId: string;
  location: Coordinates;
  status: "On Time" | "Delayed" | "Early";
  delayMinutes: number;
};

export type Booking = {
    id: string;
    pnr: string; // The 10-digit PNR
    userId: string;
    routeId: string;
    routeName: string;
    numberOfTickets: number;
    totalFare: number;
    status: 'confirmed' | 'pending' | 'cancelled';
    driverName: string;
    busNumber: string;
    departureTime: string;
    arrivalTime: string;
    bookedAt: {
        seconds: number;
        nanoseconds: number;
    } | null;
    seatNumber?: string;
    startStopId: string;
    endStopId: string;
    ac: 'AC' | 'Non-AC';
}

export type Journey = {
    id: string;
    trackingId: string;
    routeId: string;
    driverUid: string;
    status: 'in-progress' | 'delayed' | 'completed';
    delayInMinutes: number;
    startTime: {
        seconds: number;
        nanoseconds: number;
    } | null;
     currentLocation: Coordinates;
}

export interface SeatSegment {
  startStopId: string;
  endStopId: string;
  bookingId: string;
}

export interface SeatAssignment {
  id: string; // Composite ID: {journeyId}_{seatNumber}
  journeyId: string;
  routeId: string;
  seatNumber: string; // e.g., "SEAT-1"
  segments: SeatSegment[];
}

export interface Incident {
  id: string;
  incidentType: string;
  description: string;
  userId: string;
  vehicleId?: string;
  status: 'new' | 'resolved';
  reportedAt: {
      seconds: number;
      nanoseconds: number;
  } | null;
  adminReply?: string;
  resolvedAt?: {
      seconds: number;
      nanoseconds: number;
  } | null;
}
