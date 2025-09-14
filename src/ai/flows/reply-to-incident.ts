
'use server';

/**
 * @fileOverview A flow for an admin to reply to a user's incident report.
 *
 * - replyToIncident - A function that saves a reply and resolves the incident.
 * - ReplyToIncidentInput - The input type for the replyToIncident function.
 * - ReplyToIncidentOutput - The return type for the replyToIncident function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { db } from '@/lib/firebase';
import { doc, updateDoc, getDoc } from 'firebase/firestore';

const ReplyToIncidentInputSchema = z.object({
  incidentId: z.string().describe("The Firestore document ID of the incident to reply to."),
  replyMessage: z.string().min(1, "Reply message cannot be empty.").describe("The admin's reply message to the user."),
  userId: z.string().describe("The ID of the user who reported the incident."),
});
export type ReplyToIncidentInput = z.infer<typeof ReplyToIncidentInputSchema>;

const ReplyToIncidentOutputSchema = z.object({
  success: z.boolean().describe("Whether the reply was successfully sent and the incident resolved."),
  message: z.string().describe("A confirmation or error message."),
});
export type ReplyToIncidentOutput = z.infer<typeof ReplyToIncidentOutputSchema>;

export async function replyToIncident(
  input: ReplyToIncidentInput
): Promise<ReplyToIncidentOutput> {
  return replyToIncidentFlow(input);
}


const replyToIncidentFlow = ai.defineFlow(
  {
    name: 'replyToIncidentFlow',
    inputSchema: ReplyToIncidentInputSchema,
    outputSchema: ReplyToIncidentOutputSchema,
  },
  async ({ incidentId, replyMessage, userId }) => {
    try {
        const incidentRef = doc(db, "incidents", incidentId);
        const incidentSnap = await getDoc(incidentRef);

        if (!incidentSnap.exists()) {
            return { success: false, message: "Incident not found." };
        }

        // Update the incident document with the reply and change status to 'resolved'
        await updateDoc(incidentRef, { 
            adminReply: replyMessage,
            status: 'resolved',
            resolvedAt: new Date(),
        });
        
        // In a real application, this is where you would trigger a push notification, email, or SMS to the user.
        // For this app, the user's notification hook will pick up the change to the incident document.
        console.log(`A reply has been sent to user ${userId} for incident ${incidentId}.`);

        return { success: true, message: `Reply sent and incident ${incidentId} resolved.` };

    } catch (error) {
        console.error("Error replying to incident:", error);
        return { success: false, message: "An error occurred while sending the reply. Please try again."};
    }
  }
);
