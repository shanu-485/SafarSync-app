import { config } from 'dotenv';
config();

import '@/ai/flows/plan-public-transport-route.ts';
import '@/ai/flows/submit-feedback.ts';
import '@/ai/flows/report-incident.ts';
import '@/ai/flows/book-ticket.ts';
import '@/ai/flows/cancel-ticket.ts';
import '@/ai/flows/start-journey.ts';
import '@/ai/flows/update-journey-delay.ts';
import '@/ai/flows/find-intermediate-stops.ts';
import '@/ai/flows/reply-to-incident.ts';
