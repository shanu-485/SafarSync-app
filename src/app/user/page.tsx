

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bus,
  X,
  LogOut,
  LocateFixed,
  MessageSquareQuote,
  AlertTriangle,
  Clock,
  Search,
  Users,
  Download,
  Ticket,
  Plus,
  Minus,
  QrCode,
  Wallet,
  Banknote,
  Calendar,
  ArrowLeft,
  Trash2,
  Waypoints,
  Bell,
  MapPin,
  ArrowRight,
  AlertCircle,
  CheckCircle,
  Route as RouteIcon,
  Compass,
  Copy,
  Armchair,
  Loader2,
} from "lucide-react";
import dynamic from 'next/dynamic';
import { db, auth } from "@/lib/firebase";
import { collection, query, where, onSnapshot, doc, getDoc, orderBy, writeBatch, getDocs, updateDoc } from "firebase/firestore";
import { useAuthState } from 'react-firebase-hooks/auth';
import { format, addMinutes, parse } from 'date-fns';


import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
// AI Flow Imports
import { bookTicket } from "@/ai/flows/book-ticket";
import { cancelTicket } from "@/ai/flows/cancel-ticket";
import {
  planPublicTransportRoute,
  PlanPublicTransportRouteOutput,
} from "@/ai/flows/plan-public-transport-route";

// Type imports
import type { Vehicle, Route, Stop, Coordinates, Booking, Journey } from "@/lib/types";
import { AppLogo } from "@/components/icons";
import Image from "next/image";
import UserProfileDialog from "@/components/user-profile-dialog";
import FeedbackDialog from "@/components/feedback-dialog";
import IncidentReportDialog from "@/components/incident-report-dialog";
import { indianStatesAndDistricts } from "@/lib/states-and-districts";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { CircleUserRound, Phone } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import RoutePlanner from "@/components/route-planner";
import { useNotifications, UserNotification } from "@/hooks/use-notifications";


// Dynamically import the Map component to prevent SSR issues with Leaflet.
const LeafletMap = dynamic(() => import('@/components/map'), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />
});

// REAL-WORLD-CODE: Define the structure for approved routes fetched from Firestore.
interface ApprovedRouteDoc {
    id: string;
    busModel: string;
    busNumber: string;
    driverName: string;
    driverUid: string;
    route?: string; // For old data
    startRoute?: string; // For new data
    destinationRoute?: string; // For new data
    price: number;
    margin: number;
    totalSeats: number;
    state: string; // The state of operation
    departureTime: string;
    arrivalTime: string;
    stops: {id: string, name: string}[];
    ac: 'AC' | 'Non-AC';
}

// REAL-WORLD-CODE: Define the structure for user documents fetched from Firestore.
interface UserDoc {
    name: string;
    email: string;
    customId: string;
    photoURL: string | null;
    role: "user" | "driver" | "admin";
    mobile: string;
    state: string;
    district: string;
    gender: string;
    aadhar: string;
    notificationPreferences?: {
        proximitySms: boolean;
        proximityEmail: boolean;
        proximityPush: boolean;
        delaySms: boolean;
        delayEmail: boolean;
        delayPush: boolean;
  }
}

interface BookingDetails extends Booking {
    passengerName: string;
    passengerMobile: string;
}

interface DriverDetails {
    user: UserDoc;
    route: ApprovedRouteDoc | null;
}

type RouteWithRealTimeData = Route & {
    realTimeDistance: number;
    availableSeats: number;
};


