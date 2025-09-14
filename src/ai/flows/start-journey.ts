
'use server';

/**
 * @fileOverview A flow for a driver to start a journey, generating a tracking ID and a passenger list.
 *
 * - startJourney - A function that initiates a new journey.
 * - StartJourneyInput - The input type for the startJourney function.
 * - StartJourneyOutput - The return type for the startJourney function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, doc, setDoc, getDoc } from 'firebase/firestore';

const StartJourneyInputSchema = z.object({
  driverUid: z.string().describe("The UID of the driver starting the journey."),
  routeId: z.string().describe("The ID of the route for the journey."),
  startLocation: z.object({
      lat: z.number(),
      lng: z.number(),
  }).describe("The starting location of the driver.")
});
export type StartJourneyInput = z.infer<typeof StartJourneyInputSchema>;

const PassengerSchema = z.object({
    pnr: z.string(),
    userName: z.string(),
    seatNumber: z.string(),
});

const StartJourneyOutputSchema = z.object({
  trackingId: z.string().describe('A unique, human-readable ID for tracking this journey.'),
  journeyId: z.string().describe('The Firestore document ID for this journey.'),
  routeId: z.string().describe('The ID of the route associated with this journey.'),
  passengers: z.array(PassengerSchema).describe('A list of passengers for this journey.'),
});
export type StartJourneyOutput = z.infer<typeof StartJourneyOutputSchema>;

export async function startJourney(
  input: StartJourneyInput
): Promise<StartJourneyOutput> {
  return startJourneyFlow(input);
}


const startJourneyFlow = ai.defineFlow(
  {
    name: 'startJourneyFlow',
    inputSchema: StartJourneyInputSchema,
    outputSchema: StartJourneyOutputSchema,
  },
  async ({ driverUid, routeId, startLocation }) => {
    // 1. Generate a unique, human-readable Tracking ID
    const generateTrackingId = (): string => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789';
        let result = '';
        for (let i = 0; i < 6; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    };
    const trackingId = generateTrackingId();

    // 2. Create a new journey document in Firestore
    const journeyRef = await addDoc(collection(db, 'journeys'), {
      driverUid,
      routeId,
      trackingId,
      startTime: serverTimestamp(),
      status: 'in-progress',
      currentLocation: startLocation,
      delayInMinutes: 0,
    });
    
    // 3. Fetch all confirmed bookings for this route for the upcoming journey
    // In a real app, you'd filter by a specific journey time, but for now we'll fetch all.
    const bookingsQuery = query(
        collection(db, "bookings"),
        where("routeId", "==", routeId),
        where("status", "==", "confirmed"),
        where("journeyId", "==", journeyRef.id) // Only passengers for this specific journey
    );
    const bookingsSnapshot = await getDocs(bookingsQuery);
    
    const passengers: z.infer<typeof PassengerSchema>[] = [];
    
    // 4. Create passenger list with user details
    for (const bookingDoc of bookingsSnapshot.docs) {
        const bookingData = bookingDoc.data();
        let userName = "Unknown User";
        if (bookingData.userId) {
            const userSnap = await getDoc(doc(db, "users", bookingData.userId));
            if (userSnap.exists()) {
                userName = userSnap.data().name || userName;
            }
        }
        passengers.push({
            pnr: bookingData.pnr,
            userName: userName,
            seatNumber: bookingData.seatNumber || `N/A`,
        });
    }
    
    return {
        trackingId,
        journeyId: journeyRef.id,
        routeId,
        passengers,
    };
  }
);
