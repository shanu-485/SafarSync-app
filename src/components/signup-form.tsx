
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Loader2 } from "lucide-react";
import { useRouter } from 'next/navigation';
import React from 'react';

// REAL-WORLD-CODE: Import Firebase services for auth, db, and storage
import { auth, db, storage } from "@/lib/firebase";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, setDoc, getDoc, collection, query, where, getDocs } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { indianStatesAndDistricts } from "@/lib/states-and-districts";


import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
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
} from "@/components/ui/select"
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

// Updated schema to include new fields
const formSchema = z.object({
  role: z.enum(["user", "driver"], { required_error: "Please select a role." }),
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  mobile: z.string().regex(/^\d{10}$/, "Please enter a valid 10-digit mobile number."),
  state: z.string({ required_error: "Please select your state." }),
  district: z.string({ required_error: "Please select your district." }),
  profilePicture: z.instanceof(File).optional(),
  busModel: z.string().optional(),
  busNumber: z.string().optional(),
  gender: z.enum(["Male", "Female", "Other"], { required_error: "Please select your gender." }),
  aadhar: z.string().regex(/^\d{12}$/, "Please enter a valid 12-digit Aadhaar number."),
}).refine((data) => {
    if (data.role === 'driver') {
        return data.busModel && data.busModel.length >= 2;
    }
    return true;
}, {
    message: "Bus model is required for drivers.",
    path: ["busModel"],
}).refine((data) => {
    if (data.role === 'driver') {
        return data.busNumber && /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,2}[0-9]{4}$/.test(data.busNumber.toUpperCase());
    }
    return true;
}, {
    message: "A valid bus number (e.g., PB02AB1234) is required for drivers.",
    path: ["busNumber"],
});