export default function DashboardPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [user, loadingAuth] = useAuthState(auth);


  // State Management
  const [userLocation, setUserLocation] = React.useState<Coordinates | null>(null);
  const [isClient, setIsClient] = React.useState(false);
  const [selectedState, setSelectedState] = React.useState("");
  const [showBusList, setShowBusList] = React.useState(false);
  const [userData, setUserData] = React.useState<UserDoc | null>(null);
  const [isProfileDialogOpen, setIsProfileDialogOpen] = React.useState(false);
  const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = React.useState(false);
  const [isIncidentDialogOpen, setIsIncidentDialogOpen] = React.useState(false);
  const [startStop, setStartStop] = React.useState<string | null>(null);
  const [endStop, setEndStop] = React.useState<string | null>(null);

  // Booking Dialog State
  const [isBookingDialogOpen, setIsBookingDialogOpen] = React.useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = React.useState(false);
  const [selectedRouteForBooking, setSelectedRouteForBooking] = React.useState<RouteWithRealTimeData | null>(null);
  const [numberOfTickets, setNumberOfTickets] = React.useState(1);
  const [isBooking, setIsBooking] = React.useState(false);

  // Ticket State
  const [bookedTickets, setBookedTickets] = React.useState<Booking[]>([]);
  const [isTicketsLoading, setIsTicketsLoading] = React.useState(true);
  const [isCancelling, setIsCancelling] = React.useState<string | null>(null);
  const [isClearingHistory, setIsClearingHistory] = React.useState(false);

  // PNR Search State
  const [pnrInput, setPnrInput] = React.useState('');
  const [isPnrSearching, setIsPnrSearching] = React.useState(false);
  const [pnrResult, setPnrResult] = React.useState<BookingDetails | null>(null);
  const [pnrError, setPnrError] = React.useState<string | null>(null);

  // Driver Search State
  const [driverInput, setDriverInput] = React.useState('');
  const [isDriverSearching, setIsDriverSearching] = React.useState(false);
  const [driverResult, setDriverResult] = React.useState<DriverDetails | null>(null);
  const [driverError, setDriverError] = React.useState<string | null>(null);

  const [isNotificationSidebarOpen, setIsNotificationSidebarOpen] = React.useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('planner');


  // Tracking State
  const [trackingIdInput, setTrackingIdInput] = React.useState('');
  const [isTracking, setIsTracking] = React.useState(false);
  const [trackedJourneyInfo, setTrackedJourneyInfo] = React.useState<{id: string, routeId: string} | null>(null);
  const [trackingError, setTrackingError] = React.useState<string | null>(null);

    const [allRoutesInState, setAllRoutesInState] = React.useState<Route[]>([]);
    const [filteredRoutes, setFilteredRoutes] = React.useState<RouteWithRealTimeData[]>([]);
    const [selectedRouteForMap, setSelectedRouteForMap] = React.useState<Route | null>(null);
    const [plannedRoute, setPlannedRoute] = React.useState<PlanPublicTransportRouteOutput | null>(null);
    const [isRoutePlanning, setIsRoutePlanning] = React.useState(false);
    const [districts, setDistricts] = React.useState<string[]>([]);

    const { notifications, addNotification, clearAllNotifications } = useNotifications(user?.uid, allRoutesInState);

  React.useEffect(() => {
    if (notifications.length > 0) {
      const latestNotificationTime = notifications[0].timestamp;
      const lastReadTime = localStorage.getItem('lastNotificationReadTime') || '0';
      if (latestNotificationTime > parseInt(lastReadTime)) {
          setHasUnreadNotifications(true);
      }
    } else {
        setHasUnreadNotifications(false);
    }
  }, [notifications]);

  const handleNotificationOpenChange = (isOpen: boolean) => {
    setIsNotificationSidebarOpen(isOpen);
    if (isOpen) {
      setHasUnreadNotifications(false);
      localStorage.setItem('lastNotificationReadTime', Date.now().toString());
    }
  };


  React.useEffect(() => {
    setIsClient(true);
  }, []);

  // REAL-WORLD-CODE: Fetch the logged-in user's data from Firestore
  React.useEffect(() => {
    if (user) {
      const userDocRef = doc(db, "users", user.uid);
      const unsubscribe = onSnapshot(userDocRef, (doc) => {
        if (doc.exists()) {
          const loadedUserData = doc.data() as UserDoc;
          setUserData(loadedUserData);
           if (!selectedState && loadedUserData.state) {
            setSelectedState(loadedUserData.state);
          }
        } else {
          console.error("User document not found! Logging out.");
          toast({ variant: "destructive", title: "Error", description: "Your user profile could not be found. Logging you out." });
          auth.signOut();
          router.push('/login');
        }
      });
      return () => unsubscribe();
    }
  }, [user, toast, router]);

    // REAL-WORLD-CODE: Fetch booked tickets for the current user
  React.useEffect(() => {
    if (!user) return;

    setIsTicketsLoading(true);
    const ticketsQuery = query(
        collection(db, "bookings"),
        where("userId", "==", user.uid),
        orderBy("bookedAt", "desc")
    );

    const unsubscribe = onSnapshot(ticketsQuery, (snapshot) => {
        const fetchedTickets: Booking[] = [];
        snapshot.forEach((doc) => {
            fetchedTickets.push({ id: doc.id, ...doc.data() } as Booking);
        });
        setBookedTickets(fetchedTickets);
        setIsTicketsLoading(false);
    }, (error) => {
        console.error("Error fetching tickets:", error);
        // This is a common error in development if the composite index is not yet created.
        if (error.code === 'failed-precondition') {
             toast({
                variant: "destructive",
                title: "Database Index Required",
                description: "The query for fetching tickets requires a composite index. Please create it in your Firebase Firestore settings."
             });
        } else {
            toast({ variant: "destructive", title: "Error", description: "Could not fetch your tickets." });
        }
        setIsTicketsLoading(false);
    });

    return () => unsubscribe();
  }, [user, toast]);


  // Get user's current geolocation and share it live.
    React.useEffect(() => {
        if (!user) return;

        let lastLocation: Coordinates | null = null;
        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                const newLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                };
                setUserLocation(newLocation);

                // Check if location has changed significantly
                const isLocationChanged = !lastLocation || 
                    (Math.abs(newLocation.lat - lastLocation.lat) > 0.0001 || 
                     Math.abs(newLocation.lng - lastLocation.lng) > 0.0001);

                if (isLocationChanged) {
                    const userDocRef = doc(db, "users", user.uid);
                    updateDoc(userDocRef, { currentLocation: newLocation });
                    lastLocation = newLocation;
                }
            },
            () => {
                setUserLocation({ lat: 31.1471, lng: 75.3412 }); // Default to Punjab center
                toast({
                    variant: "destructive",
                    title: "Location Error",
                    description: "Could not get your location. Please enable location services.",
                    duration: 3000
                });
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );

        return () => navigator.geolocation.clearWatch(watchId);
    }, [user, toast]);

  React.useEffect(() => {
    if (selectedState) {
        setDistricts((indianStatesAndDistricts as any)[selectedState] || []);
    } else {
        setDistricts([]);
    }
  }, [selectedState]);

  // REAL-WORLD-CODE: Fetch approved driver requests from Firestore based on the selected state.
  React.useEffect(() => {
    if (!selectedState) return;
    const q = query(
      collection(db, "driverRequests"),
      where("status", "==", "Approved"),
      where("state", "==", selectedState)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
        const approvedRoutes: Route[] = [];
        querySnapshot.forEach((doc) => {
            const data = doc.data() as ApprovedRouteDoc;
            const routeName = data.startRoute && data.destinationRoute ? `${data.startRoute} to ${data.destinationRoute}` : data.route || "Unknown Route";

            approvedRoutes.push({
                id: doc.id,
                name: routeName,
                price: data.price * (1 + data.margin / 100),
                totalSeats: data.totalSeats,
                driverName: data.driverName,
                busNumber: data.busNumber,
                driverUid: data.driverUid,
                departureTime: data.departureTime,
                arrivalTime: data.arrivalTime,
                stops: data.stops,
                path: [],
                ac: data.ac || 'Non-AC',
            });
        });
        setAllRoutesInState(approvedRoutes);
    }, (error) => {
        console.error("Error fetching approved routes: ", error);
        toast({ variant: "destructive", title: "Database Error", description: "Could not fetch available routes." });
    });

    return () => unsubscribe();
  }, [selectedState, toast]);

  const handleStateChange = (value: string) => {
    setSelectedState(value);
    setAllRoutesInState([]);
    setFilteredRoutes([]);
    setSelectedRouteForMap(null);
    setShowBusList(false);
  };

  const handleSelectBus = (routeId: string) => {
    const route = allRoutesInState.find(r => r.id === routeId);
    if (route) {
        setSelectedRouteForMap(route);
    }
    setShowBusList(false);
  }

  const handleOpenBookingDialog = (route: RouteWithRealTimeData) => {
    setSelectedRouteForBooking(route);
    setNumberOfTickets(1);
    setIsBookingDialogOpen(true);
    setShowBusList(false);
  }
  
  const handleProceedToPayment = () => {
      setIsBookingDialogOpen(false);
      setIsPaymentDialogOpen(true);
  }

  const handleConfirmBooking = async () => {
      if (!selectedRouteForBooking || !user || !startStop || !endStop) {
          toast({ variant: "destructive", title: "Error", description: "Missing booking information."});
          return;
      };
      setIsBooking(true);
      setIsPaymentDialogOpen(false); // Close payment dialog once booking starts

      const startStopId = selectedRouteForBooking.stops.find(s => s.name === startStop)?.id;
      const endStopId = selectedRouteForBooking.stops.find(s => s.name === endStop)?.id;

      if (!startStopId || !endStopId) {
          toast({ variant: "destructive", title: "Error", description: "Invalid start or end stop."});
          setIsBooking(false);
          return;
      }
      
      const totalFare = selectedRouteForBooking.price * (selectedRouteForBooking.realTimeDistance / 1000) * numberOfTickets;

      try {
        const result = await bookTicket({
            routeId: selectedRouteForBooking.id,
            routeName: selectedRouteForBooking.name,
            userId: user.uid,
            numberOfTickets: numberOfTickets,
            totalFare: totalFare,
            driverName: selectedRouteForBooking.driverName,
            busNumber: selectedRouteForBooking.busNumber,
            departureTime: selectedRouteForBooking.departureTime,
            arrivalTime: selectedRouteForBooking.arrivalTime,
            startStopId: startStopId,
            endStopId: endStopId,
            ac: selectedRouteForBooking.ac,
        });
        toast({
            title: "Booking Confirmed!",
            description: result.confirmationMessage,
        });
        setSelectedRouteForBooking(null);
        setActiveTab('tickets');
      } catch (error) {
          console.error("Booking error:", error);
          toast({
              variant: "destructive",
              title: "Booking Failed",
              description: (error as Error).message || "Could not complete your booking. Please try again."
          });
      } finally {
          setIsBooking(false);
      }
  };


  const handleCancelTicket = async (bookingId: string) => {
    if (!user) return;
    setIsCancelling(bookingId);
    try {
      const result = await cancelTicket({
        bookingId: bookingId,
        userId: user.uid,
      });

      if (result.success) {
        toast({
          title: "Ticket Cancelled",
          description: result.message,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Cancellation Failed",
          description: result.message,
        });
      }
    } catch (error) {
      console.error("Error cancelling ticket:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "An unexpected error occurred while cancelling the ticket.",
      });
    } finally {
      setIsCancelling(null);
    }
  };


  const handleLogout = () => {
    auth.signOut();
    router.push('/login');
  };

    const handlePnrSearch = async (pnr?: string) => {
        const pnrToSearch = pnr || pnrInput;
        if (!pnrToSearch.trim()) {
            setPnrError("Please enter a PNR.");
            return;
        }
        setIsPnrSearching(true);
        setPnrResult(null);
        setPnrError(null);

        try {
            const bookingRef = doc(db, "bookings", pnrToSearch.trim().toUpperCase());
            const bookingSnap = await getDoc(bookingRef);

            if (!bookingSnap.exists()) {
                setPnrError("No booking found for this PNR.");
                setIsPnrSearching(false);
                return;
            }

            const bookingData = bookingSnap.data() as Booking;

            const userRef = doc(db, "users", bookingData.userId);
            const userSnap = await getDoc(userRef);
            const passengerName = userSnap.exists() ? userSnap.data().name : "Unknown Passenger";
            const passengerMobile = userSnap.exists() ? userSnap.data().mobile : "N/A";

            setPnrResult({ ...bookingData, passengerName, passengerMobile });

        } catch (err) {
            console.error("Error searching PNR:", err);
            setPnrError("An error occurred while searching. Please try again.");
            toast({ variant: "destructive", title: "Search Failed", description: "Could not retrieve booking details." });
        } finally {
            setIsPnrSearching(false);
        }
    }

    const handleDriverSearch = async () => {
        if (!driverInput.trim()) {
            setDriverError("Please enter a Driver ID.");
            return;
        }
        setIsDriverSearching(true);
        setDriverResult(null);
        setDriverError(null);

        try {
            // 1. Find user with the custom ID and role 'driver'
            const usersRef = collection(db, "users");
            const userQuery = query(usersRef, where("customId", "==", driverInput.trim().toUpperCase()), where("role", "==", "driver"));
            const userSnapshot = await getDocs(userQuery);

            if (userSnapshot.empty) {
                setDriverError("No driver found with this ID.");
                setIsDriverSearching(false);
                return;
            }

            const driverUserData = userSnapshot.docs[0].data() as UserDoc;

            // 2. Find the driver's approved route information
            const routesRef = collection(db, "driverRequests");
            const routeQuery = query(routesRef, where("driverUid", "==", userSnapshot.docs[0].id), where("status", "==", "Approved"));
            const routeSnapshot = await getDocs(routeQuery);

            let driverRouteData: ApprovedRouteDoc | null = null;
            if (!routeSnapshot.empty) {
                // This assumes one driver has one approved route for simplicity.
                driverRouteData = { id: routeSnapshot.docs[0].id, ...routeSnapshot.docs[0].data() } as ApprovedRouteDoc;
            }

            setDriverResult({ user: driverUserData, route: driverRouteData });

        } catch (err) {
            console.error("Error searching driver:", err);
            setDriverError("An error occurred while searching. Please try again.");
            toast({ variant: "destructive", title: "Search Failed", description: "Could not retrieve driver details." });
        } finally {
            setIsDriverSearching(false);
        }
    };


    const handleClearHistory = async () => {
        const cancelledTickets = bookedTickets.filter(t => t.status === 'cancelled');
        if (cancelledTickets.length === 0) {
            toast({ description: "No cancelled tickets to clear." });
            return;
        }

        setIsClearingHistory(true);
        try {
            const batch = writeBatch(db);
            cancelledTickets.forEach(ticket => {
                const ticketRef = doc(db, "bookings", ticket.id);
                batch.delete(ticketRef);
            });
            await batch.commit();
            toast({ title: "Success", description: "Cancelled ticket history has been cleared." });
        } catch (error) {
            console.error("Error clearing history:", error);
            toast({ variant: "destructive", title: "Error", description: "Could not clear history. Please try again." });
        } finally {
            setIsClearingHistory(false);
        }
    };

    const handleTrackBus = async () => {
      if (!trackingIdInput.trim()) {
          setTrackingError("Please enter a Tracking ID.");
          return;
      }
      setIsTracking(true);
      setTrackedJourneyInfo(null);
      setTrackingError(null);

      try {
          const q = query(collection(db, "journeys"), where("trackingId", "==", trackingIdInput.trim().toUpperCase()));
          const querySnapshot = await getDocs(q);

          if (querySnapshot.empty) {
              setTrackingError("Invalid Tracking ID. Please check and try again.");
              setIsTracking(false);
              return;
          }

          const journeyDoc = querySnapshot.docs[0];
          const journeyData = journeyDoc.data() as Journey;

          const routeInfo = allRoutesInState.find(r => r.id === journeyData.routeId);
          toast({ title: "Tracking Started!", description: `Now tracking bus for route ${routeInfo?.name || journeyData.routeId}.`});

          setTrackedJourneyInfo({id: journeyDoc.id, routeId: journeyData.routeId});

      } catch (err) {
          console.error("Error tracking bus:", err);
          setTrackingError("An error occurred. Please try again.");
          setIsTracking(false);
      } finally {
          setIsTracking(false);
      }
  };

  const onRoutePlanned = React.useCallback(async (distance: number, start: string, end: string) => {
    setStartStop(start);
    setEndStop(end);
    // Find all routes that contain both the start and end stops in their stop list.
    const matchingRoutes = allRoutesInState.filter(route => {
        const stopNames = route.stops.map(s => s.name.toUpperCase());
        return stopNames.includes(start.toUpperCase()) && stopNames.includes(end.toUpperCase());
    });

    if (matchingRoutes.length === 0) {
        toast({
            variant: "destructive",
            title: 'No Direct Buses Found',
            description: `We could not find any direct buses for the route from ${start} to ${end}.`,
            duration: 2000,
        });
        setFilteredRoutes([]);
        setShowBusList(true);
        return;
    }

    // Query active journeys for these routes
    const journeysQuery = query(collection(db, 'journeys'), where('routeId', 'in', matchingRoutes.map(r => r.id)), where('status', 'in', ['in-progress', 'delayed']));
    const journeysSnapshot = await getDocs(journeysQuery);
    const activeJourneyIds = journeysSnapshot.docs.map(doc => doc.id);

    if (activeJourneyIds.length === 0) {
         setFilteredRoutes([]); // No active buses on this route right now
         setShowBusList(true);
         return;
    }

    // Query all seat assignments for the active journeys
    const seatAssignmentsQuery = query(collection(db, 'seatAssignments'), where('journeyId', 'in', activeJourneyIds));
    const seatAssignmentsSnapshot = await getDocs(seatAssignmentsQuery);

    const routesWithAvailability = await Promise.all(matchingRoutes.map(async route => {
        const startStopId = route.stops.find(s => s.name === start)?.id;
        const endStopId = route.stops.find(s => s.name === end)?.id;

        if (!startStopId || !endStopId) return { ...route, realTimeDistance: distance, availableSeats: 0 };

        let availableSeatsCount = route.totalSeats;
        const journey = journeysSnapshot.docs.find(j => j.data().routeId === route.id);
        if (!journey) return { ...route, realTimeDistance: distance, availableSeats: 0 };

        const journeyId = journey.id;
        const relevantAssignments = seatAssignmentsSnapshot.docs.filter(doc => doc.data().journeyId === journeyId);

        const routeStops = route.stops;
        const bookingStartIndex = routeStops.findIndex(s => s.id === startStopId);
        const bookingEndIndex = routeStops.findIndex(s => s.id === endStopId);

        // Check each seat
        for (let i = 1; i <= route.totalSeats; i++) {
            const seatNumber = `SEAT-${i}`;
            const seatAssignmentDoc = relevantAssignments.find(doc => doc.id === `${journeyId}_${seatNumber}`);

            if (seatAssignmentDoc) {
                const seatData = seatAssignmentDoc.data();
                // Check for segment overlap
                for (const segment of seatData.segments) {
                    const segmentStartIndex = routeStops.findIndex(s => s.id === segment.startStopId);
                    const segmentEndIndex = routeStops.findIndex(s => s.id === segment.endStopId);

                    if (bookingStartIndex < segmentEndIndex && segmentStartIndex < bookingEndIndex) {
                        availableSeatsCount--;
                        break; // This seat is taken for at least one segment of the desired path, move to next seat
                    }
                }
            }
        }

        return {
            ...route,
            realTimeDistance: distance,
            availableSeats: Math.max(0, availableSeatsCount), // Ensure it's not negative
        };
    }));

    setFilteredRoutes(routesWithAvailability);
    setShowBusList(true);
  }, [allRoutesInState, toast]);

  const handleProfileUpdate = (newUserData: Partial<UserDoc>) => {
    setUserData(prev => prev ? { ...prev, ...newUserData } : null);
  };

  const handleAiPlanRoute = React.useCallback(async (start: string, end: string, language: "local" | "hindi-english") => {
      setIsRoutePlanning(true);
      setPlannedRoute(null);
      setFilteredRoutes([]);
      setShowBusList(false);
      try {
          const result = await planPublicTransportRoute({
              startLocation: start,
              endLocation: end,
              state: selectedState,
              language: language,
          });
          setPlannedRoute(result);
          toast({
              title: "Route Planned",
              description: `Showing route from ${start} to ${end}.`,
          });
      } catch (error) {
          toast({
              variant: "destructive",
              title: "AI Error",
              description: "Failed to plan the route.",
          });
      } finally {
          setIsRoutePlanning(false);
      }
  }, [selectedState, toast]);

  const hasCancelledTickets = bookedTickets.some(t => t.status === 'cancelled');

  if (loadingAuth || !userData) {
    return (
        <div className="flex min-h-screen items-center justify-center bg-background">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
     <div className="flex h-screen w-full flex-col bg-background">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b bg-background/80 px-4 backdrop-blur-sm sm:px-6">
            <div className="flex items-center gap-2">
                <AppLogo className="w-8 h-8" aria-label="SafarSync App Logo" />
                <h1 className="text-xl font-semibold font-headline">SafarSync</h1>
            </div>
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" onClick={() => setIsIncidentDialogOpen(true)} title="Report an Incident" aria-label="Report an Incident"><AlertTriangle className="h-4 w-4"/></Button>
                <Sheet open={isNotificationSidebarOpen} onOpenChange={handleNotificationOpenChange}>
                    <SheetTrigger asChild>
                        <Button variant="ghost" size="icon" title="Notifications" aria-label="Open notifications" className="relative">
                             {hasUnreadNotifications && <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-destructive"></span></span>}
                            <Bell className="h-4 w-4"/>
                        </Button>
                    </SheetTrigger>
                    <SheetContent>
                        <SheetHeader className="flex flex-row justify-between items-center">
                            <SheetTitle>Notifications</SheetTitle>
                            {notifications.length > 0 && (
                                <Button variant="outline" size="sm" onClick={clearAllNotifications}>
                                    <Trash2 className="mr-2 h-3 w-3"/> Clear All
                                </Button>
                            )}
                        </SheetHeader>
                        <div className="py-4 space-y-4">
                            {notifications.length > 0 ? notifications.map(notif => (
                                <div key={notif.id} className={cn('p-4 rounded-lg', 
                                   notif.type === 'delay' ? 'bg-amber-500/10 border border-amber-500/20' : 
                                   notif.type === 'reply' ? 'bg-blue-500/10 border border-blue-500/20' :
                                   notif.type === 'booking' ? 'bg-green-500/10 border border-green-500/20' :
                                   'bg-muted'
                                )}>
                                    <div className="flex items-center gap-2 text-base font-semibold">
                                        {notif.type === 'delay' && <AlertCircle className="text-amber-500"/>}
                                        {notif.type === 'booking' && <CheckCircle className="text-green-500"/>}
                                        {notif.type === 'cancellation' && <X className="text-destructive"/>}
                                        {notif.type === 'info' && <AlertCircle className="text-blue-500"/>}
                                        {notif.type === 'reply' && <MessageSquareQuote className="text-blue-500" />}
                                        {notif.title}
                                    </div>
                                    <p className="text-sm text-muted-foreground mt-1">{notif.message}</p>
                                    <p className="text-xs text-muted-foreground mt-2">{format(notif.timestamp, 'PPp')}</p>
                                </div>
                            )) : (
                                <div className="text-center text-muted-foreground pt-10">
                                    <Bell className="mx-auto h-12 w-12" />
                                    <p className="mt-4">No new notifications</p>
                                </div>
                            )}
                        </div>
                    </SheetContent>
                </Sheet>
                <Button variant="ghost" size="icon" onClick={() => setIsFeedbackDialogOpen(true)} title="Give Feedback" aria-label="Give Feedback"><MessageSquareQuote className="h-4 w-4"/></Button>
                <Separator orientation="vertical" className="h-6 mx-2"/>
                <button className="flex items-center gap-2 group" onClick={() => setIsProfileDialogOpen(true)} title="Open User Profile">
                    <Avatar className="h-9 w-9">
                        <AvatarImage src={userData?.photoURL || undefined} alt={`${userData?.name}'s profile picture`} />
                        <AvatarFallback>{userData?.name?.charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                     <span className="text-sm font-medium hidden sm:inline group-hover:underline">{userData?.name || 'Loading...'}</span>
                </button>
                <ThemeToggle />
                <Button variant="outline" size="icon" onClick={handleLogout} title="Logout" aria-label="Logout">
                    <LogOut className="h-4 w-4" />
                </Button>
            </div>
        </header>

        <main className="flex flex-1 overflow-hidden">
            {/* Left Column for Controls */}
            <div className="w-full max-w-sm lg:max-w-md flex-shrink-0 border-r overflow-y-auto">
                <div className="p-4">
                  <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col h-full">
                      <div className="px-2">
                        <TabsList className="grid w-full grid-cols-5">
                            <TabsTrigger value="planner" title="Plan Route"><RouteIcon className="mr-1"/> Planner</TabsTrigger>
                            <TabsTrigger value="track" title="Track a Bus"><MapPin className="mr-1"/> Track</TabsTrigger>
                            <TabsTrigger value="tickets" title="My Tickets"><Ticket className="mr-1"/> Tickets</TabsTrigger>
                            <TabsTrigger value="pnr" title="Check PNR"><Search className="mr-1"/> PNR</TabsTrigger>
                            <TabsTrigger value="driver_lookup" title="Driver Lookup"><Waypoints className="mr-1"/>Driver</TabsTrigger>
                        </TabsList>
                      </div>
                      <TabsContent value="planner" className="flex-1 overflow-y-auto pt-4 space-y-4">
                           <Card className="shadow-lg">
                                <CardHeader>
                                    <CardTitle>Passenger Dashboard</CardTitle>
                                    <CardDescription>Select your state to find routes or track a bus.</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <RoutePlanner
                                        onPlanRoute={handleAiPlanRoute}
                                        isLoading={isRoutePlanning}
                                        districts={districts}
                                        states={Object.keys(indianStatesAndDistricts)}
                                        selectedState={selectedState}
                                        onStateChange={handleStateChange}
                                    />
                                </CardContent>
                            </Card>
                            {plannedRoute && (
                            <Card className="shadow-lg mt-4 bg-background/80 backdrop-blur-sm">
                                <CardHeader>
                                    <CardTitle>AI Generated Route</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <Image
                                        src={plannedRoute.mapImageUrl}
                                        alt="Route Map"
                                        width={600}
                                        height={400}
                                        className="rounded-md border"
                                        data-ai-hint="route map"
                                    />
                                    <p className="text-sm text-muted-foreground">{plannedRoute.routeDescription}</p>
                                    <Button className="w-full" onClick={() => setShowBusList(true)}>
                                        <RouteIcon className="mr-2" /> Show Available Buses
                                    </Button>
                                </CardContent>
                            </Card>
                            )}
                      </TabsContent>
                      <TabsContent value="track" className="flex-1 overflow-y-auto pt-4 space-y-4">
                          <Card className="shadow-lg">
                              <CardHeader>
                                  <CardTitle>Track a Bus</CardTitle>
                                  <CardDescription>Enter the 6-character Tracking ID provided by the driver to see the bus's live location.</CardDescription>
                              </CardHeader>
                              <CardContent>
                                  <div className="flex w-full max-w-sm items-center space-x-2">
                                      <Input
                                          type="text"
                                          placeholder="e.g. AB12CD"
                                          value={trackingIdInput}
                                          onChange={(e) => setTrackingIdInput(e.target.value.toUpperCase())}
                                          onKeyDown={(e) => e.key === 'Enter' && handleTrackBus()}
                                          maxLength={6}
                                          className="font-mono tracking-widest uppercase"
                                      />
                                      <Button type="button" onClick={handleTrackBus} disabled={isTracking}>
                                          {isTracking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                      </Button>
                                  </div>
                                  {trackingError && <p className="text-destructive mt-4 text-sm">{trackingError}</p>}

                              </CardContent>
                          </Card>
                      </TabsContent>
                      <TabsContent value="tickets" className="flex-1 overflow-y-auto p-2 space-y-3">
                          {hasCancelledTickets && (
                              <div className="px-2 py-1">
                                  <Button
                                      variant="outline"
                                      size="sm"
                                      className="w-full text-muted-foreground"
                                      onClick={handleClearHistory}
                                      disabled={isClearingHistory}
                                  >
                                      {isClearingHistory ? <Clock className="mr-2 h-4 w-4 animate-spin"/> : <Trash2 className="mr-2 h-4 w-4" />}
                                      {isClearingHistory ? 'Clearing...' : 'Clear Cancelled Ticket History'}
                                  </Button>
                              </div>
                          )}
                          {isTicketsLoading && (
                              <div className="space-y-3">
                                  <Skeleton className="h-32 w-full"/>
                                  <Skeleton className="h-32 w-full"/>
                              </div>
                          )}
                          {!isTicketsLoading && bookedTickets.length === 0 && (
                              <div className="text-center text-muted-foreground pt-10">
                                  <Ticket className="mx-auto h-12 w-12 text-gray-400" />
                                  <p className="mt-4">You have no active tickets.</p>
                                  <p className="text-sm">Book your next journey from the Planner tab.</p>
                              </div>
                          )}
                          {!isTicketsLoading && bookedTickets.map(ticket => (
                              <Card key={ticket.id} className={cn("shadow-lg bg-card transition-opacity", ticket.status === 'cancelled' && 'opacity-60')}>
                                  <CardContent className="p-4">
                                      <div className="flex justify-between items-start">
                                          <div>
                                              <h4 className="font-bold text-md">{ticket.routeName}</h4>
                                              <p className="text-sm text-muted-foreground">{ticket.numberOfTickets} Ticket(s) &bull; <span className="font-semibold">{ticket.ac || 'Non-AC'}</span></p>
                                              <p className="text-sm text-muted-foreground">{ticket.departureTime} - {ticket.arrivalTime}</p>
                                              {ticket.seatNumber && <p className="text-sm font-semibold text-primary">Seat: {ticket.seatNumber.replace(/SEAT-/g, '')}</p>}
                                          </div>
                                          <div className="flex items-center gap-2">
                                              <Badge variant={ticket.status === 'confirmed' ? 'default' : 'destructive'}>
                                                  {ticket.status}
                                              </Badge>
                                              {ticket.status === 'confirmed' && (
                                                  <Button
                                                      variant="ghost"
                                                      size="icon"
                                                      className="h-6 w-6 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                      onClick={() => handleCancelTicket(ticket.id)}
                                                      disabled={isCancelling === ticket.id}
                                                      title="Cancel Ticket"
                                                  >
                                                      {isCancelling === ticket.id ? <Clock className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                                                  </Button>
                                              )}
                                          </div>
                                      </div>

                                      <div className="border-t mt-3 pt-3 flex items-center justify-between">
                                          <div>
                                              <div className="flex items-center gap-1.5">
                                                  <p className="text-xs text-muted-foreground font-mono">PNR: {ticket.pnr}</p>
                                                  {ticket.status === 'confirmed' && (
                                                  <>
                                                      <Button
                                                          variant="ghost"
                                                          size="icon"
                                                          className="h-5 w-5 text-muted-foreground"
                                                          title="Copy PNR"
                                                          onClick={() => {
                                                              navigator.clipboard.writeText(ticket.pnr);
                                                              toast({ title: "PNR Copied!", description: `${ticket.pnr} copied to clipboard.` });
                                                          }}
                                                      >
                                                          <Copy className="h-3 w-3" />
                                                      </Button>
                                                      <Button
                                                          variant="outline"
                                                          size="sm"
                                                          className="h-6 px-2 text-xs"
                                                          title="Track with PNR"
                                                          onClick={() => {
                                                              setPnrInput(ticket.pnr);
                                                              handlePnrSearch(ticket.pnr);
                                                              setActiveTab('pnr');
                                                          }}
                                                      >
                                                          Track
                                                      </Button>
                                                  </>
                                                  )}
                                              </div>
                                              <p className="text-xs text-muted-foreground mt-1">
                                                  Booked: {ticket.bookedAt ? format(new Date(ticket.bookedAt.seconds * 1000), 'PPp') : 'N/A'}
                                              </p>
                                          </div>
                                          <span className="font-semibold text-lg">₹{ticket.totalFare.toFixed(2)}</span>
                                      </div>
                                  </CardContent>
                              </Card>
                          ))}
                      </TabsContent>
                      <TabsContent value="pnr" className="flex-1 overflow-y-auto pt-4 space-y-4">
                          <Card className="shadow-lg">
                              <CardHeader>
                                  <CardTitle>Check PNR Status</CardTitle>
                                  <CardDescription>Enter a PNR to check the journey details.</CardDescription>
                              </CardHeader>
                              <CardContent>
                                  <div className="flex w-full max-w-sm items-center space-x-2">
                                      <Input
                                          type="text"
                                          placeholder="Enter 10-digit PNR"
                                          value={pnrInput}
                                          onChange={(e) => setPnrInput(e.target.value.toUpperCase())}
                                          onKeyDown={(e) => e.key === 'Enter' && handlePnrSearch()}
                                          className="uppercase"
                                      />
                                      <Button type="button" onClick={() => handlePnrSearch()} disabled={isPnrSearching}>
                                          {isPnrSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                      </Button>
                                  </div>

                                  {isPnrSearching && <Skeleton className="w-full h-48 mt-4" />}

                                  {pnrError && <p className="text-destructive mt-4">{pnrError}</p>}

                                  {pnrResult && (
                                      <Card className="mt-6 shadow-md">
                                          <CardHeader>
                                              <CardTitle className="flex items-center justify-between">
                                                  <span>Booking Details</span>
                                                  <Badge variant={pnrResult.status === 'confirmed' ? 'default' : 'secondary'}>
                                                      {pnrResult.status.toUpperCase()}
                                                  </Badge>
                                              </CardTitle>
                                              <CardDescription>PNR: <span className="font-mono">{pnrResult.pnr}</span></CardDescription>
                                          </CardHeader>
                                          <CardContent className="grid gap-6">
                                              <div className="space-y-3">
                                                  <h4 className="font-semibold text-sm flex items-center"><Ticket className="mr-2 h-4 w-4" /> Journey Info</h4>
                                                  <p><strong>Route:</strong> {pnrResult.routeName}</p>
                                                  <p><strong>Time:</strong> {pnrResult.departureTime} - {pnrResult.arrivalTime}</p>
                                                  <p><strong>Tickets:</strong> {pnrResult.numberOfTickets}</p>
                                                  <p><strong>Seat Number:</strong> {pnrResult.seatNumber ? pnrResult.seatNumber.replace(/SEAT-/g, '') : 'N/A'}</p>
                                                  <p><strong>Total Fare:</strong> ₹{pnrResult.totalFare.toFixed(2)}</p>
                                                  <p><strong>Driver:</strong> {pnrResult.driverName} ({pnrResult.busNumber})</p>
                                              </div>
                                              <div className="space-y-3">
                                                  <h4 className="font-semibold text-sm flex items-center"><CircleUserRound className="mr-2 h-4 w-4" /> Passenger Info</h4>
                                                  <p><strong>Passenger Name:</strong> {pnrResult.passengerName}</p>
                                                  <p><strong>Mobile:</strong> {pnrResult.passengerMobile}</p>
                                                  <p><strong>Passenger ID:</strong> <span className="font-mono text-xs">{pnrResult.userId}</span></p>
                                              </div>
                                          </CardContent>
                                          <CardFooter className="text-xs text-muted-foreground border-t pt-4 mt-4">
                                              <Calendar className="mr-2 h-4 w-4"/> Booked on {pnrResult.bookedAt ? format(new Date(pnrResult.bookedAt.seconds * 1000), 'PPp') : 'N/A'}
                                          </CardFooter>
                                      </Card>
                                  )}
                              </CardContent>
                          </Card>
                      </TabsContent>
                      <TabsContent value="driver_lookup" className="flex-1 overflow-y-auto pt-4 space-y-4">
                          <Card className="shadow-lg">
                              <CardHeader>
                                  <CardTitle>Driver Lookup</CardTitle>
                                  <CardDescription>Enter a Driver ID to view their details.</CardDescription>
                              </CardHeader>
                              <CardContent>
                                  <div className="flex w-full max-w-sm items-center space-x-2">
                                      <Input
                                          type="text"
                                          placeholder="Enter 10-digit Driver ID"
                                          value={driverInput}
                                          onChange={(e) => setDriverInput(e.target.value.toUpperCase())}
                                          onKeyDown={(e) => e.key === 'Enter' && handleDriverSearch()}
                                          className="uppercase"
                                      />
                                      <Button type="button" onClick={handleDriverSearch} disabled={isDriverSearching}>
                                          {isDriverSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                      </Button>
                                  </div>

                                  {isDriverSearching && <Skeleton className="w-full h-48 mt-4" />}

                                  {driverError && <p className="text-destructive mt-4">{driverError}</p>}

                                  {driverResult && (
                                      <Card className="mt-6 shadow-md">
                                          <CardHeader>
                                              <div className="flex items-center gap-4">
                                                  <Avatar className="h-16 w-16">
                                                      <AvatarImage src={driverResult.user.photoURL || undefined} alt={driverResult.user.name} />
                                                      <AvatarFallback>{driverResult.user.name.charAt(0).toUpperCase()}</AvatarFallback>
                                                  </Avatar>
                                                  <div>
                                                      <CardTitle>{driverResult.user.name}</CardTitle>
                                                      <CardDescription>
                                                          Driver ID: <span className="font-mono text-xs">{driverResult.user.customId}</span>
                                                      </CardDescription>
                                                  </div>
                                              </div>
                                          </CardHeader>
                                          <CardContent>
                                              {driverResult.route ? (
                                                  <div className="space-y-2 text-sm">
                                                      <p><strong>Bus Number:</strong> {driverResult.route.busNumber}</p>
                                                      <p><strong>Route:</strong> {driverResult.route.startRoute} to {driverResult.route.destinationRoute}</p>

                                                  </div>
                                              ) : (
                                                  <p className="text-sm text-muted-foreground">This driver does not have an active route assigned.</p>
                                              )}
                                          </CardContent>
                                      </Card>
                                  )}
                              </CardContent>
                          </Card>
                      </TabsContent>
                  </Tabs>
                </div>
            </div>

            {/* Right Column for Map */}
            <div className="relative flex-1 bg-muted/30">
                 {isClient && (
                    <LeafletMap
                      userLocation={userLocation}
                      plannedRoute={plannedRoute}
                      onRoutePlanned={onRoutePlanned}
                    />
                )}
            </div>
        </main>

        {/* Dialogs */}
        <Dialog open={showBusList} onOpenChange={setShowBusList}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                <DialogTitle>Available Direct Buses</DialogTitle>
                <DialogDescription>
                    We found some buses that match your route. Select one to see it on the map.
                </DialogDescription>
                </DialogHeader>
                <div className="max-h-[60vh] overflow-y-auto p-1 space-y-2">
                    {filteredRoutes.length > 0 ? filteredRoutes.map(route => (
                        <Card key={route.id} className="cursor-pointer hover:bg-muted/50 shadow-lg">
                            <CardContent className="p-4">
                                <div className="flex items-start justify-between mb-2">
                                    <div>
                                        <h4 className="font-semibold">{route.name}</h4>
                                        <p className="text-sm text-muted-foreground">{route.departureTime} <ArrowRight className="inline w-3 h-3 mx-1" /> {route.arrivalTime}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-semibold text-lg">₹{(route.price * (route.realTimeDistance / 1000)).toFixed(2)}</p>
                                        <p className="text-xs text-muted-foreground">per ticket</p>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between text-sm text-muted-foreground">
                                    <div className="flex items-center gap-2">
                                        <Armchair className="h-4 w-4 text-primary" />
                                        <span className={cn(route.availableSeats > 0 ? 'text-green-600' : 'text-destructive', "font-semibold")}>
                                          {route.availableSeats > 0 ? `${route.availableSeats} seats available` : 'Full'}
                                        </span>
                                    </div>
                                    <span>~{Math.round((route.realTimeDistance / 1000) * 2.5)} mins | {(route.realTimeDistance / 1000).toFixed(1)}km</span>
                                </div>
                            </CardContent>
                            <CardFooter className="p-3 border-t flex justify-end gap-2">
                                <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); handleSelectBus(route.id); }} title="View Route on Map"><Bus className="h-4 w-4 mr-2"/> View on Map</Button>
                                <Button size="sm" onClick={() => handleOpenBookingDialog(route)} title="Book Now" disabled={route.availableSeats <= 0}>
                                    {route.availableSeats > 0 ? <><Ticket className="h-4 w-4 mr-2"/> Book Now</> : 'Full'}
                                </Button>
                            </CardFooter>
                        </Card>
                    )) : (
                        <p className="text-center text-muted-foreground py-8">No direct buses found for this route.</p>
                    )}
                </div>
            </DialogContent>
        </Dialog>

        <Dialog open={isBookingDialogOpen} onOpenChange={setIsBookingDialogOpen}>
        <DialogContent>
            <DialogHeader>
            <DialogTitle>Book Ticket: {selectedRouteForBooking?.name}</DialogTitle>
            <DialogDescription>
                Confirm the number of tickets and complete your booking.
            </DialogDescription>
            </DialogHeader>
                <div className="py-4 space-y-4">
                 <div className="text-center">
                        <p className="text-sm text-muted-foreground">
                            {selectedRouteForBooking?.availableSeats} seats available on this bus.
                        </p>
                    </div>
                <div className="flex items-center justify-center space-x-4">
                        <Button
                            variant="outline"
                            size="icon"
                            className="h-10 w-10"
                            onClick={() => setNumberOfTickets(prev => Math.max(1, prev - 1))}
                        >
                            <Minus className="h-5 w-5" />
                        </Button>
                        <Input
                            type="number"
                            className="w-20 h-12 text-center text-lg font-bold"
                            value={numberOfTickets}
                            onChange={(e) => setNumberOfTickets(Math.max(1, parseInt(e.target.value) || 1))}
                            min="1"
                            max={selectedRouteForBooking?.availableSeats || 10}
                        />
                        <Button
                            variant="outline"
                            size="icon"
                            className="h-10 w-10"
                            onClick={() => setNumberOfTickets(prev => Math.min(selectedRouteForBooking?.availableSeats || 10, prev + 1))}
                        >
                            <Plus className="h-5 w-5" />
                        </Button>
                </div>
                <div className="text-center">
                        <p className="text-sm text-muted-foreground">Departs: {selectedRouteForBooking?.departureTime} &bull; Arrives: {selectedRouteForBooking?.arrivalTime}</p>
                        <p className="text-2xl font-bold mt-2">
                           Total: ₹{( (selectedRouteForBooking?.price || 0) * (selectedRouteForBooking?.realTimeDistance || 0) / 1000 * numberOfTickets).toFixed(2)}
                        </p>
                </div>
                </div>
            <DialogFooter>
            <Button variant="outline" onClick={() => setIsBookingDialogOpen(false)}>
                Cancel
            </Button>
            <Button onClick={handleProceedToPayment}>
                <Wallet className="mr-2 h-4 w-4" />
                Proceed to Payment
            </Button>
            </DialogFooter>
        </DialogContent>
        </Dialog>
        
         <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Complete Your Payment</DialogTitle>
                    <DialogDescription>
                        Scan the QR code with your payment app or use another method.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="flex justify-center">
                        <div className="p-4 bg-white rounded-lg">
                            <Image src="/qr-code.png" alt="Payment QR Code" width={200} height={200} />
                        </div>
                    </div>
                    <div className="text-center">
                        <p className="text-sm text-muted-foreground">Total Amount to be Paid:</p>
                        <p className="text-3xl font-bold">₹{( (selectedRouteForBooking?.price || 0) * (selectedRouteForBooking?.realTimeDistance || 0) / 1000 * numberOfTickets).toFixed(2)}</p>
                    </div>
                    <Separator />
                     <p className="text-xs text-center text-muted-foreground">This is a simulated payment for demonstration purposes.</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsPaymentDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleConfirmBooking} disabled={isBooking}>
                        {isBooking ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CheckCircle className="mr-2 h-4 w-4" />}
                        {isBooking ? 'Processing...' : 'I have paid'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>


        {user && userData && (
            <UserProfileDialog
                isOpen={isProfileDialogOpen}
                onOpenChange={setIsProfileDialogOpen}
                user={user}
                userData={userData}
                onProfileUpdate={handleProfileUpdate}
            />
        )}

        {user && (
            <FeedbackDialog
                isOpen={isFeedbackDialogOpen}
                onOpenChange={setIsFeedbackDialogOpen}
                userId={user.uid}
            />
        )}

        {user && (
            <IncidentReportDialog
                isOpen={isIncidentDialogOpen}
                onOpenChange={setIsIncidentDialogOpen}
                userId={user.uid}
                vehicles={[]}
            />
        )}

    </div>
  );
}


