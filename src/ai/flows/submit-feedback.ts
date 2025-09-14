'use server';

/**
 * @fileOverview A flow for users to submit feedback about the application.
 *
 * - submitFeedback - A function that takes user feedback and processes it.
 * - SubmitFeedbackInput - The input type for the submitFeedback function.
 * - SubmitFeedbackOutput - The return type for the submitFeedback function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { db } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';


const SubmitFeedbackInputSchema = z.object({
  feedback: z.string().describe('The user-provided feedback message.'),
  userId: z.string().describe('The ID of the user submitting the feedback.'),
});
export type SubmitFeedbackInput = z.infer<typeof SubmitFeedbackInputSchema>;

const SubmitFeedbackOutputSchema = z.object({
  confirmationMessage: z
    .string()
    .describe('A confirmation message to be shown to the user.'),
});
export type SubmitFeedbackOutput = z.infer<typeof SubmitFeedbackOutputSchema>;

export async function submitFeedback(
  input: SubmitFeedbackInput
): Promise<SubmitFeedbackOutput> {
  return submitFeedbackFlow(input);
}

const prompt = ai.definePrompt({
  name: 'submitFeedbackPrompt',
  input: {schema: z.object({ feedback: z.string(), userId: z.string(), role: z.string() })},
  output: {schema: SubmitFeedbackOutputSchema},
  prompt: `You are a helpful assistant that processes user feedback. A {{role}} with ID '{{{userId}}}' has submitted the following feedback:

"{{{feedback}}}"

Acknowledge the feedback and generate a friendly, encouraging confirmation message to the user, thanking them for their input.
`,
});

const submitFeedbackFlow = ai.defineFlow(
  {
    name: 'submitFeedbackFlow',
    inputSchema: SubmitFeedbackInputSchema,
    outputSchema: SubmitFeedbackOutputSchema,
  },
  async input => {
    // Get user role from Firestore
    const userDocRef = doc(db, 'users', input.userId);
    const userDoc = await getDoc(userDocRef);
    const role = userDoc.exists() ? userDoc.data().role : 'user';

    // Save feedback to Firestore with role
    await addDoc(collection(db, 'feedback'), {
      userId: input.userId,
      feedback: input.feedback,
      role: role,
      submittedAt: serverTimestamp(),
    });
    
    const {output} = await prompt({...input, role});
    return output!;
  }
);
