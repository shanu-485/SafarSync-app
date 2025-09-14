
"use client";

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { reportIncident } from '@/ai/flows/report-incident';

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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import type { Vehicle } from '@/lib/types';


interface IncidentReportDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  userId: string;
  vehicles: Vehicle[];
}

const reportFormSchema = z.object({
  incidentType: z.enum(["breakdown", "accident", "delay", "other"]),
  description: z.string().min(10, "Description must be at least 10 characters long.").max(1000, "Description cannot exceed 1000 characters."),
  vehicleId: z.string().optional(),
});

export default function IncidentReportDialog({
  isOpen,
  onOpenChange,
  userId,
  vehicles
}: IncidentReportDialogProps) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<z.infer<typeof reportFormSchema>>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: {
      incidentType: "other",
      description: "",
      vehicleId: "",
    },
  });

  const handleReportSubmit = async (values: z.infer<typeof reportFormSchema>) => {
    setIsSubmitting(true);
    try {
      const result = await reportIncident({
        ...values,
        userId: userId,
      });

      toast({
        title: 'Incident Reported',
        description: result.confirmationMessage,
      });
      form.reset();
      onOpenChange(false);
    } catch (error) {
      console.error('Error submitting incident report:', error);
      toast({
        variant: 'destructive',
        title: 'Report Failed',
        description: 'Could not submit your report. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };
  
  React.useEffect(() => {
    if (!isOpen) {
      form.reset();
    }
  }, [isOpen, form]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report an Incident</DialogTitle>
          <DialogDescription>
            Help us improve by reporting any issues you encounter.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleReportSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="incidentType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type of Incident</FormLabel>
                   <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select the incident type" />
                        </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                        <SelectItem value="breakdown">Vehicle Breakdown</SelectItem>
                        <SelectItem value="accident">Accident</SelectItem>
                        <SelectItem value="delay">Significant Delay</SelectItem>
                        <SelectItem value="other">Other Issue</SelectItem>
                    </SelectContent>
                </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

             <FormField
              control={form.control}
              name="vehicleId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vehicle (Optional)</FormLabel>
                   <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a vehicle if applicable" />
                        </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                        {vehicles.map(v => (
                            <SelectItem key={v.id} value={v.id}>
                                Bus {v.id.replace('tracked-','')}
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
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description of Incident</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Please provide as much detail as possible..."
                      rows={5}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Report
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
