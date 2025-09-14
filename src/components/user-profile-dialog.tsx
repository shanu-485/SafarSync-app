
"use client";

import React, { useState, useRef, useEffect } from 'react';
import { User } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { Loader2, Camera } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { indianStatesAndDistricts } from '@/lib/states-and-districts';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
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
} from "@/components/ui/select";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { Separator } from './ui/separator';
import { Switch } from './ui/switch';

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

interface UserProfileDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  user: User;
  userData: UserDoc;
  onProfileUpdate: (newUserData: Partial<UserDoc>) => void;
}

const profileFormSchema = z.object({
  mobile: z.string().regex(/^\d{10}$/, "Please enter a valid 10-digit mobile number."),
  state: z.string({ required_error: "Please select your state." }),
  district: z.string({ required_error: "Please select your district." }),
  proximitySms: z.boolean(),
  proximityEmail: z.boolean(),
  proximityPush: z.boolean(),
  delaySms: z.boolean(),
  delayEmail: z.boolean(),
  delayPush: z.boolean(),
});

export default function UserProfileDialog({
  isOpen,
  onOpenChange,
  user,
  userData,
  onProfileUpdate,
}: UserProfileDialogProps) {
  const { toast } = useToast();
  const [newProfilePic, setNewProfilePic] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(userData.photoURL);
  const [isUploading, setIsUploading] = useState(false);
  const [districts, setDistricts] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const indianStates = Object.keys(indianStatesAndDistricts);

  const form = useForm<z.infer<typeof profileFormSchema>>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      mobile: userData.mobile || "",
      state: userData.state || "",
      district: userData.district || "",
      proximitySms: userData.notificationPreferences?.proximitySms ?? false,
      proximityEmail: userData.notificationPreferences?.proximityEmail ?? false,
      proximityPush: userData.notificationPreferences?.proximityPush ?? true, // Default push to true
      delaySms: userData.notificationPreferences?.delaySms ?? false,
      delayEmail: userData.notificationPreferences?.delayEmail ?? false,
      delayPush: userData.notificationPreferences?.delayPush ?? true, // Default push to true
    },
  });

  const selectedState = form.watch("state");

  useEffect(() => {
    // Reset form and preview when dialog opens or user data changes
    if (isOpen) {
      form.reset({
        mobile: userData.mobile || "",
        state: userData.state || "",
        district: userData.district || "",
        proximitySms: userData.notificationPreferences?.proximitySms ?? false,
        proximityEmail: userData.notificationPreferences?.proximityEmail ?? false,
        proximityPush: userData.notificationPreferences?.proximityPush ?? true,
        delaySms: userData.notificationPreferences?.delaySms ?? false,
        delayEmail: userData.notificationPreferences?.delayEmail ?? false,
        delayPush: userData.notificationPreferences?.delayPush ?? true,
      });
      setPreviewUrl(userData.photoURL);
      setNewProfilePic(null);
    }
  }, [isOpen, userData, form]);

  useEffect(() => {
    if (selectedState) {
      setDistricts((indianStatesAndDistricts as any)[selectedState] || []);
    }
  }, [selectedState]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setNewProfilePic(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleSave = async (values: z.infer<typeof profileFormSchema>) => {
    setIsUploading(true);
    try {
      let photoURL = userData.photoURL;
      // 1. If there's a new picture, upload it
      if (newProfilePic) {
        const storageRef = ref(storage, `profile_pictures/${user.uid}/${newProfilePic.name}`);
        await uploadBytes(storageRef, newProfilePic);
        photoURL = await getDownloadURL(storageRef);
      }

      // 2. Prepare data for Firestore update
      const updatedData: Partial<UserDoc> = {
        mobile: values.mobile,
        state: values.state,
        district: values.district,
        photoURL,
        notificationPreferences: {
            proximitySms: values.proximitySms,
            proximityEmail: values.proximityEmail,
            proximityPush: values.proximityPush,
            delaySms: values.delaySms,
            delayEmail: values.delayEmail,
            delayPush: values.delayPush,
        }
      };
      
      // 3. Update the user's document in Firestore
      const userDocRef = doc(db, 'users', user.uid);
      await updateDoc(userDocRef, updatedData);
      
      // 4. Trigger parent component update
      onProfileUpdate(updatedData);

      toast({
        title: 'Success!',
        description: 'Your profile has been updated.',
      });
      onOpenChange(false);
    } catch (error) {
      console.error('Error updating profile:', error);
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'Could not update your profile. Please try again.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };
  
  const idLabel = userData.role === 'driver' ? 'Driver ID' : 'Passenger ID';


  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>My Profile</DialogTitle>
          <DialogDescription>
            Update your profile picture, personal details, and notification settings.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
            <div className="flex justify-center pt-4">
              <div className="relative">
                <Avatar className="h-32 w-32">
                  <AvatarImage src={previewUrl || undefined} />
                  <AvatarFallback className="text-4xl">
                    {userData.name?.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="absolute bottom-1 right-1 h-8 w-8 rounded-full"
                  onClick={handleAvatarClick}
                >
                  <Camera className="h-4 w-4" />
                  <span className="sr-only">Change picture</span>
                </Button>
                <Input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleFileChange}
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" value={userData.name} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" value={userData.email} disabled />
            </div>
             <div className="space-y-2">
              <Label htmlFor="customId">{idLabel}</Label>
              <Input id="customId" value={userData.customId || 'N/A'} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gender">Gender</Label>
              <Input id="gender" value={userData.gender || 'N/A'} disabled />
            </div>
             <div className="space-y-2">
              <Label htmlFor="aadhar">Aadhaar Number</Label>
              <Input id="aadhar" value={userData.aadhar || 'N/A'} disabled />
            </div>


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
            
            <div className="grid grid-cols-2 gap-4">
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

            <Separator />

            <div className="space-y-4">
                <h3 className="text-md font-medium">Notification Preferences</h3>
                <div className="space-y-4 rounded-md border p-4">
                    {/* Proximity Alerts */}
                    <div>
                        <h4 className="font-semibold text-sm mb-2">Vehicle Proximity Alerts</h4>
                        <p className="text-sm text-muted-foreground mb-3">Get notified when your bus is approaching your stop.</p>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <FormField control={form.control} name="proximityPush" render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel>Push Notification</FormLabel></FormItem>
                            )} />
                            <FormField control={form.control} name="proximitySms" render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel>SMS</FormLabel></FormItem>
                            )} />
                            <FormField control={form.control} name="proximityEmail" render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel>Email</FormLabel></FormItem>
                            )} />
                        </div>
                    </div>
                    <Separator />
                    {/* Delay Alerts */}
                    <div>
                        <h4 className="font-semibold text-sm mb-2">Delay & Diversion Alerts</h4>
                        <p className="text-sm text-muted-foreground mb-3">Receive alerts for significant delays or route changes.</p>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                           <FormField control={form.control} name="delayPush" render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel>Push Notification</FormLabel></FormItem>
                            )} />
                            <FormField control={form.control} name="delaySms" render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel>SMS</FormLabel></FormItem>
                            )} />
                            <FormField control={form.control} name="delayEmail" render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel>Email</FormLabel></FormItem>
                            )} />
                        </div>
                    </div>
                </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isUploading}>
                {isUploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
