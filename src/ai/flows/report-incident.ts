'use server';

/**
 * @fileOverview A flow for users to report incidents like breakdowns, accidents, or delays.
 *
 * - reportIncident - A function that takes an incident report and processes it.
 * - ReportIncidentInput - The input type for the reportIncident function.
 * - ReportIncidentOutput - The return type for the reportIncident function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

const ReportIncidentInputSchema = z.object({
  incidentType: z.enum(["breakdown", "accident", "delay", "other"]).describe("The type of incident being reported."),
  description: z.string().min(10, "Description must be at least 10 characters.").describe('A detailed description of the incident.'),
  vehicleId: z.string().optional().describe('The ID of the vehicle involved, if known.'),
  userId: z.string().describe('The ID of the user submitting the report.'),
});
export type ReportIncidentInput = z.infer<typeof ReportIncidentInputSchema>;

const ReportIncidentOutputSchema = z.object({
  confirmationMessage: z
    .string()
    .describe('A confirmation message to be shown to the user.'),
  incidentId: z.string().describe('The ID of the newly created incident report.'),
});
export type ReportIncidentOutput = z.infer<typeof ReportIncidentOutputSchema>;

export async function reportIncident(
  input: ReportIncidentInput
): Promise<ReportIncidentOutput> {
  return reportIncidentFlow(input);
}

const prompt = ai.definePrompt({
  name: 'reportIncidentPrompt',
  input: {schema: ReportIncidentInputSchema},
  output: {schema: z.object({ confirmationMessage: z.string() })},
  prompt: `A user has reported a "{{incidentType}}" incident. 

User's description: "{{description}}".
Vehicle ID (if provided): "{{vehicleId}}"
User ID: "{{userId}}"

Generate a confirmation message thanking the user for their report and assuring them that the team has been notified and will investigate.`,
});

const reportIncidentFlow = ai.defineFlow(
  {
    name: 'reportIncidentFlow',
    inputSchema: ReportIncidentInputSchema,
    outputSchema: ReportIncidentOutputSchema,
  },
  async input => {
    // Save incident to Firestore
    const docRef = await addDoc(collection(db, 'incidents'), {
      ...input,
      status: 'new',
      reportedAt: serverTimestamp(),
    });
    
    const {output} = await prompt(input);

    return {
        confirmationMessage: output!.confirmationMessage,
        incidentId: docRef.id
    };
  }
);
