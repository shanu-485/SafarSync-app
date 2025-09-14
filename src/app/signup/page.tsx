

import { SignUpForm } from '@/components/signup-form';
import { AppLogo } from '@/components/icons';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';

export default function SignUpPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
            <div className="flex items-center gap-4">
                <AppLogo className="w-12 h-12" aria-label="SafarSync App Logo" />
                <h1 className="text-5xl font-semibold font-headline">SafarSync</h1>
            </div>
        </div>
        <Card className="shadow-lg">
            <CardHeader>
                <CardTitle>Create an Account</CardTitle>
                <CardDescription>Fill out the form below to get started.</CardDescription>
            </CardHeader>
            <CardContent>
                <SignUpForm />
                 <div className="mt-4 text-center text-sm">
                    Already have an account?{' '}
                    <Link href="/login" className="underline">
                        Sign in
                    </Link>
                </div>
            </CardContent>
        </Card>
      </div>
    </main>
  );
}
