You are an expert full-stack developer specializing in Next.js, Firebase, and modern UI frameworks. Your task is to generate a complete public transportation management web application called "SafarSync".

The application has three user roles with distinct dashboards:
1.  **Passenger:** Can plan routes, view available buses, book tickets, track buses in real-time, and manage their bookings.
2.  **Driver:** Can register their bus service, manage their approved routes, start and manage live journeys, and view passenger lists.
3.  **Admin:** Can approve or reject driver applications, view all system data (transactions, users, feedback), and monitor overall platform health.

**Key Technologies to Use:**

*   **Framework:** Next.js with the App Router.
*   **Language:** TypeScript.
*   **Backend & Database:** Firebase (Firestore for database, Firebase Authentication for users, Firebase Storage for file uploads).
*   **UI Components:** shadcn/ui.
*   **Styling:** Tailwind CSS.
*   **Mapping:** Leaflet.js with React-Leaflet for interactive maps.
*   **Charting:** Recharts for data visualization in dashboards.
*   **AI:** Google Genkit with Gemini models for route planning, confirmation messages, and other AI-powered features.

**Core Feature Requirements:**

**1. Authentication and User Roles:**
*   Implement a sign-up and login system using Firebase Authentication (email/password).
*   The sign-up form should capture user role (Passenger or Driver), name, email, mobile number, Aadhaar number, state, and district.
*   If the role is "Driver," also capture bus model and bus registration number.
*   Store user details in a `users` collection in Firestore, linking them by UID.

**2. Passenger Dashboard (`/user`):**
*   **Route Planner:** An AI-powered form to find public transport routes between a start and end location within a selected state. Use Genkit and the Gemini model for this.
*   **Interactive Map:** A Leaflet map that displays the user's location, the planned route polyline, and real-time bus locations.
*   **Bus List:** After a route is planned, display a list of available buses for that route, showing fare, estimated travel time, and real-time seat availability.
*   **Booking System:** Allow users to book a specific number of seats on a selected bus for a specific segment of the route (from one stop to another). The booking process should be handled by a Genkit `bookTicket` flow that atomically checks for seat availability and creates a booking record.
*   **My Tickets Tab:** Display a list of the user's past and upcoming bookings with details like PNR, route name, and status. Allow users to cancel confirmed tickets.
*   **Live Bus Tracking:** A feature where a user can enter a "Tracking ID" (provided by a driver) to see a specific bus's live location on the map.

**3. Driver Dashboard (`/driver`):**
*   **Initial Registration:** If a new driver has no approved routes, show them a form to register their first bus route. This form should capture start/end locations, intermediate stops, price per km, total seats, and journey time. This data is saved to a `driverRequests` collection with a "Pending" status.
*   **Dashboard View:**
    *   An "AI Demand Forecast" chart (using Recharts) to show predicted passenger demand.
    *   A view of their primary approved route, showing details and a stop timeline.
    *   A map view showing their current location.
*   **Live Journey Management:**
    *   A "Start Journey" button that, when clicked, initiates a Genkit `startJourney` flow. This flow creates a new document in a `journeys` collection, generates a unique 6-character `trackingId`, and fetches the initial passenger list.
    *   Display the live passenger manifest (list of passengers with seat numbers and PNRs).
    *   A feature to report journey delays.

**4. Admin Dashboard (`/admin`):**
*   **Driver Approval Queue:** Display a table of all "Pending" driver requests from the `driverRequests` collection. The admin must be able to:
    *   Set an "Admin Margin (%)" on the driver's base price.
    *   Approve or Reject the request, updating its status in Firestore.
*   **Data Lookup Tabs:** Implement separate tabs for:
    *   **PNR Lookup:** Search for a booking by its PNR.
    *   **Passenger Lookup:** Search for a passenger by their custom ID.
    *   **Driver Lookup:** Search for a driver by their custom ID.
*   **Transactions View:** A table showing a log of all confirmed bookings.
*   **Analytics:** A chart (using Recharts) showing user and route sign-ups over the last 6 months.

**Firebase Firestore Data Model:**

*   `users`: Stores user profile data (UID, role, name, email, photoURL, etc.).
*   `driverRequests`: Stores applications from drivers (driver UID, route details, status: Pending/Approved/Rejected).
*   `bookings`: Stores all ticket booking records (PNR, userId, routeId, seat numbers, status: confirmed/cancelled).
*   `journeys`: Stores live journey data (driver UID, routeId, `trackingId`, status, currentLocation).
*   `seatAssignments`: A collection to manage seat reservations on a per-segment basis to prevent double-booking. Each document represents a seat on a specific journey and contains an array of segments it's booked for.
*   `incidents`: Stores user-reported incidents.
*   `feedback`: Stores user-submitted feedback.

Please generate the complete application structure, including all necessary files, components, and backend logic to meet these requirements. Ensure the code is clean, well-structured, and follows best practices for Next.js and React development.
