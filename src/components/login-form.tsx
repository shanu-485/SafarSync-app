
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Loader2 } from "lucide-react";
import { useRouter } from 'next/navigation';
import React from 'react';

// REAL-WORLD-CODE: Import Firebase auth functions
import { auth } from "@/lib/firebase";
import { signInWithEmailAndPassword } from "firebase/auth";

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


// This is the schema for the login form using Zod.
const formSchema = z.object({
  email: z.string().email({
    message: "Please enter a valid email address.",
  }),
  password: z.string().min(6, {
    message: "Password must be at least 6 characters.",
  }),
  role: z.enum(["user", "driver", "admin"], {
      required_error: "You need to select a role."
  }),
});

export function LoginForm() {
    const router = useRouter();
    const { toast } = useToast();
    const [isLoading, setIsLoading] = React.useState(false);

  // This sets up the form using `react-hook-form`.
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema), // Connects the Zod schema for validation.
    // Default values ensure the form inputs are "controlled" from the start.
    defaultValues: {
      email: "",
      password: "",
    },
  });

  // REAL-WORLD-CODE: This function is called when the form is submitted.
  // It now handles real authentication with Firebase.
  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    
    // REAL-WORLD-CODE: Attempt to sign in with Firebase Authentication.
    try {
        await signInWithEmailAndPassword(auth, values.email, values.password);

        toast({
            title: "Logged In!",
            description: `Welcome back! Redirecting...`
        });
        
        // After successful login, redirect to the root page.
        // The root page will handle redirecting to the correct dashboard based on the user's role in Firestore.
        router.push('/');

    } catch (error: any) {
        // Handle authentication errors (e.g., wrong password, user not found).
        console.error("Firebase Auth Error:", error);
        
        // Check for specific Firebase auth errors to provide better user feedback.
        let description = "An unknown error occurred. Please try again.";
        if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
            description = "Invalid email or password. Please check your credentials and try again.";
        } else {
            description = error.message;
        }

        toast({
            variant: "destructive",
            title: "Login Failed",
            description: description,
        });
    } finally {
        setIsLoading(false);
    }
  }

  // This is the login form view.
  return (
    <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" suppressHydrationWarning>
            {/* Role selection dropdown */}
            <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
                <FormItem>
                <FormLabel>I am a...</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                    <SelectTrigger suppressHydrationWarning>
                        <SelectValue placeholder="Select your role" />
                    </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                        <SelectItem value="user">Passenger</SelectItem>
                        <SelectItem value="driver">Bus Driver</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                </Select>
                <FormMessage />
                </FormItem>
            )}
            />
            {/* Email input field */}
            <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                    <Input placeholder="name@example.com" {...field} suppressHydrationWarning />
                </FormControl>
                <FormMessage />
                </FormItem>
            )}
            />
            {/* Password input field */}
            <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
                <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                    <Input type="password" placeholder="••••••••" {...field} suppressHydrationWarning />
                </FormControl>
                <FormMessage />
                </FormItem>
            )}
            />
            {/* Submit button */}
            <Button type="submit" className="w-full" disabled={isLoading} suppressHydrationWarning>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Login
            </Button>
        </form>
    </Form>
  );
}
