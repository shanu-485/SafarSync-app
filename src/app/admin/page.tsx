

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut, MessageSquareQuote, Car, AlertTriangle, AreaChart, Users, ArrowRight, Search, Ticket, User, Calendar, CircleUserRound, Phone, Waypoints, Armchair, Check, Send, Loader2, Trash2 } from "lucide-react";
import { format, subMonths } from 'date-fns';


// Firebase imports for database interaction
import { db } from "@/lib/firebase";
import { collection, query, onSnapshot, doc, updateDoc, where, orderBy, getDocs, getDoc, writeBatch } from "firebase/firestore";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppLogo } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "@/components/ui/chart";
import { Bar, BarChart, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";
import type { Booking, Coordinates } from "@/lib/types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import dynamic from "next/dynamic";
import { Textarea } from "@/components/ui/textarea";
import { replyToIncident } from "@/ai/flows/reply-to-incident";


const LeafletMap = dynamic(() => import('@/components/map'), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full" />
});

// Define the structure of a driver request object, including the document ID from Firestore.
interface DriverRequest {
  id: string; // Firestore document ID
  driverName: string;
  busModel: string;
  busNumber: string;
  route?: string; // Optional for backward compatibility
  startRoute?: string;
  destinationRoute: string;
  status: "Pending" | "Approved" | "Rejected";
  price: number;
  margin: number;
  totalSeats: number;
  state: string;
  driverUid: string; // Keep track of the user UID
  stops: {id: string, name: string}[];
}

interface Feedback {
  id: string;
  feedback: string;
  userId: string;
  role: 'user' | 'driver';
  submittedAt: {
    seconds: number;
    nanoseconds: number;
  } | null;
}

interface Incident {
    id: string;
    incidentType: string;
    description: string;
    userId: string;
    reporterName?: string; 
    reporterCustomId?: string; 
    vehicleId?: string;
    status: 'new' | 'resolved'; 
    reportedAt: {
        seconds: number;
        nanoseconds: number;
    } | null;
    adminReply?: string; // Add reply field
}


interface AnalyticsData {
    name: string;
    users: number;
    routes: number;
}

interface Transaction {
    id: string;
    routeName: string;
    numberOfTickets: number;
    bookedAt: { seconds: number; nanoseconds: number; } | null;
    totalFare: number;
}

interface BookingDetails extends Booking {
    passengerName: string;
    passengerEmail: string;
    passengerMobile: string;
}

interface UserDetails {
    uid: string;
    customId: string;
    name: string;
    email: string;
    mobile: string;
    role: 'user' | 'driver' | 'admin';
    state: string;
    district: string;
    photoURL: string | null;
    gender: string;
    aadhar: string;
    currentLocation?: Coordinates;
}

interface DriverDetails {
    user: UserDetails;
    route: DriverRequest | null;
}


type FeedbackType = 'user' | 'driver';

const chartConfig = {
    users: { label: "Users", color: "hsl(var(--chart-1))" },
    routes: { label: "Routes", color: "hsl(var(--chart-2))" },
};


