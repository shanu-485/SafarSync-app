
"use client";

// REAL-WORLD-CODE: This landing page now intelligently redirects users.
// It checks if a user is already logged in and sends them to their dashboard.
// If not logged in, it directs them to the login page.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc } from "firebase/firestore";
import { Loader2 } from 'lucide-react';

export default function LandingPage() {
  const router = useRouter();
  // useAuthState is a hook from 'react-firebase-hooks/auth' that provides the current user and loading state.
  const [user, loading, error] = useAuthState(auth);

  useEffect(() => {
    // If the auth state is still loading, we don't do anything yet.
    if (loading) {
      return;
    }

    // If there is no user logged in, redirect to the login page.
    if (!user) {
      router.push('/login');
      return;
    }

    // If a user is logged in, we fetch their role from Firestore to redirect them correctly.
    const getUserRoleAndRedirect = async () => {
      try {
        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);

        if (userDoc.exists()) {
          const userData = userDoc.data();
          // Redirect based on the role stored in the database.
          const role = userData.role || 'user'; // Default to 'user' if role is not set

          // The driver page now handles its own logic, so we just redirect.
          if (role === 'driver') {
              router.push('/driver');
          } else {
              router.push(`/${role}`);
          }
          
        } else {
          // If the user exists in Auth but not in Firestore, something is wrong.
          // This can happen if a user signs up but quits before their user doc is created.
          // We redirect them to the sign-up page to complete their profile.
          console.warn("Passenger document not found in Firestore. Redirecting to signup.");
          router.push('/signup');
        }
      } catch (e) {
        console.error("Error fetching passenger role, logging out:", e);
        auth.signOut();
        router.push('/login');
      }
    };

    getUserRoleAndRedirect();

  }, [user, loading, router]);
  
  // While checking auth status, we show a loading indicator.
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Loading Your Experience...</p>
      </div>
    </div>
  );
}
