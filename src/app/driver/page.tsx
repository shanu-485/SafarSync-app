

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Loader2, LogOut, CheckCircle, XCircle, Clock, Users, BusFront, LocateFixed, User as UserIcon, Edit, MessageSquareQuote, X, Ticket, Search, CircleUserRound, Calendar, PlayCircle, MapPin, Bell, PlusCircle, AlertCircle, Compass, Armchair, Route as RouteIcon, Trash2, AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import React from "react";
import dynamic from "next/dynamic";
import { format, addMinutes } from 'date-fns';


// Firebase imports
import { db, auth } from "@/lib/firebase";
import { collection, addDoc, query, where, onSnapshot, DocumentData, doc, updateDoc as updateFirestoreDoc, getDoc, getDocs, Timestamp } from "firebase/firestore";
import { useAuthState } from "react-firebase-hooks/auth";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { AppLogo } from "@/components/icons";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import UserProfileDialog from "@/components/user-profile-dialog";
import FeedbackDialog from "@/components/feedback-dialog";


import type { Coordinates, Booking, Journey, Route as RouteType } from "@/lib/types";
import { indianStatesAndDistricts } from "@/lib/states-and-districts";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend as RechartsLegend,
  ResponsiveContainer
} from 'recharts';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { startJourney, StartJourneyOutput } from "@/ai/flows/start-journey";
import { updateJourneyDelay } from "@/ai/flows/update-journey-delay";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useNotifications } from "@/hooks/use-notifications";
import IncidentReportDialog from "@/components/incident-report-dialog";

// Dynamically import the Map component to prevent SSR issues with Leaflet.
const LeafletMap = dynamic(() => import('@/components/map'), { 
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-md" />
});

// Schema for the registration form
const formSchema = z.object({
  state: z.string({ required_error: "Please select a state." }),
  startRoute: z.string({ required_error: "Start location is required." }),
  destinationRoute: z.string({ required_error: "Destination is required." }),
  price: z.coerce.number().min(1, "Price must be at least 1."),
  totalSeats: z.coerce.number().int().min(10, "Bus must have at least 10 seats.").max(100, "Bus cannot have more than 100 seats."),
  journeyTime: z.enum(['morning', 'afternoon', 'evening', 'night']),
  stops: z.string().min(1, "Please enter at least one intermediate stop."),
  ac: z.enum(['AC', 'Non-AC'], { required_error: "Please select AC or Non-AC."}),
}).refine(data => data.startRoute !== data.destinationRoute, {
  message: "Start and destination cannot be the same.",
  path: ["destinationRoute"],
});

interface UserDoc {
  name: string;
  email: string;
  customId: string;
  photoURL: string | null;
  role: "user" | "driver" | "admin";
  mobile: string;
  state: string;
  district: string;
  busModel?: string;
  busNumber?: string;
  gender: string;
  aadhar: string;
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
}

interface DriverRequest extends DocumentData {
    id: string;
    status: 'Pending' | 'Approved' | 'Rejected';
    startRoute: string;
    destinationRoute: string;
    busModel: string;
    busNumber: string;
    driverName: string;
    departureTime: string;
    arrivalTime: string;
    totalSeats: number;
    stops: {id: string, name: string}[];
    ac: 'AC' | 'Non-AC';
}


const demandData = [
  { name: '6-8am', demand: 80 },
  { name: '8-10am', demand: 150 },
  { name: '10am-12pm', demand: 90 },
  { name: '12-2pm', demand: 70 },
  { name: '2-4pm', demand: 85 },
  { name: '4-6pm', demand: 180 },
  { name: '6-8pm', demand: 130 },
];