export function SignUpForm() {
    const router = useRouter();
    const { toast } = useToast();
    const [isLoading, setIsLoading] = React.useState(false);
    const [isClient, setIsClient] = React.useState(false);
    const [districts, setDistricts] = React.useState<string[]>([]);

    const indianStates = Object.keys(indianStatesAndDistricts);

    // Setup for the main details form
    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            role: "user",
            name: "",
            email: "",
            password: "",
            mobile: "",
            state: "",
            district: "",
            profilePicture: undefined,
            busModel: "",
            busNumber: "",
            gender: undefined,
            aadhar: "",
        },
    });

    const selectedState = form.watch("state");
    const selectedRole = form.watch("role");

    React.useEffect(() => {
        setIsClient(true);
    }, []);

    // Update districts when state changes
    React.useEffect(() => {
        if (selectedState) {
            setDistricts((indianStatesAndDistricts as any)[selectedState] || []);
            form.setValue("district", ""); // Reset district when state changes
        }
    }, [selectedState, form]);

    // Function to generate a random 10-digit alphanumeric string
    const generateAlphanumericId = (length: number) => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let result = '';
        for (let i = 0; i < length; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    };
    
    // Function to generate a unique custom user ID
    const generateUniqueCustomId = async (): Promise<string> => {
        let customId: string;
        let isUnique = false;
        while (!isUnique) {
            customId = generateAlphanumericId(10);
            const userDocRef = doc(db, 'users', customId); // Check against a potential future collection of custom IDs if needed
            const docSnap = await getDoc(userDocRef);
            if (!docSnap.exists()) {
                // To be absolutely sure, we could also query where customId == newId, but checking doc ID is a good start
                isUnique = true;
            }
        }
        return customId!;
    };

    // REAL-WORLD-CODE: Handles the direct sign-up process.
    async function onSubmit(values: z.infer<typeof formSchema>) {
        setIsLoading(true);

        try {
            // Step 1: Check for uniqueness of Aadhaar and Bus Number (if applicable)
            const usersRef = collection(db, "users");

            const aadharQuery = query(usersRef, where("aadhar", "==", values.aadhar));
            const aadharSnapshot = await getDocs(aadharQuery);
            if (!aadharSnapshot.empty) {
                toast({
                    variant: "destructive",
                    title: "Sign-Up Failed",
                    description: "This Aadhaar number is already registered with another account.",
                });
                setIsLoading(false);
                return;
            }

            if (values.role === 'driver' && values.busNumber) {
                const busNumberQuery = query(usersRef, where("busNumber", "==", values.busNumber.toUpperCase()));
                const busNumberSnapshot = await getDocs(busNumberQuery);
                if (!busNumberSnapshot.empty) {
                    toast({
                        variant: "destructive",
                        title: "Sign-Up Failed",
                        description: "This bus registration number is already registered to another driver.",
                    });
                    setIsLoading(false);
                    return;
                }
            }


            // Step 2: Create user with email and password
            const userCredential = await createUserWithEmailAndPassword(auth, values.email, values.password);
            const user = userCredential.user;

            // Step 3: Generate a unique custom ID
            const customId = await generateUniqueCustomId();

            let photoURL = null;
            // Step 4: If a profile picture was provided, upload it to Firebase Storage.
            if (values.profilePicture) {
                const storageRef = ref(storage, `profile_pictures/${user.uid}/${values.profilePicture.name}`);
                await uploadBytes(storageRef, values.profilePicture);
                photoURL = await getDownloadURL(storageRef);
            }
            
            // Step 5: Save user data (including all new fields) to Firestore.
            await setDoc(doc(db, "users", user.uid), {
                uid: user.uid,
                customId: customId,
                name: values.name,
                email: values.email,
                role: values.role,
                mobile: values.mobile,
                state: values.state,
                district: values.district,
                gender: values.gender,
                aadhar: values.aadhar,
                photoURL: photoURL, // This will be null if no image was uploaded
                busModel: values.busModel,
                busNumber: values.busNumber ? values.busNumber.toUpperCase() : "",
                createdAt: new Date(),
            });

            toast({ title: "Account Created!", description: "You have been successfully signed up." });
            router.push(`/login`); // Always redirect to login after signup

        } catch (error: any) {
            console.error("Sign-up error:", error);
            // Provide more specific error messages
            let description = "An unknown error occurred. Please try again.";
            if (error.code === 'auth/email-already-in-use') {
                description = "This email address is already in use by another account.";
            } else {
                description = error.message;
            }
            toast({ variant: "destructive", title: "Sign-Up Failed", description });
        } finally {
            setIsLoading(false);
        }
    }

  // Prevent rendering on the server to avoid hydration errors.
  if (!isClient) {
    return null;
  }

  // Renders the simplified sign-up form
  return (
    <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>I am a...</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                        <SelectTrigger><SelectValue placeholder="Select your role" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                            <SelectItem value="user">Passenger</SelectItem>
                            <SelectItem value="driver">Bus Driver</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control} name="name"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl><Input placeholder="e.g., Ranjit Singh" {...field} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control} name="email"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl><Input placeholder="name@example.com" {...field} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control} name="password"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl><Input type="password" placeholder="••••••••" {...field} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
             <FormField
                control={form.control} name="mobile"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Mobile Number</FormLabel>
                    <FormControl><Input type="tel" placeholder="e.g., 9876543210" {...field} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
             <FormField
                control={form.control}
                name="gender"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Gender</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                        <SelectTrigger><SelectValue placeholder="Select your gender" /></SelectTrigger>
                        </FormControl>
                        <SelectContent>
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control} name="aadhar"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Aadhaar Number</FormLabel>
                    <FormControl><Input type="text" maxLength={12} placeholder="Enter 12-digit Aadhaar number" {...field} /></FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
            {selectedRole === 'driver' && (
                <>
                  <FormField control={form.control} name="busModel" render={({ field }) => (
                      <FormItem><FormLabel>Bus Model</FormLabel><FormControl><Input placeholder="e.g., Tata Marcopolo" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                    <FormField control={form.control} name="busNumber" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bus Registration Number</FormLabel>
                        <FormControl><Input placeholder="e.g., PB02AB1234" {...field} onChange={(e) => field.onChange(e.target.value.toUpperCase())} /></FormControl>
                        <FormMessage />
                      </FormItem>
                  )} />
                </>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                    control={form.control} name="state"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Home State</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select your state" /></SelectTrigger></FormControl>
                            <SelectContent>{indianStates.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control} name="district"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Home District</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value} disabled={!districts.length}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select your district" /></SelectTrigger></FormControl>
                            <SelectContent>{districts.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
            <FormField
                control={form.control} name="profilePicture"
                render={({ field: { onChange, value, ...rest } }) => (
                    <FormItem>
                    <FormLabel>Profile Picture (Optional)</FormLabel>
                    <FormControl>
                        <Input 
                            type="file" 
                            accept="image/*"
                            onChange={(e) => onChange(e.target.files ? e.target.files[0] : null)}
                            {...rest}
                        />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
            <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Account
            </Button>
        </form>
    </Form>
  )
}
