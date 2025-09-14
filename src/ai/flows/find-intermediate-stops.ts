'use server';

/**
 * @fileOverview An AI flow to determine logical intermediate stops between a start and destination.
 *
 * - findIntermediateStops - A function that returns a list of intermediate stops.
 * - FindIntermediateStopsInput - The input type for the findIntermediateStops function.
 * - FindIntermediateStopsOutput - The return type for the findIntermediateStops function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { indianStatesAndDistricts } from '@/lib/states-and-districts';

const FindIntermediateStopsInputSchema = z.object({
  startLocation: z.string().describe('The starting district or city.'),
  endLocation: z.string().describe('The destination district or city.'),
  state: z.string().describe('The state in which the route is located.'),
});
export type FindIntermediateStopsInput = z.infer<
  typeof FindIntermediateStopsInputSchema
>;

const FindIntermediateStopsOutputSchema = z.object({
  stops: z
    .array(z.string())
    .describe(
      'An array of logical intermediate stops (districts) between the start and end locations.'
    ),
});
export type FindIntermediateStopsOutput = z.infer<
  typeof FindIntermediateStopsOutputSchema
>;

export async function findIntermediateStops(
  input: FindIntermediateStopsInput
): Promise<FindIntermediateStopsOutput> {
  return findIntermediateStopsFlow(input);
}

const findIntermediateStopsFlow = ai.defineFlow(
  {
    name: 'findIntermediateStopsFlow',
    inputSchema: FindIntermediateStopsInputSchema,
    outputSchema: FindIntermediateStopsOutputSchema,
  },
  async ({ startLocation, endLocation, state }) => {
    const availableDistricts = (indianStatesAndDistricts as any)[state] || [];

    const prompt = ai.definePrompt({
      name: 'findIntermediateStopsPrompt',
      input: {
        schema: z.object({
          startLocation: z.string(),
          endLocation: z.string(),
          availableDistricts: z.array(z.string()),
        }),
      },
      output: { schema: FindIntermediateStopsOutputSchema },
      prompt: `You are an expert route planner for India. Your task is to find a logical sequence of intermediate districts for a bus route between a start and end location.

      Start Location: {{{startLocation}}}
      End Location: {{{endLocation}}}
      
      You must ONLY use districts from the following list of available districts:
      {{#each availableDistricts}}
      - {{{this}}}
      {{/each}}

      Based on Indian geography, determine a logical path of 1 to 4 intermediate districts between the start and end locations.
      - Do NOT include the start or end location in your list of stops.
      - The stops should be ordered logically as if traveling by road.
      - If the start and end locations are adjacent or the same, return an empty array of stops.
      
      Return ONLY the array of intermediate stop names.`,
    });

    const { output } = await prompt({
      startLocation,
      endLocation,
      availableDistricts,
    });
    
    return output!;
  }
);