// This is the registration form for new drivers.
function DriverRegistrationForm({ isDialog = false, onFormSubmit, userData }: { isDialog?: boolean, onFormSubmit?: () => void, userData: UserDoc | null }) {
  const { toast } = useToast();
  const router = useRouter();
  const [isLoading, setIsLoading] = React.useState(false);
  const [districts, setDistricts] = React.useState<string[]>([]);
  
  const indianStatesAndUTs = Object.keys(indianStatesAndDistricts);
  
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      price: "" as any,
      totalSeats: "" as any,
      journeyTime: 'morning',
      stops: "",
      ac: 'Non-AC',
    },
  });

  const selectedState = form.watch("state");

  React.useEffect(() => {
    if (selectedState) {
        setDistricts((indianStatesAndDistricts as any)[selectedState] || []);
        form.setValue("startRoute", "");
        form.setValue("destinationRoute", "");
    }
  }, [selectedState, form]);
  
  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    
    try {
      const user = auth.currentUser;
      if (!user || !userData) {
        toast({ variant: "destructive", title: "Authentication Error", description: "You must be signed in to register as a driver."});
        router.push('/signup'); // Redirect to sign up if not authenticated
        return;
      }
      
      const timeMappings = {
        morning: { departureTime: '09:00 AM', arrivalTime: '10:30 AM' },
        afternoon: { departureTime: '02:00 PM', arrivalTime: '03:30 PM' },
        evening: { departureTime: '06:00 PM', arrivalTime: '07:30 PM' },
        night: { departureTime: '10:00 PM', arrivalTime: '11:30 PM' },
      };
      
      const intermediateStops = values.stops.split(',').map(s => s.trim()).filter(s => s);
      const allStopNames = [values.startRoute, ...intermediateStops, values.destinationRoute];
      const allStops = allStopNames.map((name, index) => ({
          id: `${name.replace(/\s+/g, '-')}-${index}`,
          name: name
      }));


      const docData = {
          ...values,
          stops: allStops,
          ...timeMappings[values.journeyTime],
          driverUid: user.uid,
          driverName: userData.name,
          busModel: userData.busModel || 'Not Set',
          busNumber: userData.busNumber || 'Not Set',
          status: "Pending",
          margin: 15,
          submittedAt: new Date(),
      };


      const docRef = await addDoc(collection(db, "driverRequests"), docData);

      toast({
            title: "Request Submitted!",
            description: "Your request has been sent and is now under review."
      });
      if (isDialog && onFormSubmit) {
          onFormSubmit();
      } else {
        auth.signOut(); 
        router.push('/login');
      }
      
    } catch (e) {
      console.error("Error adding document: ", e);
      toast({ variant: "destructive", title: "Submission Failed", description: "Could not save your request. Please try again." });
    } finally {
      setIsLoading(false);
    }
  }

  const formContent = (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="state"
          render={({ field }) => (
            <FormItem>
              <FormLabel>State of Operation</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a state" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {indianStatesAndUTs.map((state) => (
                    <SelectItem key={state} value={state}>
                      {state}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="startRoute"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Location</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value}
                  disabled={!districts.length}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a starting district" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {districts.map((d) => (
                      <SelectItem key={`start-${d}`} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="destinationRoute"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Destination</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  value={field.value}
                  disabled={!districts.length}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a destination district" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {districts.map((d) => (
                      <SelectItem key={`end-${d}`} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="stops"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Intermediate Stops</FormLabel>
              <FormControl>
                <Input
                  placeholder="e.g., Stop A, Stop B, Stop C"
                  {...field}
                />
              </FormControl>
               <FormDescription>
                Enter a comma-separated list of major stops between the start and destination.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="journeyTime"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Journey Time</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select time interval" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="morning">Morning (6am - 12pm)</SelectItem>
                    <SelectItem value="afternoon">
                      Afternoon (12pm - 5pm)
                    </SelectItem>
                    <SelectItem value="evening">Evening (5pm - 9pm)</SelectItem>
                    <SelectItem value="night">Night (9pm - 6am)</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
           <FormField
            control={form.control}
            name="ac"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Bus Type</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select bus type" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="Non-AC">Non-AC</SelectItem>
                    <SelectItem value="AC">AC</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="price"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Service Price (₹ per km)</FormLabel>
                <FormControl>
                  <Input type="number" placeholder="e.g., 5" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="totalSeats"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Total Bus Seats</FormLabel>
                <FormControl>
                  <Input type="number" placeholder="e.g., 45" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button
          type="submit"
          className="w-full"
          disabled={isLoading}
          title="Send Request for Approval"
        >
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Send Request for Approval
        </Button>
      </form>
    </Form>
  );

  if (isDialog) {
    return formContent;
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <Card className="w-full max-w-2xl shadow-lg">
            <CardHeader>
                <div className="space-y-1">
                    <CardTitle className="flex items-center gap-2 text-2xl">
                        <AppLogo className="w-8 h-8" aria-label="SafarSync App Logo" />
                        Driver Service Registration
                    </CardTitle>
                    <CardDescription>
                        Your profile is set up. Fill out the form below to apply for your first bus route.
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent>
                {formContent}
            </CardContent>
        </Card>
    </main>
  );
}

