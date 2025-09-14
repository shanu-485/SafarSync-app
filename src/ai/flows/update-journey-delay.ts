'use server';

/**
 * @fileOverview A flow for a driver to report a delay for an in-progress journey.
 *
 * - updateJourneyDelay - A function that updates a journey's delay status.
 * - UpdateJourneyDelayInput - The input type for the updateJourneyDelay function.
 * - UpdateJourneyDelayOutput - The return type for the updateJourneyDelay function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { db } from '@/lib/firebase';
import { doc, updateDoc, getDoc } from 'firebase/firestore';


const UpdateJourneyDelayInputSchema = z.object({
  journeyId: z.string().describe("The Firestore document ID of the journey to update."),
  delayInMinutes: z.number().int().min(0).describe("The total delay in minutes for the journey."),
});
export type UpdateJourneyDelayInput = z.infer<typeof UpdateJourneyDelayInputSchema>;

const UpdateJourneyDelayOutputSchema = z.object({
  success: z.boolean().describe("Whether the update was successful."),
  message: z.string().describe("A confirmation or error message."),
});
export type UpdateJourneyDelayOutput = z.infer<typeof UpdateJourneyDelayOutputSchema>;

export async function updateJourneyDelay(
  input: UpdateJourneyDelayInput
): Promise<UpdateJourneyDelayOutput> {
  return updateJourneyDelayFlow(input);
}


const updateJourneyDelayFlow = ai.defineFlow(
  {
    name: 'updateJourneyDelayFlow',
    inputSchema: UpdateJourneyDelayInputSchema,
    outputSchema: UpdateJourneyDelayOutputSchema,
  },
  async ({ journeyId, delayInMinutes }) => {
    try {
        const journeyRef = doc(db, "journeys", journeyId);
        const journeySnap = await getDoc(journeyRef);

        if (!journeySnap.exists()) {
            return { success: false, message: "Journey not found." };
        }

        await updateDoc(journeyRef, { 
            delayInMinutes: delayInMinutes,
            status: delayInMinutes > 0 ? 'delayed' : 'in-progress',
        });

        return { success: true, message: `Journey delay successfully updated to ${delayInMinutes} minutes.` };

    } catch (error) {
        console.error("Error updating journey delay:", error);
        return { success: false, message: "An error occurred while updating the delay. Please try again."};
    }
  }
);
