

'use server';

/**
 * @fileOverview A flow for users to book tickets for a specific route, with segment-based seat allocation.
 *
 * - bookTicket - A function that takes booking details and processes it.
 * - BookTicketInput - The input type for the bookTicket function.
 * - BookTicketOutput - The return type for the bookTicket function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { db } from '@/lib/firebase';
import {
  collection,
  doc,
  setDoc,
  serverTimestamp,
  getDoc,
  query,
  where,
  getDocs,
  runTransaction,
  writeBatch,
  DocumentReference,
  DocumentSnapshot,
} from 'firebase/firestore';
import type { Route } from '@/lib/types';


const BookTicketInputSchema = z.object({
  routeId: z.string().describe('The ID of the route being booked.'),
  routeName: z.string().describe('The name of the route being booked.'),
  userId: z.string().describe('The ID of the user booking the ticket.'),
  numberOfTickets: z
    .number()
    .int()
    .min(1)
    .max(10)
    .describe('The number of tickets to book.'),
  totalFare: z.number().describe('The total fare for the booking.'),
  driverName: z.string().describe("The driver's name for the route."),
  busNumber: z.string().describe('The bus number for the route.'),
  departureTime: z.string().describe('The departure time for the journey.'),
  arrivalTime: z.string().describe('The arrival time for the journey.'),
  startStopId: z.string().describe('The ID of the starting stop.'),
  endStopId: z.string().describe('The ID of the ending stop.'),
  ac: z.enum(['AC', 'Non-AC']).describe('Whether the bus is AC or Non-AC.'),
});
export type BookTicketInput = z.infer<typeof BookTicketInputSchema>;

const BookTicketOutputSchema = z.object({
  confirmationMessage: z.string().describe(
    'A friendly confirmation message to be shown to the user, including the booking ID (PNR) and seat numbers.'
  ),
  pnr: z.string().describe('The PNR (booking ID) of the newly created booking.'),
  seatNumbers: z.array(z.string()).describe('The assigned seat numbers.'),
});
export type BookTicketOutput = z.infer<typeof BookTicketOutputSchema>;

export async function bookTicket(
  input: BookTicketInput
): Promise<BookTicketOutput> {
  return bookTicketFlow(input);
}

const bookTicketFlow = ai.defineFlow(
  {
    name: 'bookTicketFlow',
    inputSchema: BookTicketInputSchema,
    outputSchema: BookTicketOutputSchema,
  },
  async (input) => {
    // 1. Generate a unique 10-digit PNR for the entire booking
    const generateUniquePnr = async (): Promise<string> => {
      let pnr: string;
      let isUnique = false;
      const bookingsRef = collection(db, 'bookings');
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

      while (!isUnique) {
        let result = '';
        for (let i = 0; i < 10; i++) {
          result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        pnr = result;
        const docToCheck = doc(bookingsRef, pnr);
        const snapshot = await getDoc(docToCheck);
        if (!snapshot.exists()) {
          isUnique = true;
        }
      }
      return pnr!;
    };
    const pnr = await generateUniquePnr();
    
    // 2. Find an active journey for the given route
    const journeysQuery = query(
        collection(db, "journeys"),
        where("routeId", "==", input.routeId),
        where("status", "in", ["in-progress", "delayed"])
    );
    const journeysSnapshot = await getDocs(journeysQuery);
    if (journeysSnapshot.empty) {
        throw new Error("No active journey found for this route. Please try again later.");
    }
    const journey = journeysSnapshot.docs[0]; // Assume one active journey per route for simplicity
    const journeyId = journey.id;


    // 3. Find available seats using a transaction
    const assignedSeats: string[] = await runTransaction(db, async (transaction) => {
        const routeRequestRef = doc(db, 'driverRequests', input.routeId);
        const routeRequestSnap = await transaction.get(routeRequestRef); // READ 1
        if (!routeRequestSnap.exists()) {
            throw new Error("Route information not found!");
        }
        const routeData = routeRequestSnap.data();
        const totalSeats = routeData.totalSeats as number;
        const routeStops = routeData.stops as { id: string; name: string }[];
        
        const bookingStartIndex = routeStops.findIndex(s => s.id === input.startStopId);
        const bookingEndIndex = routeStops.findIndex(s => s.id === input.endStopId);
        
        if (bookingStartIndex === -1 || bookingEndIndex === -1 || bookingEndIndex <= bookingStartIndex) {
            throw new Error("Invalid start or end stop for this route.");
        }

        const foundSeats: string[] = [];
        const seatReservations: {
            ref: DocumentReference;
            snap: DocumentSnapshot;
            seatNumber: string;
        }[] = [];


        // Phase 1: READ all seat documents first
        for (let i = 1; i <= totalSeats && foundSeats.length < input.numberOfTickets; i++) {
            const seatNumber = `${i}`;
            const seatAssignmentRef = doc(db, "seatAssignments", `${journeyId}_SEAT-${seatNumber}`);
            const seatSnap = await transaction.get(seatAssignmentRef); // READ 2...N
            
            let isSeatAvailable = true;
            if (seatSnap.exists()) {
                const seatData = seatSnap.data();
                // Check for overlapping segments
                for (const segment of seatData.segments) {
                    const segmentStartIndex = routeStops.findIndex(s => s.id === segment.startStopId);
                    const segmentEndIndex = routeStops.findIndex(s => s.id === segment.endStopId);

                    // Overlap condition:
                    // (bookingStart < segmentEnd) and (segmentStart < bookingEnd)
                    if (bookingStartIndex < segmentEndIndex && segmentStartIndex < bookingEndIndex) {
                        isSeatAvailable = false;
                        break;
                    }
                }
            }

            if (isSeatAvailable) {
                foundSeats.push(seatNumber);
                seatReservations.push({ ref: seatAssignmentRef, snap: seatSnap, seatNumber });
            }
        }

        if (foundSeats.length < input.numberOfTickets) {
            throw new Error("Not enough seats available for the selected journey segment.");
        }

        // Phase 2: WRITE all seat documents
        for (const reservation of seatReservations) {
             const newSegment = {
                startStopId: input.startStopId,
                endStopId: input.endStopId,
                bookingId: pnr,
            };

            if (reservation.snap.exists()) {
                 transaction.update(reservation.ref, { // WRITE
                    segments: [...reservation.snap.data().segments, newSegment]
                });
            } else {
                 transaction.set(reservation.ref, { // WRITE
                    journeyId: journeyId,
                    routeId: input.routeId,
                    seatNumber: `SEAT-${reservation.seatNumber}`,
                    segments: [newSegment]
                });
            }
        }
        
        return foundSeats;
    });

    // 4. Save booking to Firestore
    const bookingRef = doc(db, 'bookings', pnr);
    await setDoc(bookingRef, {
      ...input,
      pnr: pnr,
      seatNumber: assignedSeats.join(', '), // Store all seats as a string
      status: 'confirmed',
      bookedAt: serverTimestamp(),
      journeyId: journeyId,
    });
    
    let confirmationMessage: string;
    
    try {
        // 5. Use an AI prompt to generate a friendly confirmation message
        const prompt = ai.definePrompt({
            name: 'bookingConfirmationPrompt',
            input: { schema: z.object({ 
                routeName: z.string(), 
                numberOfTickets: z.number(), 
                pnr: z.string(), 
                totalFare: z.number(), 
                seatNumbers: z.array(z.string()) 
            }) },
            output: { schema: z.object({ confirmationMessage: z.string() }) },
            prompt: `A user has successfully booked {{numberOfTickets}} ticket(s) for the route "{{routeName}}". Their PNR is {{pnr}} and their seat(s) are {{seatNumbers}}. The total fare paid is ₹{{totalFare}}. If the fare is 0, do not mention the price. Generate a friendly confirmation message for this booking and mention the PNR and all seat numbers.`,
        });

        const {output} = await prompt({
            routeName: input.routeName,
            numberOfTickets: input.numberOfTickets,
            pnr,
            totalFare: input.totalFare,
            seatNumbers: assignedSeats,
        });

        confirmationMessage = output!.confirmationMessage;

    } catch (error) {
        console.error("AI confirmation message failed, generating a fallback message.", error);
        const fareText = input.totalFare > 0 ? ` of ₹${input.totalFare.toFixed(2)}` : '';
        confirmationMessage = `Your booking for ${input.routeName} is confirmed! Your PNR is ${pnr} and your seat(s) are ${assignedSeats.join(', ')}. We have received your payment${fareText}. Thank you for choosing SafarSync.`;
    }


    return {
        confirmationMessage: confirmationMessage,
        pnr,
        seatNumbers: assignedSeats
    };
  }
);