// This is the new Driver Dashboard component for logged-in drivers
function DriverDashboard({ user, userData, driverRequests, onProfileUpdate }: { user: any, userData: UserDoc, driverRequests: DriverRequest[], onProfileUpdate: (newUserData: Partial<UserDoc>) => void }) {
    const router = useRouter();
    const { toast } = useToast();
    const [driverLocation, setDriverLocation] = React.useState<Coordinates | null>(null);
    const [mapCenter, setMapCenter] = React.useState<Coordinates | null>(null);
    const [isProfileDialogOpen, setIsProfileDialogOpen] = React.useState(false);
    const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = React.useState(false);
    const [isIncidentDialogOpen, setIsIncidentDialogOpen] = React.useState(false);
    const [isNotificationSidebarOpen, setIsNotificationSidebarOpen] = React.useState(false);
    const [isNewRouteDialogOpen, setIsNewRouteDialogOpen] = React.useState(false);
    const [hasUnreadNotifications, setHasUnreadNotifications] = React.useState(false);
    
    // Journey State
    const [isStartingJourney, setIsStartingJourney] = React.useState(false);
    const [currentJourney, setCurrentJourney] = React.useState<StartJourneyOutput | null>(null);
    const [journeyError, setJourneyError] = React.useState<string | null>(null);
    const locationIntervalRef = React.useRef<NodeJS.Timeout | null>(null);
    const [delayInput, setDelayInput] = React.useState('');
    const [isUpdatingDelay, setIsUpdatingDelay] = React.useState(false);
    const [currentOccupancy, setCurrentOccupancy] = React.useState(0);
    const [selectedRouteId, setSelectedRouteId] = React.useState<string | null>(null);

    const approvedRequests = driverRequests.filter(r => r.status === 'Approved') as RouteType[];
    const { notifications, addNotification, clearAllNotifications } = useNotifications(user?.uid, approvedRequests);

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
    
    const selectedRoute = approvedRequests.find(r => r.id === selectedRouteId);

    React.useEffect(() => {
        if (approvedRequests.length > 0 && !selectedRouteId) {
            setSelectedRouteId(approvedRequests[0].id);
        }
    }, [approvedRequests, selectedRouteId]);

    // REAL-WORLD-CODE: Get driver's current geolocation and send updates to Firestore.
    React.useEffect(() => {
        const watchId = navigator.geolocation.watchPosition(
            (position) => {
                const newLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                };
                setDriverLocation(newLocation);
                 // If a journey is active, update its location in Firestore.
                if (currentJourney) {
                    const journeyDocRef = doc(db, "journeys", currentJourney.journeyId);
                    updateFirestoreDoc(journeyDocRef, { currentLocation: newLocation });
                }
            },
            () => {
                toast({
                    variant: "destructive",
                    title: "Location Error",
                    description: "Could not get your location. Please enable location services.",
                });
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );

        return () => navigator.geolocation.clearWatch(watchId);
    }, [currentJourney, toast]);
    
    // Listen for changes in seat assignments for the current journey
    React.useEffect(() => {
        if (!currentJourney) {
            setCurrentOccupancy(0);
            return;
        };

        const routeData = driverRequests.find(r => r.id === currentJourney.routeId);
        if (!routeData) return;

        const journeyStops = routeData.stops;
        const currentStopIndex = 0; // This would be dynamic in a real app based on location

        const seatAssignmentsQuery = query(
            collection(db, 'seatAssignments'),
            where('journeyId', '==', currentJourney.journeyId)
        );

        const unsubscribe = onSnapshot(seatAssignmentsQuery, (snapshot) => {
            let occupiedCount = 0;
            snapshot.forEach((doc) => {
                const seatData = doc.data();
                const isOccupiedInCurrentSegment = seatData.segments.some((segment: any) => {
                    const segmentStartIndex = journeyStops.findIndex(s => s.id === segment.startStopId);
                    const segmentEndIndex = journeyStops.findIndex(s => s.id === segment.endStopId);
                    // Check if the current stop is within this segment
                    return currentStopIndex >= segmentStartIndex && currentStopIndex < segmentEndIndex;
                });
                if (isOccupiedInCurrentSegment) {
                    occupiedCount++;
                }
            });
            setCurrentOccupancy(occupiedCount);
        });

        return () => unsubscribe();
    }, [currentJourney, driverRequests]);


    const handleLogout = () => {
        auth.signOut();
        router.push('/login');
    };
    
    const handleCenterOnDriver = () => {
        if (driverLocation) {
            setMapCenter(driverLocation);
        }
    };
    
    const handleStartJourney = async (routeId: string) => {
        if (!driverLocation) {
            toast({ variant: "destructive", title: "Location Unavailable", description: "Cannot start journey without your location."});
            return;
        }
        setIsStartingJourney(true);
        setJourneyError(null);
        try {
            const result = await startJourney({
                driverUid: user.uid,
                routeId: routeId,
                startLocation: driverLocation
            });
            setCurrentJourney(result);
            toast({ title: "Journey Started!", description: `Share this Tracking ID with passengers: ${result.trackingId}`});
        } catch (error) {
            console.error("Error starting journey:", error);
            setJourneyError("Failed to start the journey. Please try again.");
            toast({ variant: "destructive", title: "Error", description: "Could not start the journey." });
        } finally {
            setIsStartingJourney(false);
        }
    };

    const handleUpdateDelay = async () => {
        if (!currentJourney || !delayInput) return;
        const delay = parseInt(delayInput, 10);
        if (isNaN(delay) || delay < 0) {
            toast({ variant: "destructive", title: "Invalid Input", description: "Please enter a valid number for the delay." });
            return;
        }

        setIsUpdatingDelay(true);
        try {
            const result = await updateJourneyDelay({
                journeyId: currentJourney.journeyId,
                delayInMinutes: delay,
            });
            if (result.success) {
                toast({ title: "Delay Reported", description: `Journey delay updated to ${delay} minutes.` });
                setDelayInput('');
            } else {
                toast({ variant: "destructive", title: "Update Failed", description: result.message });
            }
        } catch (error) {
            console.error("Error updating delay:", error);
            toast({ variant: "destructive", title: "Error", description: "Could not report the delay." });
        } finally {
            setIsUpdatingDelay(false);
        }
    };

    const getStatusBadge = (status: DriverRequest['status']) => {
        switch (status) {
            case "Approved":
                return <Badge variant="default" className="bg-green-500 hover:bg-green-600">Approved</Badge>;
            case "Rejected":
                return <Badge variant="destructive">Rejected</Badge>;
            default: // Pending
                return <Badge variant="secondary">Pending</Badge>;
        }
    };

    return (
      <div className="h-screen w-screen overflow-auto bg-background">
            <header className="sticky top-0 z-50 mt-2.5 w-full bg-background/95 px-4 backdrop-blur-sm">
                <div className="flex h-10 items-center gap-2">
                    <AppLogo className="w-8 h-8" />
                    <h1 className="text-xl font-semibold font-headline ml-2">Driver Dashboard</h1>
                    <div className="flex-1"></div>

                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setIsIncidentDialogOpen(true)} title="Report an Incident"><AlertTriangle className="h-4 w-4"/></Button>
                        <Sheet open={isNotificationSidebarOpen} onOpenChange={handleNotificationOpenChange}>
                            <SheetTrigger asChild>
                                <Button variant="ghost" size="icon" title="Notifications" className="relative">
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
                                            'bg-muted'
                                            )}>
                                            <div className="flex items-center gap-2 text-base font-semibold">
                                                {notif.type === 'delay' && <AlertCircle className="text-amber-500"/>}
                                                {notif.type === 'reply' && <MessageSquareQuote className="text-blue-500"/>}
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

                        <ThemeToggle />
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="flex items-center gap-2">
                                    <Avatar className="h-8 w-8">
                                        <AvatarImage src={userData?.photoURL || undefined} alt={`${userData?.name}'s profile picture`} />
                                        <AvatarFallback>{userData?.name?.charAt(0).toUpperCase()}</AvatarFallback>
                                    </Avatar>
                                    <span className="hidden md:inline">{userData.name}</span>
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setIsProfileDialogOpen(true)}>
                                    <UserIcon className="mr-2 h-4 w-4" />
                                    <span>Edit Profile</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setIsFeedbackDialogOpen(true)}>
                                    <MessageSquareQuote className="mr-2 h-4 w-4" />
                                    <span>Give Feedback</span>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button variant="outline" size="icon" onClick={handleLogout} title="Logout">
                            <LogOut className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </header>
            
            <main className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
                    <Tabs defaultValue="dashboard" className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                        <TabsTrigger value="journey">Live Journey</TabsTrigger>
                        <TabsTrigger value="routes">My Routes</TabsTrigger>
                    </TabsList>
                    <TabsContent value="dashboard" className="mt-6">
                        <div className="grid md:grid-cols-2 gap-6">
                            <Card className="shadow-lg">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2"><Users className="text-primary"/> AI Demand Forecast</CardTitle>
                                    <CardDescription>Predicted passenger demand for your approved routes by time of day.</CardDescription>
                                </CardHeader>
                                <CardContent className="h-[250px] pl-0">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={demandData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                            <CartesianGrid strokeDasharray="3 3" />
                                            <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false}/>
                                            <YAxis fontSize={12} tickLine={false} axisLine={false} />
                                            <RechartsTooltip cursor={{fill: 'hsl(var(--muted))'}} contentStyle={{backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))'}}/>
                                            <Bar dataKey="demand" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </CardContent>
                            </Card>
                             <Card className="shadow-lg">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2"><RouteIcon className="text-primary"/> Route Viewer</CardTitle>
                                    <CardDescription>Select an approved route to see the stop timeline.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                     <Select value={selectedRouteId || ''} onValueChange={setSelectedRouteId}>
                                        <SelectTrigger aria-label="Select a route">
                                            <SelectValue placeholder="Select an approved route" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {approvedRequests.map(route => (
                                                <SelectItem key={route.id} value={route.id}>
                                                    {route.startRoute} to {route.destinationRoute}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    
                                    {selectedRoute && (
                                        <div className="relative pt-6 px-4">
                                            <div className="absolute left-8 top-8 bottom-8 w-1 bg-border rounded-full" />
                                            <ul className="space-y-8">
                                                {selectedRoute.stops.map((stop, index) => (
                                                    <li key={stop.id} className="relative flex items-center gap-4">
                                                        <div className={cn("z-10 flex h-7 w-7 items-center justify-center rounded-full",
                                                            index === 0 ? "bg-primary text-primary-foreground" : 
                                                            index === selectedRoute.stops.length -1 ? "bg-primary text-primary-foreground" : 
                                                            "bg-secondary text-secondary-foreground"
                                                        )}>
                                                            <MapPin className="h-4 w-4" />
                                                        </div>
                                                        <span className={cn(
                                                            "font-semibold", 
                                                            index === 0 ? "text-primary" : 
                                                            index === selectedRoute.stops.length -1 ? "text-primary" : "text-foreground"
                                                        )}>{stop.name}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {!selectedRoute && approvedRequests.length > 0 && (
                                        <p className="text-muted-foreground text-center py-4">Select a route to begin.</p>
                                    )}
                                    {approvedRequests.length === 0 && (
                                         <div className="text-center text-muted-foreground py-8">
                                            <p>Your submitted routes are pending review, or you haven't submitted one yet.</p>
                                            <Button size="sm" variant="link" onClick={() => setIsNewRouteDialogOpen(true)}>
                                                Apply for First Route
                                            </Button>
                                        </div>
                                    )}

                                </CardContent>
                            </Card>
                        </div>
                        {approvedRequests.length > 0 && (
                             <div className="relative mt-6 h-[400px] lg:h-[500px] rounded-lg overflow-hidden border">
                                <LeafletMap />
                            </div>
                        )}
                    </TabsContent>
                    <TabsContent value="journey" className="mt-6">
                        <Card className="shadow-lg">
                            <CardHeader>
                                <CardTitle>Live Journey Control</CardTitle>
                                <CardDescription>Start your trip to generate a tracking ID and view the passenger manifest.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {!currentJourney ? (
                                    <div className="flex flex-col items-center justify-center text-center p-8 border-2 border-dashed rounded-lg">
                                        <p className="mb-4 text-muted-foreground">Select an approved route and click the button to begin your journey.</p>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                 <Button 
                                                    size="lg" 
                                                    disabled={isStartingJourney || approvedRequests.length === 0}
                                                >
                                                    {isStartingJourney ? (
                                                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                                                    ) : (
                                                        <PlayCircle className="mr-2 h-5 w-5" />
                                                    )}
                                                    {isStartingJourney ? "Starting..." : "Start Journey"}
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent>
                                                <DropdownMenuLabel>Select a route to start</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {approvedRequests.map(route => (
                                                    <DropdownMenuItem key={route.id} onSelect={() => handleStartJourney(route.id)}>
                                                        {route.startRoute} to {route.destinationRoute}
                                                    </DropdownMenuItem>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>

                                        {approvedRequests.length === 0 && <p className="text-xs text-destructive mt-2">You have no approved routes to start a journey.</p>}
                                        {journeyError && <p className="text-destructive mt-4">{journeyError}</p>}
                                    </div>
                                ) : (
                                    <div>
                                        <div className="mb-6 bg-secondary/50 p-4 rounded-lg space-y-4">
                                            <div>
                                                <h3 className="font-semibold">Current Journey Details</h3>
                                                <Separator className="my-2"/>
                                                <div className="flex items-center justify-between text-sm">
                                                    <div>
                                                        <strong>Status:</strong> 
                                                        <Badge variant="default" className="ml-2 bg-green-500 hover:bg-green-600">In Progress</Badge>
                                                    </div>
                                                    <div className="flex items-center gap-2 font-semibold">
                                                        <Armchair className="h-5 w-5 text-primary" />
                                                        <span>{currentOccupancy} / {driverRequests.find(r => r.id === currentJourney.routeId)?.totalSeats || 'N/A'} Seats Filled</span>
                                                    </div>
                                                </div>
                                                <div className="mt-2 text-sm flex items-center gap-2">
                                                    <strong className="text-muted-foreground">Tracking ID:</strong> 
                                                    <code className="font-mono text-base font-bold text-primary">{currentJourney.trackingId}</code>
                                                    <Button variant="outline" size="sm" onClick={() => {
                                                        navigator.clipboard.writeText(currentJourney.trackingId);
                                                        toast({ title: "Copied!", description: "Tracking ID copied to clipboard." });
                                                    }}>Copy ID</Button>
                                                </div>
                                            </div>

                                            <div>
                                                <h3 className="font-semibold">Report a Delay</h3>
                                                <Separator className="my-2"/>
                                                <div className="flex items-center gap-2">
                                                    <Input 
                                                        type="number" 
                                                        placeholder="e.g., 15" 
                                                        className="max-w-[120px]"
                                                        value={delayInput}
                                                        onChange={(e) => setDelayInput(e.target.value)}
                                                    />
                                                    <span className="text-sm text-muted-foreground">minutes</span>
                                                    <Button onClick={handleUpdateDelay} disabled={isUpdatingDelay}>
                                                        {isUpdatingDelay && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                                        Report Delay
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>

                                        <h3 className="font-semibold mb-2">Passenger List ({currentJourney.passengers.length} passengers)</h3>
                                        <div className="border rounded-md">
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead className="w-[100px]">Seat No.</TableHead>
                                                        <TableHead>Passenger Name</TableHead>
                                                        <TableHead>PNR</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {currentJourney.passengers.map((passenger, index) => (
                                                        <TableRow key={index}>
                                                            <TableCell className="font-bold">{passenger.seatNumber}</TableCell>
                                                            <TableCell>{passenger.userName}</TableCell>
                                                            <TableCell className="font-mono text-xs">{passenger.pnr}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                    <TabsContent value="routes" className="mt-6">
                        <Card className="shadow-lg">
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>My Service Routes</CardTitle>
                                    <CardDescription>Manage your submitted bus routes and their approval status.</CardDescription>
                                </div>
                                <Dialog open={isNewRouteDialogOpen} onOpenChange={setIsNewRouteDialogOpen}>
                                    <DialogTrigger asChild>
                                        <Button>
                                            <PlusCircle className="mr-2 h-4 w-4"/>
                                            Apply for New Route
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="max-w-2xl">
                                        <DialogHeader>
                                            <DialogTitle>New Route Application</DialogTitle>
                                            <DialogDescription>Fill out the details for your new service route.</DialogDescription>
                                        </DialogHeader>
                                        <div className="max-h-[70vh] overflow-y-auto p-1">
                                           <DriverRegistrationForm isDialog={true} onFormSubmit={() => setIsNewRouteDialogOpen(false)} userData={userData} />
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            </CardHeader>
                            <CardContent>
                                {driverRequests.length > 0 ? (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Route</TableHead>
                                            <TableHead>Time</TableHead>
                                            <TableHead>Total Seats</TableHead>
                                            <TableHead>Status</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {driverRequests.map((request) => (
                                            <TableRow key={request.id}>
                                                <TableCell className="font-medium">{request.startRoute} to {request.destinationRoute}</TableCell>
                                                <TableCell>{request.departureTime} - {request.arrivalTime}</TableCell>
                                                <TableCell>{request.totalSeats}</TableCell>
                                                <TableCell>{getStatusBadge(request.status)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                                ) : (
                                    <p className="text-center text-muted-foreground p-8">You have not submitted any route applications yet.</p>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </main>
        {user && userData && (
            <UserProfileDialog
                isOpen={isProfileDialogOpen}
                onOpenChange={setIsProfileDialogOpen}
                user={user}
                userData={userData}
                onProfileUpdate={onProfileUpdate}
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

// This is the main page component that decides what to show.
export default function DriverPage() {
  const [user, loading, error] = useAuthState(auth);
  const { toast } = useToast();
  const [driverRequests, setDriverRequests] = React.useState<DriverRequest[]>([]);
  const [userData, setUserData] = React.useState<UserDoc | null>(null);
  const [isDataLoading, setIsDataLoading] = React.useState(true);
  const router = useRouter();

  // REAL-WORLD-CODE: Listen for the driver's data from `users` and `driverRequests` collections.
  React.useEffect(() => {
    if (loading) {
      return;
    }
    if (!user) {
      setIsDataLoading(false);
      // If no user, redirect to login, signup won't have driver-specific fields
      router.push('/login');
      return;
    }

    setIsDataLoading(true);
    
    const userDocRef = doc(db, "users", user.uid);
    const q = query(collection(db, "driverRequests"), where("driverUid", "==", user.uid));
    
    const unsubUser = onSnapshot(userDocRef, (doc) => {
      if (doc.exists()) {
        const data = doc.data() as UserDoc;
        // If user is not a driver, redirect them away.
        if (data.role !== 'driver') {
            toast({ variant: "destructive", title: "Access Denied", description: "You are not registered as a driver."});
            router.push('/');
            return;
        }
        setUserData(data);
      } else {
        toast({ variant: "destructive", title: "User Error", description: "Could not find your user profile."});
        auth.signOut();
        router.push('/login');
      }
    }, (err) => {
      console.error("Error fetching user data:", err);
      toast({ variant: "destructive", title: "Database Error", description: "Could not fetch your profile data."});
      setIsDataLoading(false);
    });

    const unsubRequest = onSnapshot(q, (querySnapshot) => {
      const requests: DriverRequest[] = [];
      querySnapshot.forEach(doc => {
          requests.push({ id: doc.id, ...doc.data() } as DriverRequest);
      });
      setDriverRequests(requests);
      setIsDataLoading(false);
    }, (err) => {
      console.error("Error fetching driver request status:", err);
      toast({ variant: "destructive", title: "Database Error", description: "Could not fetch your application status."});
      setIsDataLoading(false);
    });
    
    return () => {
      unsubUser();
      unsubRequest();
    };
  }, [user, loading, toast, router]);

   const handleProfileUpdate = (newUserData: Partial<UserDoc>) => {
    setUserData(prev => prev ? { ...prev, ...newUserData } : null);
  };


  // Main loading state while checking auth and fetching data.
  if (loading || isDataLoading) {
      return (
          <div className="flex min-h-screen items-center justify-center bg-background">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-muted-foreground">Loading Driver Portal...</p>
            </div>
          </div>
      );
  }

  // If there's an authenticated user who is a driver, decide what to show.
  if (user && userData) {
      // If no requests exist, show the registration form for the first time.
      if (driverRequests.length === 0) {
        return <DriverRegistrationForm userData={userData} />;
      }
      // If requests exist, show the dashboard.
      return <DriverDashboard user={user} userData={userData} driverRequests={driverRequests} onProfileUpdate={handleProfileUpdate} />;
  }
  
  // If no user is logged in, show a prompt to log in.
  // This state is less likely to be hit due to the useEffect redirect, but it's a good fallback.
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md shadow-lg">
            <CardHeader>
                <CardTitle>Driver Portal</CardTitle>
                <CardDescription>Please log in to access the driver portal.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button className="w-full" onClick={() => router.push('/login')}>Login</Button>
            </CardContent>
        </Card>
    </main>
  );
}

    