export default function AdminDashboard() {
  const router = useRouter();
  const { toast } = useToast();
  // State to hold the driver requests fetched from Firestore.
  const [requests, setRequests] = React.useState<DriverRequest[]>([]);
  const [feedback, setFeedback] = React.useState<Feedback[]>([]);
  const [incidents, setIncidents] = React.useState<Incident[]>([]);
  const [analyticsData, setAnalyticsData] = React.useState<AnalyticsData[]>([]);
  const [transactions, setTransactions] = React.useState<Transaction[]>([]);
  // Loading state to show a skeleton UI while data is being fetched.
  const [isLoading, setIsLoading] = React.useState(true);
  const [isFeedbackLoading, setIsFeedbackLoading] = React.useState(true);
  const [isIncidentsLoading, setIsIncidentsLoading] = React.useState(true);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = React.useState(true);
  const [isTransactionsLoading, setIsTransactionsLoading] = React.useState(true);
  const [selectedState, setSelectedState] = React.useState("All");
  const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = React.useState(false);
  const [selectedFeedbackType, setSelectedFeedbackType] = React.useState<FeedbackType>('user');

  // PNR Search State
  const [pnrInput, setPnrInput] = React.useState('');
  const [isPnrSearching, setIsPnrSearching] = React.useState(false);
  const [pnrResult, setPnrResult] = React.useState<BookingDetails | null>(null);
  const [pnrError, setPnrError] = React.useState<string | null>(null);

  // User Search State
  const [userInput, setUserInput] = React.useState('');
  const [isUserSearching, setIsUserSearching] = React.useState(false);
  const [userResult, setUserResult] = React.useState<UserDetails | null>(null);
  const [userError, setUserError] = React.useState<string | null>(null);
    
  // Driver Search State
  const [driverInput, setDriverInput] = React.useState('');
  const [isDriverSearching, setIsDriverSearching] = React.useState(false);
  const [driverResult, setDriverResult] = React.useState<DriverDetails | null>(null);
  const [driverError, setDriverError] = React.useState<string | null>(null);

  // Passenger Live Location Search State
  const [passengerIdInput, setPassengerIdInput] = React.useState('');
  const [isPassengerSearching, setIsPassengerSearching] = React.useState(false);
  const [trackedPassenger, setTrackedPassenger] = React.useState<UserDetails | null>(null);
  const [passengerSearchError, setPassengerSearchError] = React.useState<string | null>(null);
  
  // Notification states
  const [hasNewIncidents, setHasNewIncidents] = React.useState(false);
  const [hasPendingApprovals, setHasPendingApprovals] = React.useState(false);
  
  // Incident Reply State
  const [isReplyDialogOpen, setIsReplyDialogOpen] = React.useState(false);
  const [selectedIncident, setSelectedIncident] = React.useState<Incident | null>(null);
  const [replyMessage, setReplyMessage] = React.useState("");
  const [isReplying, setIsReplying] = React.useState(false);
  const [isClearingIncidents, setIsClearingIncidents] = React.useState(false);


  const indianStatesAndUTs = [
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", 
    "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala",
    "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
    "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
    "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
  ];

  // REAL-WORLD-CODE: Fetch and listen for real-time updates from the "driverRequests" collection in Firestore.
  React.useEffect(() => {
    setIsLoading(true);
    // Create a query to get all documents from the "driverRequests" collection.
    const requestsRef = collection(db, "driverRequests");
    const q = selectedState === "All" 
        ? query(requestsRef) 
        : query(requestsRef, where("state", "==", selectedState));

    // onSnapshot sets up a real-time listener. This function will be called
    // automatically whenever the data in the collection changes.
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedRequests: DriverRequest[] = [];
      let pendingCount = 0;
      querySnapshot.forEach((doc) => {
        // For each document, we spread its data and add its ID.
        const request = { id: doc.id, ...doc.data() } as DriverRequest;
        fetchedRequests.push(request);
        if (request.status === 'Pending') {
            pendingCount++;
        }
      });
      setRequests(fetchedRequests);
      setHasPendingApprovals(pendingCount > 0);
      setIsLoading(false);
    }, (error) => {
      // Handle any errors that occur while listening for updates.
      console.error("Error fetching driver requests: ", error);
      toast({
        variant: "destructive",
        title: "Database Error",
        description: "Could not fetch driver requests.",
      });
      setIsLoading(false);
    });

    // This is a cleanup function. When the component is unmounted,
    // it unsubscribes from the Firestore listener to prevent memory leaks.
    return () => unsubscribe();
  }, [selectedState, toast]);

    // REAL-WORLD-CODE: Fetch feedback from Firestore based on selected type
  React.useEffect(() => {
    if (!isFeedbackDialogOpen) return;

    setIsFeedbackLoading(true);
    // This query now sorts client-side to avoid needing a composite index in dev.
    const feedbackQuery = query(collection(db, "feedback"), where("role", "==", selectedFeedbackType));
    
    const unsubscribe = onSnapshot(feedbackQuery, (snapshot) => {
      const fetchedFeedback: Feedback[] = [];
      snapshot.forEach((doc) => {
        fetchedFeedback.push({ id: doc.id, ...doc.data() } as Feedback);
      });
      
      // Sort manually by date
      fetchedFeedback.sort((a, b) => (b.submittedAt?.seconds || 0) - (a.submittedAt?.seconds || 0));
      
      setFeedback(fetchedFeedback);
      setIsFeedbackLoading(false);
    }, (error) => {
      console.error("Error fetching feedback: ", error);
      toast({
        variant: "destructive",
        title: "Database Error",
        description: `Could not fetch ${selectedFeedbackType} feedback.`,
      });
      setIsFeedbackLoading(false);
    });

    return () => unsubscribe();
  }, [toast, isFeedbackDialogOpen, selectedFeedbackType]);

  // REAL-WORLD-CODE: Fetch incidents from Firestore
    React.useEffect(() => {
        setIsIncidentsLoading(true);
        const incidentsQuery = query(collection(db, "incidents"), orderBy("reportedAt", "desc"));
        
        const unsubscribe = onSnapshot(incidentsQuery, async (snapshot) => {
            const fetchedIncidents: Incident[] = [];
            let newIncidentCount = 0;
            
            // Get all userIds from the incidents
            const userIds = [...new Set(snapshot.docs.map(doc => doc.data().userId))];

            // Fetch user data for these userIds in a single batch if possible
            const usersData: Record<string, {name: string, customId: string}> = {};
            if (userIds.length > 0) {
                 const usersQuery = query(collection(db, "users"), where("uid", "in", userIds));
                 try {
                     const usersSnapshot = await getDocs(usersQuery);
                     usersSnapshot.forEach(userDoc => {
                         const userData = userDoc.data();
                         usersData[userDoc.id] = { name: userData.name || 'Unknown', customId: userData.customId || 'N/A' };
                     });
                 } catch (userError) {
                    // This can happen if the number of userIds > 30. Firestore 'in' query has a limit.
                    // For this app, we'll log the error. In a larger app, we'd batch the queries.
                    console.error("Could not fetch all user data for incidents:", userError);
                 }
            }

            snapshot.forEach((doc) => {
                const incidentData = doc.data() as Incident;
                if (incidentData.status === 'new') {
                    newIncidentCount++;
                }

                fetchedIncidents.push({ 
                    id: doc.id, 
                    ...incidentData,
                    reporterName: usersData[incidentData.userId]?.name,
                    reporterCustomId: usersData[incidentData.userId]?.customId,
                });
            });

            setIncidents(fetchedIncidents);
            setHasNewIncidents(newIncidentCount > 0);
            setIsIncidentsLoading(false);
        }, (error) => {
            console.error("Error fetching incidents:", error);
            if (error.code === 'failed-precondition') {
                toast({
                    variant: "destructive",
                    title: "Database Index Required",
                    description: "The query for fetching incidents requires a composite index. Please create it in your Firebase Firestore settings."
                });
            } else {
                toast({ variant: "destructive", title: "Database Error", description: "Could not fetch incidents." });
            }
            setIsIncidentsLoading(false);
        });

        return () => unsubscribe();
    }, [toast]);

  // REAL-WORLD-CODE: Fetch and process analytics data from Firestore
  React.useEffect(() => {
      const fetchAnalytics = async () => {
          setIsAnalyticsLoading(true);
          try {
              // 1. Prepare monthly slots for the last 6 months
              const monthlyData: { [key: string]: { users: number, routes: number } } = {};
              for (let i = 5; i >= 0; i--) {
                  const d = subMonths(new Date(), i);
                  const monthKey = format(d, 'yyyy-MM');
                  monthlyData[monthKey] = { users: 0, routes: 0 };
              }

              // 2. Fetch all users
              const usersSnapshot = await getDocs(collection(db, "users"));
              usersSnapshot.forEach(doc => {
                  const userData = doc.data();
                  if (userData.createdAt?.seconds) {
                      const monthKey = format(new Date(userData.createdAt.seconds * 1000), 'yyyy-MM');
                      if (monthlyData[monthKey]) {
                          monthlyData[monthKey].users++;
                      }
                  }
              });

              // 3. Fetch all approved routes
              const routesQuery = query(collection(db, "driverRequests"), where("status", "==", "Approved"));
              const routesSnapshot = await getDocs(routesQuery);
              routesSnapshot.forEach(doc => {
                  const routeData = doc.data();
                  if (routeData.submittedAt?.seconds) { // Using submittedAt as a proxy for approval date
                      const monthKey = format(new Date(routeData.submittedAt.seconds * 1000), 'yyyy-MM');
                      if (monthlyData[monthKey]) {
                          monthlyData[monthKey].routes++;
                      }
                  }
              });

              // 4. Format data for the chart
              const chartData = Object.keys(monthlyData).map(key => ({
                  name: format(new Date(key), 'MMM'),
                  users: monthlyData[key].users,
                  routes: monthlyData[key].routes,
              }));

              setAnalyticsData(chartData);

          } catch (error) {
              console.error("Error fetching analytics data:", error);
              toast({
                  variant: "destructive",
                  title: "Analytics Error",
                  description: "Could not load usage statistics."
              });
          } finally {
              setIsAnalyticsLoading(false);
          }
      };
      fetchAnalytics();
  }, [toast]);
  
    // REAL-WORLD-CODE: Fetch all bookings to display as transactions.
    React.useEffect(() => {
        setIsTransactionsLoading(true);
        const bookingsQuery = query(
            collection(db, "bookings"),
            orderBy("bookedAt", "desc")
        );

        const unsubscribe = onSnapshot(bookingsQuery, async (snapshot) => {
            const driverRequestsSnap = await getDocs(query(collection(db, "driverRequests")));
            const driverDataMap = new Map(driverRequestsSnap.docs.map(doc => [doc.id, doc.data() as DriverRequest]));

            const fetchedTransactions: Transaction[] = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() } as Booking))
                .filter(booking => booking.status === "confirmed")
                .map(bookingData => {
                    return {
                        id: bookingData.id,
                        routeName: bookingData.routeName,
                        numberOfTickets: bookingData.numberOfTickets,
                        bookedAt: bookingData.bookedAt,
                        totalFare: bookingData.totalFare || 0,
                    };
                });
            
            const transactionsWithProfit = fetchedTransactions.map(t => {
                const routeInfo = driverDataMap.get(t.id);
                const driverPrice = routeInfo?.price ?? 0;
                const margin = routeInfo?.margin ?? 0;
                const distance = 12; // This should be dynamic, but for now...
                const totalDriverFare = driverPrice * distance * t.numberOfTickets;
                const adminProfit = t.totalFare - totalDriverFare;
                return {...t, adminProfit, totalDriverFare};
            })


            setTransactions(transactionsWithProfit);
            setIsTransactionsLoading(false);
        }, (error) => {
            console.error("Error fetching transactions: ", error);
            toast({ variant: "destructive", title: "Database Error", description: "Could not fetch transaction data." });
            setIsTransactionsLoading(false);
        });

        return () => unsubscribe();
    }, [toast]);

    // Listener for tracked passenger location
  React.useEffect(() => {
    if (!trackedPassenger) return;

    const userDocRef = doc(db, "users", trackedPassenger.uid);
    const unsubscribe = onSnapshot(userDocRef, (doc) => {
        if (doc.exists()) {
            const updatedUserData = doc.data() as UserDetails;
            setTrackedPassenger(u => u ? {...u, currentLocation: updatedUserData.currentLocation } : null);
        }
    });

    return () => unsubscribe();
  }, [trackedPassenger?.uid]);


  // REAL-WORLD-CODE: This function now updates the driver's status in the Firestore database.
  const handleApprove = async (id: string) => {
    // Get a reference to the specific document in the "driverRequests" collection.
    const driverRef = doc(db, "driverRequests", id);
    try {
      // Update the "status" field of the document to "Approved".
      await updateDoc(driverRef, { status: "Approved" });
      toast({ title: "Success", description: "Driver request has been approved." });
    } catch (error) {
      console.error("Error approving request: ", error);
      toast({ variant: "destructive", title: "Update Failed", description: "Could not approve the request." });
    }
  };
  
  // REAL-WORLD-CODE: This function updates the driver's status to "Rejected" in Firestore.
  const handleReject = async (id: string) => {
    const driverRef = doc(db, "driverRequests", id);
    try {
      await updateDoc(driverRef, { status: "Rejected" });
      toast({ title: "Success", description: "Driver request has been rejected." });
    } catch (error) {
       console.error("Error rejecting request: ", error);
       toast({ variant: "destructive", title: "Update Failed", description: "Could not reject the request." });
    }
  };
  
    const handleReplyClick = (incident: Incident) => {
        setSelectedIncident(incident);
        setReplyMessage("");
        setIsReplyDialogOpen(true);
    };

    const handleSendReply = async () => {
        if (!selectedIncident || !replyMessage.trim()) {
            toast({ variant: 'destructive', title: 'Error', description: 'Reply message cannot be empty.' });
            return;
        }

        setIsReplying(true);
        try {
            const result = await replyToIncident({
                incidentId: selectedIncident.id,
                replyMessage: replyMessage,
                userId: selectedIncident.userId
            });

            if (result.success) {
                toast({ title: 'Reply Sent', description: 'The user has been notified and the incident is now resolved.' });
                setIsReplyDialogOpen(false);
                setSelectedIncident(null);
                setReplyMessage("");
            } else {
                throw new Error(result.message);
            }
        } catch (error) {
            console.error("Error sending reply:", error);
            toast({ variant: 'destructive', title: 'Failed to Send Reply', description: (error as Error).message });
        } finally {
            setIsReplying(false);
        }
    };

    const handleClearIncidentHistory = async () => {
        const resolvedIncidents = incidents.filter(i => i.status === 'resolved');
        if (resolvedIncidents.length === 0) {
            toast({ description: "No resolved incidents to clear." });
            return;
        }

        setIsClearingIncidents(true);
        try {
            const batch = writeBatch(db);
            resolvedIncidents.forEach(incident => {
                const incidentRef = doc(db, "incidents", incident.id);
                batch.delete(incidentRef);
            });
            await batch.commit();
            toast({ title: "Success", description: "Resolved incident history has been cleared." });
        } catch (error) {
            console.error("Error clearing incident history:", error);
            toast({ variant: "destructive", title: "Error", description: "Could not clear history. Please try again." });
        } finally {
            setIsClearingIncidents(false);
        }
    };

  // This function updates the local state for the margin.
  // The new margin value will be saved to Firestore when the request is approved.
  const handleMarginChange = (id: string, newMargin: number) => {
    setRequests(prev =>
        prev.map(req => 
            req.id === id ? { ...req, margin: isNaN(newMargin) ? 0 : newMargin } : req
        )
    );
  };

  // REAL-WORLD-CODE: When the margin is changed, we also need to update it in Firestore
  // so it persists even if the admin navigates away before approving.
  const updateMarginInDb = async (id: string, newMargin: number) => {
    if (isNaN(newMargin)) return;
    const driverRef = doc(db, "driverRequests", id);
    try {
      await updateDoc(driverRef, { margin: newMargin });
    } catch (error) {
      console.error("Error updating margin: ", error);
      toast({ variant: "destructive", title: "Update Failed", description: "Could not save the margin." });
    }
  };
  
  // Handler for the logout button.
  const handleLogout = () => {
    router.push('/login');
  };

  const handleFeedbackMenuClick = (type: FeedbackType) => {
    setSelectedFeedbackType(type);
    setIsFeedbackDialogOpen(true);
  };

  // Utility function to calculate the final price including the admin's margin.
  const calculateFinalPrice = (price: number, margin: number) => {
    return price * (1 + margin / 100);
  };
  
  const calculateTransactionValues = (transaction: Transaction) => {
        // This is a simplified calculation. A real app would need to store
        // driver price, margin, and distance with each booking for accuracy.
        const estimatedDistance = 12; // km, placeholder
        const estimatedDriverPricePerKm = 3; // placeholder
        const totalDriverFare = estimatedDriverPricePerKm * estimatedDistance * transaction.numberOfTickets;
        const adminProfit = transaction.totalFare - totalDriverFare;
        return { totalDriverFare, adminProfit };
    };

    const handlePnrSearch = async () => {
        if (!pnrInput.trim()) {
            setPnrError("Please enter a PNR.");
            return;
        }
        setIsPnrSearching(true);
        setPnrResult(null);
        setPnrError(null);

        try {
            const bookingRef = doc(db, "bookings", pnrInput.trim().toUpperCase());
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
            const passengerEmail = userSnap.exists() ? userSnap.data().email : "N/A";
            const passengerMobile = userSnap.exists() ? userSnap.data().mobile : "N/A";


            setPnrResult({
                ...bookingData,
                passengerName,
                passengerEmail,
                passengerMobile
            });

        } catch (err) {
            console.error("Error searching PNR:", err);
            setPnrError("An error occurred while searching. Please try again.");
            toast({ variant: "destructive", title: "Search Failed", description: "Could not retrieve booking details." });
        } finally {
            setIsPnrSearching(false);
        }
    }
    
    const handleUserSearch = async () => {
        if (!userInput.trim()) {
            setUserError("Please enter a Passenger ID.");
            return;
        }
        setIsUserSearching(true);
        setUserResult(null);
        setUserError(null);

        try {
            const usersRef = collection(db, "users");
            const q = query(usersRef, where("customId", "==", userInput.trim().toUpperCase()));
            const querySnapshot = await getDocs(q);

            if (querySnapshot.empty) {
                setUserError("No passenger found with this ID.");
                setIsUserSearching(false);
                return;
            }
            
            // Assuming customId is unique, so we take the first result
            const userData = querySnapshot.docs[0].data() as UserDetails;
            setUserResult(userData);

        } catch (err) {
            console.error("Error searching user:", err);
            setUserError("An error occurred while searching. Please try again.");
            toast({ variant: "destructive", title: "Search Failed", description: "Could not retrieve passenger details." });
        } finally {
            setIsUserSearching(false);
        }
    };
    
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

            const driverUserData = userSnapshot.docs[0].data() as UserDetails;

            // 2. Find the driver's approved route information
            const routesRef = collection(db, "driverRequests");
            const routeQuery = query(routesRef, where("driverUid", "==", driverUserData.uid), where("status", "==", "Approved"));
            const routeSnapshot = await getDocs(routeQuery);

            let driverRouteData: DriverRequest | null = null;
            if (!routeSnapshot.empty) {
                driverRouteData = routeSnapshot.docs[0].data() as DriverRequest;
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

    const handlePassengerSearch = async () => {
        if (!passengerIdInput.trim()) {
            setPassengerSearchError("Please enter a Passenger ID.");
            return;
        }
        setIsPassengerSearching(true);
        setTrackedPassenger(null);
        setPassengerSearchError(null);

        try {
            const usersRef = collection(db, "users");
            const q = query(usersRef, where("customId", "==", passengerIdInput.trim().toUpperCase()), where("role", "==", "user"));
            const querySnapshot = await getDocs(q);

            if (querySnapshot.empty) {
                setPassengerSearchError("No passenger found with this ID.");
                setIsPassengerSearching(false);
                return;
            }
            
            const passengerData = { uid: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } as UserDetails;
            
            if (!passengerData.currentLocation) {
                setPassengerSearchError("This passenger is not currently sharing their location.");
            }

            setTrackedPassenger(passengerData);

        } catch (err) {
            console.error("Error searching passenger:", err);
            setPassengerSearchError("An error occurred while searching. Please try again.");
        } finally {
            setIsPassengerSearching(false);
        }
    };


  // Shows a skeleton loader while the initial data is being fetched.
  if (isLoading && requests.length === 0) {
      return (
          <div className="flex min-h-screen flex-col bg-background">
              <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
                  <div className="flex items-center gap-2">
                      <AppLogo className="w-8 h-8" aria-label="SafarSync App Logo" />
                      <h1 className="text-xl font-semibold font-headline">SafarSync - Admin</h1>
                  </div>
              </header>
              <main className="flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
                  <Card className="shadow-lg">
                      <CardHeader>
                          <Skeleton className="h-8 w-1/2" />
                          <Skeleton className="h-4 w-3/4" />
                      </CardHeader>
                      <CardContent>
                          <Skeleton className="h-40 w-full" />
                      </CardContent>
                  </Card>
              </main>
          </div>
      )
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
        <div className="flex items-center gap-2">
            <AppLogo className="w-8 h-8" aria-label="SafarSync App Logo" />
            <h1 className="text-xl font-semibold font-headline">SafarSync - Admin</h1>
        </div>
        <div className="flex items-center gap-2 mt-4 sm:mt-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" title="View Feedback" aria-label="View Feedback">
                <MessageSquareQuote className="h-4 w-4" />
                <span className="sr-only">View Feedback</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => handleFeedbackMenuClick('user')}>Passenger Feedback</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => handleFeedbackMenuClick('driver')}>Driver Feedback</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ThemeToggle />
          <Button variant="outline" size="icon" onClick={handleLogout} title="Logout" aria-label="Logout">
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Logout</span>
          </Button>
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6">
       <Tabs defaultValue="dashboard">
          <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-5 lg:grid-cols-9">
            <TabsTrigger value="dashboard" title="Driver Approvals" className="relative">
                <Users className="mr-2"/>Approvals
                {hasPendingApprovals && <span className="absolute top-1 right-1 flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-destructive"></span></span>}
            </TabsTrigger>
            <TabsTrigger value="transactions" title="Transactions"><ArrowRight className="mr-2"/>Transactions</TabsTrigger>
            <TabsTrigger value="pnr" title="PNR Lookup"><Search className="mr-2"/>PNR</TabsTrigger>
            <TabsTrigger value="user_lookup" title="Passenger Lookup"><User className="mr-2"/>Passenger</TabsTrigger>
            <TabsTrigger value="driver_lookup" title="Driver Lookup"><Waypoints className="mr-2"/>Driver</TabsTrigger>
            <TabsTrigger value="passenger_search" title="Passenger Live Search"><Search className="mr-2" />Live Passenger</TabsTrigger>
            <TabsTrigger value="fleet" title="Fleet Management"><Car className="mr-2"/>Fleet</TabsTrigger>
            <TabsTrigger value="incidents" title="Incident Reports" className="relative">
                <AlertTriangle className="mr-2"/>Incidents
                {hasNewIncidents && <span className="absolute top-1 right-1 flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-destructive"></span></span>}
            </TabsTrigger>
            <TabsTrigger value="analytics" title="Analytics and Reports"><AreaChart className="mr-2"/>Analytics</TabsTrigger>
          </TabsList>
          
          <TabsContent value="dashboard" className="mt-6">
             <div className="flex items-center justify-between mb-4">
              <h1 className="font-semibold text-lg md:text-2xl">
                Driver Requests
              </h1>
              <div className="w-64">
                <Select value={selectedState} onValueChange={setSelectedState}>
                  <SelectTrigger aria-label="Filter by State">
                      <SelectValue placeholder="Filter by State" />
                  </SelectTrigger>
                  <SelectContent>
                      <SelectItem value="All">All States</SelectItem>
                      {indianStatesAndUTs.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle>Approve New Drivers</CardTitle>
                <CardDescription>
                  Review and approve requests from new drivers to join the network. Found {requests.length} request(s).
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Mobile View: Renders a list of cards. */}
                <div className="md:hidden">
                  {requests.map((request) => (
                    <Card key={request.id} className="mb-4">
                      <CardHeader>
                        <CardTitle className="text-base">{request.driverName}</CardTitle>
                        <CardDescription>{request.busNumber} - {request.state}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <p><span className="font-semibold">Bus Model: </span>{request.busModel}</p>
                        <p><span className="font-semibold">Route: </span>{request.startRoute && request.destinationRoute ? `${request.startRoute} to ${request.destinationRoute}` : request.route}</p>
                        <p><span className="font-semibold">Stops: </span>{request.stops?.map(s => s.name).join(', ')}</p>
                        <p><span className="font-semibold">Total Seats: </span>{request.totalSeats}</p>
                        <p><span className="font-semibold">Driver Price: </span>₹{request.price}/km</p>
                        {request.status === "Pending" ? (
                          <div className="space-y-2">
                              <Label htmlFor={`margin-mobile-${request.id}`}>Admin Margin (%)</Label>
                              <Input
                                  id={`margin-mobile-${request.id}`}
                                  type="number"
                                  title={`Admin margin for ${request.driverName}`}
                                  value={request.margin}
                                  onChange={(e) => handleMarginChange(request.id, parseInt(e.target.value))}
                                  onBlur={(e) => updateMarginInDb(request.id, parseInt(e.target.value))} // Save on blur
                                  className="h-8"
                              />
                          </div>
                        ) : null}
                        <p><span className="font-semibold">Final Price: </span>₹{calculateFinalPrice(request.price, request.margin).toFixed(2)}/km</p>
                        <div><span className="font-semibold">Status: </span> 
                          <Badge variant={request.status === "Pending" ? "secondary" : request.status === "Approved" ? "default" : "destructive"}>
                            {request.status}
                          </Badge>
                        </div>
                      </CardContent>
                      {request.status === "Pending" && (
                        <CardFooter className="flex gap-2">
                            <Button size="sm" className="w-full" onClick={() => handleApprove(request.id)} title={`Approve ${request.driverName}`}>Approve</Button>
                            <Button size="sm" variant="outline" className="w-full" onClick={() => handleReject(request.id)} title={`Reject ${request.driverName}`}>Reject</Button>
                        </CardFooter>
                      )}
                    </Card>
                  ))}
                </div>

                {/* Desktop View: Renders a table. */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Driver Name</TableHead>
                        <TableHead>Bus</TableHead>
                        <TableHead>Route</TableHead>
                        <TableHead>Total Seats</TableHead>
                        <TableHead>Driver Price</TableHead>
                        <TableHead>Admin Margin</TableHead>
                        <TableHead>Final Price</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {requests.map(request => (
                        <TableRow key={request.id}>
                          <TableCell className="font-medium">
                            {request.driverName}
                          </TableCell>
                          <TableCell>{request.busModel}<br/><span className="text-xs text-muted-foreground">{request.busNumber}</span></TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                                <span>{request.startRoute} to {request.destinationRoute}</span>
                                <span className="text-xs text-muted-foreground truncate" title={request.stops?.map(s => s.name).join(' -> ')}>{request.stops?.map(s => s.name).join(' -> ')}</span>
                            </div>
                          </TableCell>
                          <TableCell>{request.totalSeats}</TableCell>
                          <TableCell>₹{request.price.toFixed(2)}/km</TableCell>
                          <TableCell>
                            {request.status === "Pending" ? (
                                <Input
                                    type="number"
                                    value={request.margin}
                                    title={`Admin margin for ${request.driverName}`}
                                    onChange={(e) => handleMarginChange(request.id, parseInt(e.target.value))}
                                    onBlur={(e) => updateMarginInDb(request.id, parseInt(e.target.value))} // Save on blur
                                    className="w-20 h-8"
                                />
                            ) : (
                                `${request.margin}%`
                            )}
                          </TableCell>
                          <TableCell>₹{calculateFinalPrice(request.price, request.margin).toFixed(2)}/km</TableCell>
                          <TableCell>
                            <Badge variant={request.status === "Pending" ? "secondary" : request.status === "Approved" ? "default" : "destructive"}>
                              {request.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {request.status === "Pending" && (
                              <div className="flex gap-2">
                                <Button size="sm" onClick={() => handleApprove(request.id)} title={`Approve ${request.driverName}`}>Approve</Button>
                                <Button size="sm" variant="outline" onClick={() => handleReject(request.id)} title={`Reject ${request.driverName}`}>Reject</Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {requests.length === 0 && !isLoading && (
                    <div className="text-center p-8 text-muted-foreground">
                        No requests found for {selectedState === "All" ? "any state" : selectedState}.
                    </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="transactions" className="mt-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle>Recent Transactions</CardTitle>
                    <CardDescription>A log of all completed ticket bookings across the platform.</CardDescription>
                </CardHeader>
                <CardContent>
                  {isTransactionsLoading ? (
                     <Skeleton className="h-40 w-full" />
                  ) : transactions.length > 0 ? (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>PNR / Booking ID</TableHead>
                                <TableHead>Route</TableHead>
                                <TableHead>Booked On</TableHead>
                                <TableHead>Tickets</TableHead>
                                <TableHead className="text-right">Total Fare</TableHead>
                                <TableHead className="text-right">Driver Share</TableHead>
                                <TableHead className="text-right text-primary">Admin Profit</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {transactions.map(t => {
                                const { totalDriverFare, adminProfit } = calculateTransactionValues(t);
                                return (
                                <TableRow key={t.id}>
                                    <TableCell className="font-mono text-xs">{t.id}</TableCell>
                                    <TableCell className="font-medium">{t.routeName}</TableCell>
                                    <TableCell>{t.bookedAt ? format(new Date(t.bookedAt.seconds * 1000), 'Pp') : 'N/A'}</TableCell>
                                    <TableCell>{t.numberOfTickets}</TableCell>
                                    <TableCell className="text-right">₹{t.totalFare.toFixed(2)}</TableCell>
                                    <TableCell className="text-right">₹{totalDriverFare.toFixed(2)}</TableCell>
                                    <TableCell className="text-right font-semibold text-primary">+ ₹{adminProfit.toFixed(2)}</TableCell>
                                </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    ) : (
                      <div className="text-center p-8 text-muted-foreground">
                          No transactions found yet.
                      </div>
                    )}
                </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="pnr" className="mt-6">
             <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle>PNR Lookup</CardTitle>
                    <CardDescription>Enter a PNR (Booking ID) to retrieve passenger and journey details.</CardDescription>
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
                        <Button type="button" onClick={handlePnrSearch} disabled={isPnrSearching}>
                            {isPnrSearching ? <Search className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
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
                            <CardContent className="grid gap-6 md:grid-cols-2">
                                <div className="space-y-3">
                                    <h4 className="font-semibold text-sm flex items-center"><Ticket className="mr-2 h-4 w-4" /> Journey Info</h4>
                                    <p><strong>Route:</strong> {pnrResult.routeName}</p>
                                    <p><strong>Tickets:</strong> {pnrResult.numberOfTickets}</p>
                                    <p><strong>Seat:</strong> {pnrResult.seatNumber || 'N/A'}</p>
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
          <TabsContent value="user_lookup" className="mt-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle>Passenger Lookup</CardTitle>
                    <CardDescription>Enter a custom Passenger ID to retrieve their details.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex w-full max-w-sm items-center space-x-2">
                        <Input 
                            type="text" 
                            placeholder="Enter 10-digit Passenger ID" 
                            value={userInput}
                            onChange={(e) => setUserInput(e.target.value.toUpperCase())}
                            onKeyDown={(e) => e.key === 'Enter' && handleUserSearch()}
                            className="uppercase"
                        />
                        <Button type="button" onClick={handleUserSearch} disabled={isUserSearching}>
                            {isUserSearching ? <Search className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                        </Button>
                    </div>

                    {isUserSearching && <Skeleton className="w-full h-48 mt-4" />}
                    {userError && <p className="text-destructive mt-4">{userError}</p>}
                    
                    {userResult && (
                        <Card className="mt-6 shadow-md">
                            <CardHeader>
                                <div className="flex items-center gap-4">
                                    <Avatar className="h-16 w-16">
                                        <AvatarImage src={userResult.photoURL || undefined} alt={userResult.name} />
                                        <AvatarFallback>{userResult.name.charAt(0).toUpperCase()}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <CardTitle>{userResult.name}</CardTitle>
                                        <CardDescription>
                                            Passenger ID: <span className="font-mono text-xs">{userResult.customId}</span>
                                            <Badge variant="outline" className="ml-2 capitalize">{userResult.role}</Badge>
                                        </CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <p><strong>Email:</strong> {userResult.email}</p>
                                <p><strong>Mobile:</strong> {userResult.mobile}</p>
                                <p><strong>Gender:</strong> {userResult.gender}</p>
                                <p><strong>Aadhaar:</strong> {userResult.aadhar}</p>
                                <p><strong>Location:</strong> {userResult.district}, {userResult.state}</p>
                            </CardContent>
                        </Card>
                    )}
                </CardContent>
            </Card>
          </TabsContent>
           <TabsContent value="driver_lookup" className="mt-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle>Driver Lookup</CardTitle>
                    <CardDescription>Enter a custom Driver ID to retrieve their details.</CardDescription>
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
                            {isDriverSearching ? <Search className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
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
                                            <Badge variant="outline" className="ml-2 capitalize">{driverResult.user.role}</Badge>
                                        </CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div>
                                    <h4 className="font-semibold text-sm mb-2">Contact Information</h4>
                                    <p><strong>Email:</strong> {driverResult.user.email}</p>
                                    <p><strong>Mobile:</strong> {driverResult.user.mobile}</p>
                                    <p><strong>Gender:</strong> {driverResult.user.gender}</p>
                                    <p><strong>Aadhaar:</strong> {driverResult.user.aadhar}</p>
                                </div>
                                {driverResult.route && (
                                <div>
                                    <h4 className="font-semibold text-sm mb-2">Route Details</h4>
                                    <p><strong>Route:</strong> {driverResult.route.startRoute} to {driverResult.route.destinationRoute}</p>
                                    <p><strong>Bus Model:</strong> {driverResult.route.busModel}</p>
                                    <p><strong>Bus Number:</strong> {driverResult.route.busNumber}</p>
                                    <p><strong>Total Seats:</strong> {driverResult.route.totalSeats}</p>
                                    <p><strong>State:</strong> {driverResult.route.state}</p>
                                </div>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </CardContent>
            </Card>
          </TabsContent>
           <TabsContent value="passenger_search" className="mt-6">
                <Card className="shadow-lg">
                    <CardHeader>
                        <CardTitle>Passenger Live Location</CardTitle>
                        <CardDescription>Enter a Passenger ID to see their live location on the map. The passenger must be actively sharing their location.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex w-full max-w-sm items-center space-x-2">
                            <Input
                                type="text"
                                placeholder="Enter Passenger ID"
                                value={passengerIdInput}
                                onChange={(e) => setPassengerIdInput(e.target.value.toUpperCase())}
                                onKeyDown={(e) => e.key === 'Enter' && handlePassengerSearch()}
                                className="uppercase"
                            />
                            <Button type="button" onClick={handlePassengerSearch} disabled={isPassengerSearching}>
                                {isPassengerSearching ? <Search className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                            </Button>
                        </div>

                        {isPassengerSearching && <Skeleton className="w-full h-10 mt-4" />}
                        {passengerSearchError && <p className="text-destructive mt-4">{passengerSearchError}</p>}
                        
                        <div className="relative mt-6 h-[500px] rounded-lg overflow-hidden border">
                            <LeafletMap trackedPassenger={trackedPassenger} />
                        </div>
                    </CardContent>
                </Card>
            </TabsContent>
          <TabsContent value="fleet" className="mt-6">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle>Fleet Management</CardTitle>
                <CardDescription>Track all active vehicles and driver performance in real-time.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                 <div className="h-96 rounded-lg border bg-muted flex items-center justify-center">
                    <p className="text-muted-foreground">Map placeholder</p>
                </div>
                <div className="text-center p-8 text-muted-foreground">
                    Fleet details and performance metrics will be shown here.
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="incidents" className="mt-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle>Incident Reporting</CardTitle>
                            <CardDescription>Review and manage incidents reported by users.</CardDescription>
                        </div>
                        <Button 
                            variant="outline"
                            size="sm"
                            onClick={handleClearIncidentHistory}
                            disabled={isClearingIncidents || !incidents.some(i => i.status === 'resolved')}
                        >
                            {isClearingIncidents ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Trash2 className="mr-2 h-4 w-4"/>}
                            Clear Resolved
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {isIncidentsLoading ? (
                        <Skeleton className="h-40 w-full" />
                    ) : incidents.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead>Reported By</TableHead>
                                    <TableHead>Reported At</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {incidents.map((incident) => (
                                    <TableRow key={incident.id} className={cn(incident.status === 'resolved' && 'opacity-60')}>
                                        <TableCell className="capitalize font-medium">{incident.incidentType}</TableCell>
                                        <TableCell className="max-w-xs truncate" title={incident.description}>{incident.description}</TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-medium">{incident.reporterName || 'Unknown User'}</span>
                                                <span className="font-mono text-xs text-muted-foreground">{incident.reporterCustomId || incident.userId}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {incident.reportedAt ? format(new Date(incident.reportedAt.seconds * 1000), 'Pp') : 'N/A'}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={incident.status === 'new' ? 'destructive' : 'default'}>
                                                {incident.status}
                                            </Badge>
                                        </TableCell>
                                         <TableCell>
                                            {incident.status === 'new' && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleReplyClick(incident)}
                                                    title="Reply to Incident"
                                                >
                                                    <Send className="mr-2 h-4 w-4"/> Reply
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                        <div className="text-center p-8 text-muted-foreground">
                            No incidents reported yet.
                        </div>
                    )}
                </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="analytics" className="mt-6">
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle>Analytics & Reports</CardTitle>
                <CardDescription>Usage statistics, peak hours, most used routes, and more.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-8">
                <Card>
                  <CardHeader>
                    <CardTitle>Usage Statistics (Last 6 Months)</CardTitle>
                  </CardHeader>
                  <CardContent className="pl-2">
                    {isAnalyticsLoading ? (
                        <Skeleton className="h-72 w-full" />
                    ) : (
                        <ChartContainer config={chartConfig} className="h-72 w-full">
                            <ResponsiveContainer>
                                <BarChart data={analyticsData} margin={{ top: 20, right: 20, bottom: 5, left: 0 }}>
                                    <CartesianGrid vertical={false} />
                                    <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} />
                                    <YAxis />
                                    <ChartTooltip content={<ChartTooltipContent />} />
                                    <ChartLegend content={<ChartLegendContent />} />
                                    <Bar dataKey="users" fill="var(--color-users)" radius={4} />
                                    <Bar dataKey="routes" fill="var(--color-routes)" radius={4} />
                                </BarChart>
                            </ResponsiveContainer>
                        </ChartContainer>
                    )}
                  </CardContent>
                </Card>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                     <Card>
                        <CardHeader>
                            <CardTitle>Peak Hours</CardTitle>
                        </CardHeader>
                        <CardContent>
                             <div className="text-center p-8 text-muted-foreground">
                                Peak hours chart placeholder.
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Most Used Routes</CardTitle>
                        </CardHeader>
                        <CardContent>
                             <div className="text-center p-8 text-muted-foreground">
                                Most used routes list placeholder.
                            </div>
                        </CardContent>
                    </Card>
                 </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

       <Dialog open={isFeedbackDialogOpen} onOpenChange={setIsFeedbackDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="capitalize">{selectedFeedbackType === 'user' ? 'Passenger' : 'Driver'} Feedback</DialogTitle>
            <DialogDescription>
              Recent feedback submitted by {selectedFeedbackType}s.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto p-1">
            {isFeedbackLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : feedback.length > 0 ? (
              feedback.map(item => (
                <div key={item.id} className="p-3 rounded-md border text-sm">
                  <p className="italic">"{item.feedback}"</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    - {item.submittedAt ? format(new Date(item.submittedAt.seconds * 1000), 'PPp') : 'Just now'}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-center text-muted-foreground p-8">No {selectedFeedbackType} feedback submitted yet.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

        <Dialog open={isReplyDialogOpen} onOpenChange={setIsReplyDialogOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Reply to Incident</DialogTitle>
                    <DialogDescription>
                        Your response will be sent to the user and this incident will be marked as resolved.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <div className="p-3 rounded-md border bg-muted">
                        <p className="text-sm font-semibold">{selectedIncident?.incidentType.toUpperCase()}</p>
                        <p className="text-sm text-muted-foreground italic">"{selectedIncident?.description}"</p>
                    </div>
                    <Textarea
                        placeholder="Type your response to the user here..."
                        rows={5}
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsReplyDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleSendReply} disabled={isReplying}>
                        {isReplying && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                        Send Reply & Resolve
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

    </div>
  );
}
