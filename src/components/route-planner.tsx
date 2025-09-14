
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { Loader2 } from "lucide-react";
import React from "react";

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
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const formSchema = z.object({
  start: z.string({ required_error: "Please select a start location." }),
  end: z.string({ required_error: "Please select a destination." }),
  language: z.enum(["local", "hindi-english"], {
    required_error: "You need to select a language.",
  }),
}).refine(data => data.start !== data.end, {
  message: "Start and destination cannot be the same.",
  path: ["end"],
});

type RoutePlannerProps = {
  onPlanRoute: (start: string, end: string, language: "local" | "hindi-english") => Promise<void>;
  isLoading: boolean;
  districts: string[];
  states: string[];
  selectedState: string;
  onStateChange: (state: string) => void;
};

export default function RoutePlanner({ 
    onPlanRoute, 
    isLoading, 
    districts,
    states,
    selectedState,
    onStateChange 
}: RoutePlannerProps) {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      language: "local",
      start: "",
      end: ""
    },
  });

  React.useEffect(() => {
    form.reset({
        ...form.getValues(),
        start: "",
        end: "",
    });
  }, [selectedState, form]);

  function onSubmit(values: z.infer<typeof formSchema>) {
    onPlanRoute(values.start, values.end, values.language);
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormItem>
            <FormLabel>State</FormLabel>
            <Select value={selectedState} onValueChange={onStateChange}>
                <SelectTrigger className="w-full" aria-label="Select State">
                    <SelectValue placeholder="Select your state" />
                </SelectTrigger>
                <SelectContent>
                    {states.map((state) => (
                    <SelectItem key={state} value={state}>{state}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </FormItem>
        <FormField
          control={form.control}
          name="start"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Start</FormLabel>
              <Select onValueChange={field.onChange} value={field.value} disabled={!districts.length}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a starting district" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {districts.map(d => <SelectItem key={`start-${d}`} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="end"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Destination</FormLabel>
              <Select onValueChange={field.onChange} value={field.value} disabled={!districts.length}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a destination district" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                   {districts.map(d => <SelectItem key={`end-${d}`} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="language"
          render={({ field }) => (
            <FormItem className="space-y-3">
              <FormLabel>Response Language</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex space-x-4"
                >
                  <FormItem className="flex items-center space-x-2 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="local" />
                    </FormControl>
                    <FormLabel className="font-normal">Local Language</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-2 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="hindi-english" />
                    </FormControl>
                    <FormLabel className="font-normal">Hindi / English</FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={isLoading || !districts.length || !selectedState}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Plan Route
        </Button>
      </form>
    </Form>
  );
}
