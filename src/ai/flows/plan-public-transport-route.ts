// src/ai/flows/plan-public-transport-route.ts
'use server';
/**
 * @fileOverview This file defines a Genkit flow for planning a public transportation route.
 *
 * - planPublicTransportRoute - A function that takes a start and end location and returns them.
 * - PlanPublicTransportRouteInput - The input type for the planPublicTransportRoute function.
 * - PlanPublicTransportRouteOutput - The return type for the planPublicTransportRoute function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { translateText } from '@/services/translation';


const PlanPublicTransportRouteInputSchema = z.object({
  startLocation: z
    .string()
    .describe("The user's current location or a specified starting point."),
  endLocation: z
    .string()
    .describe('The destination for which to plan the route.'),
  state: z.string().describe('The Indian state for which to plan the route (e.g., "Punjab", "Maharashtra").'),
  language: z.enum(["local", "hindi-english"]).describe("The preferred language for the route description. 'local' for the state's primary language, 'hindi-english' for a mix of Hindi and English."),
});
export type PlanPublicTransportRouteInput = z.infer<
  typeof PlanPublicTransportRouteInputSchema
>;

const PlanPublicTransportRouteOutputSchema = z.object({
  startLocation: z.string().describe("The starting location of the planned route."),
  endLocation: z.string().describe("The ending location of the planned route."),
  routeDescription: z
    .string()
    .describe(
      'A detailed description of the optimized public transportation route, including bus numbers, stop names, and estimated travel times.'
    ),
  mapImageUrl: z
    .string()
    .describe(
      'A URL providing a map image of the route, suitable for display in a user interface. This should be a placeholder image.'
    ),
});
export type PlanPublicTransportRouteOutput = z.infer<
  typeof PlanPublicTransportRouteOutputSchema
>;

export async function planPublicTransportRoute(
  input: PlanPublicTransportRouteInput
): Promise<PlanPublicTransportRouteOutput> {
  return planPublicTransportRouteFlow(input);
}


const planPublicTransportRouteFlow = ai.defineFlow(
  {
    name: 'planPublicTransportRouteFlow',
    inputSchema: PlanPublicTransportRouteInputSchema,
    outputSchema: PlanPublicTransportRouteOutputSchema,
  },
  async input => {
    // This flow is now simplified to prevent failures.
    // It directly returns the necessary information for the map to handle routing.
    const description = `Showing available routes from ${input.startLocation} to ${input.endLocation}. Select a bus to see the route on the map.`;

    return {
      startLocation: input.startLocation,
      endLocation: input.endLocation,
      routeDescription: description,
      mapImageUrl: `https://picsum.photos/seed/${input.startLocation}-${input.endLocation}/600/400`,
    };
  }
);
