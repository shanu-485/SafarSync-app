
import { useState, useEffect, useCallback } from 'react';
import { collection, query, where, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Booking, Journey, Route, Incident } from '@/lib/types';

export interface UserNotification {
  id: string;
  type: 'delay' | 'cancellation' | 'booking' | 'info' | 'reply';
  title: string;
  message: string;
  timestamp: number;
  journeyId?: string;
  routeId?: string;
  routeName?: string;
}

export function useNotifications(userId: string | undefined, allRoutesInState: Route[]) {
  const [notifications, setNotifications] = useState<UserNotification[]>([]);

  const addNotification = useCallback((newNotif: UserNotification) => {
    setNotifications(prev => {
        // Avoid duplicate notifications
        if (prev.some(n => n.id === newNotif.id)) return prev;
        return [newNotif, ...prev].sort((a,b) => b.timestamp - a.timestamp);
    });
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);


  // Listen for journey delays
  useEffect(() => {
    if (!userId || allRoutesInState.length === 0) return;

    const bookingsQuery = query(collection(db, 'bookings'), where('userId', '==', userId));
    
    const unsubBookings = onSnapshot(bookingsQuery, (bookingSnapshot) => {
        const userRouteIds = [...new Set(bookingSnapshot.docs.map(doc => doc.data().routeId))];

        if (userRouteIds.length === 0) return;

        const journeysQuery = query(
            collection(db, "journeys"),
            where("routeId", "in", userRouteIds),
            where("status", "in", ["delayed", "in-progress"])
        );
        
        const unsubJourneys = onSnapshot(journeysQuery, (snapshot) => {
            for (const docSnap of snapshot.docs) {
                const journey = { id: docSnap.id, ...docSnap.data() } as Journey;
                const routeInfo = allRoutesInState.find(r => r.id === journey.routeId);

                if (journey.delayInMinutes > 0) {
                    addNotification({
                        id: `delay-${journey.id}`,
                        type: 'delay' as 'delay',
                        title: `Delay Alert for ${routeInfo?.name}`,
                        message: `Your bus is now running approximately ${journey.delayInMinutes} minutes late.`,
                        timestamp: Date.now(),
                        journeyId: journey.id,
                        routeId: journey.routeId,
                        routeName: routeInfo?.name || 'N/A'
                    });
                }
            }
        });
        return () => unsubJourneys();
    });

    return () => unsubBookings();
  }, [userId, allRoutesInState, addNotification]);

  // Listen for new bookings and cancellations
  useEffect(() => {
      if (!userId) return;

      const bookingsQuery = query(
          collection(db, "bookings"), 
          where("userId", "==", userId)
      );

      const unsubscribe = onSnapshot(bookingsQuery, (snapshot) => {
          snapshot.docChanges().forEach((change) => {
              const booking = change.doc.data() as Booking;
              if (change.type === "added") {
                   if (booking.status === 'confirmed') {
                       addNotification({
                           id: `booking-${change.doc.id}`,
                            type: 'booking',
                            title: 'Ticket Confirmed',
                            message: `Your booking for ${booking.routeName} is confirmed. Your PNR is ${booking.pnr}.`,
                            timestamp: booking.bookedAt ? booking.bookedAt.seconds * 1000 : Date.now(),
                            routeId: booking.routeId,
                            routeName: booking.routeName
                       });
                   }
              }
              if (change.type === "modified" && booking.status === 'cancelled') {
                    addNotification({
                        id: `cancel-${change.doc.id}`,
                        type: 'cancellation',
                        title: 'Ticket Cancelled',
                        message: `Your ticket (PNR: ${booking.pnr}) for ${booking.routeName} has been cancelled.`,
                        timestamp: Date.now(),
                        routeId: booking.routeId,
                        routeName: booking.routeName
                    });
              }
          });
      });

      return () => unsubscribe();
  }, [userId, addNotification]);

    // Listen for admin replies to incidents
  useEffect(() => {
    if (!userId) return;

    const incidentsQuery = query(
      collection(db, "incidents"),
      where("userId", "==", userId)
    );

    const unsubscribe = onSnapshot(incidentsQuery, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === "modified") {
          const incident = change.doc.data() as Incident;
          const resolvedAt = incident.resolvedAt as Timestamp | undefined;
          // Check if an admin reply was just added
          if (incident.adminReply && incident.status === 'resolved') {
            addNotification({
              id: `reply-${change.doc.id}`,
              type: 'reply',
              title: `Admin Responded to Your Report`,
              message: `Thank you for your report. The admin has replied: "${incident.adminReply}"`,
              timestamp: resolvedAt ? resolvedAt.toMillis() : Date.now(),
            });
          }
        }
      });
    });

    return () => unsubscribe();
  }, [userId, addNotification]);


  return { notifications, addNotification, clearAllNotifications };
}
