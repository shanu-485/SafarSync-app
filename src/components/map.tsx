
"use client";

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-routing-machine/dist/leaflet-routing-machine.css';
import 'leaflet-control-geocoder/dist/Control.Geocoder.css';
import 'leaflet-polylinedecorator';
import { useToast } from '@/hooks/use-toast';
import { PlanPublicTransportRouteOutput } from "@/ai/flows/plan-public-transport-route";


import type { Coordinates, Stop, Route as RouteType, Journey } from '@/lib/types';
import { Button } from './ui/button';
import { LocateFixed, Route, Search } from 'lucide-react';

// Fix for default icon issue with Leaflet and Webpack
if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  });
}

// Default center coordinates (Delhi, India) and zoom level.
const DEFAULT_CENTER: [number, number] = [28.6139, 77.2090];
const DEFAULT_ZOOM = 13;

interface MapComponentProps {
    userLocation?: Coordinates | null;
    plannedRoute?: PlanPublicTransportRouteOutput | null;
    onRoutePlanned?: (distance: number, start: string, end: string) => void;
    trackedPassenger?: { name: string, currentLocation?: Coordinates | null } | null;
}

const MapComponent: React.FC<MapComponentProps> = ({ 
    userLocation,
    plannedRoute,
    onRoutePlanned,
    trackedPassenger,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const passengerMarkerRef = useRef<L.Marker | null>(null);
  const routingControlRef = useRef<L.Routing.Control | null>(null);
  const decoratorRef = useRef<L.PolylineDecorator | null>(null);
  const { toast } = useToast();

  const handleCenterOnUser = () => {
    if (userLocation && mapRef.current) {
      mapRef.current.setView([userLocation.lat, userLocation.lng], 15);
    }
  };
  
  // Initialize the map
  useEffect(() => {
    if (mapContainerRef.current && !mapRef.current) {
        const map = L.map(mapContainerRef.current, {
            center: [userLocation?.lat || DEFAULT_CENTER[0], userLocation?.lng || DEFAULT_CENTER[1]],
            zoom: DEFAULT_ZOOM,
            zoomControl: false 
        });
        mapRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);

        import('leaflet-control-geocoder').then(({default: Geocoder}) => {
            if (mapRef.current) {
                (L.Control as any).geocoder({
                  defaultMarkGeocode: true,
                  placeholder: 'Search Location...',
                  geocoder: (Geocoder as any).nominatim(),
                }).on('markgeocode', function(e: any) {
                  var bbox = e.geocode.bbox;
                  var poly = L.polygon([
                    bbox.getSouthEast(),
                    bbox.getNorthEast(),
                    bbox.getNorthWest(),
                    bbox.getSouthWest()
                  ]);
                  mapRef.current?.fitBounds(poly.getBounds());
                }).addTo(mapRef.current);
            }
        });
    }

    // Cleanup function on component unmount
    return () => {
        if (mapRef.current) {
            // Standard map removal
            mapRef.current.remove();
            mapRef.current = null;
        }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update user location marker
  useEffect(() => {
    if (mapRef.current && userLocation) {
        const userIcon = L.divIcon({
            html: `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 8C9.79086 8 8 9.79086 8 12C8 14.2091 9.79086 16 12 16C14.2091 16 16 14.2091 16 12C16 9.79086 14.2091 8 12 8Z" fill="hsl(var(--primary))"></path><path d="M12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2ZM12 18C8.68629 18 6 15.3137 6 12C6 8.68629 8.68629 6 12 6C15.3137 6 18 8.68629 18 12C18 15.3137 15.3137 18 12 18Z" fill="hsl(var(--primary))" fill-opacity="0.8"></path></svg>`,
            className: 'bg-transparent border-0',
            iconSize: [28, 28],
            iconAnchor: [14, 14],
        });

      if (userMarkerRef.current) {
        userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
      } else {
        userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], { icon: userIcon }).addTo(mapRef.current);
        userMarkerRef.current.bindPopup("Your Location");
      }
    }
  }, [userLocation]);

  // Update tracked passenger marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
  
    if (trackedPassenger && trackedPassenger.currentLocation) {
      const passengerIcon = L.icon({
        iconUrl: '/passenger-location-marker.png', // A different icon for the passenger
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        popupAnchor: [0, -36],
      });
  
      const passengerLatLng: L.LatLngTuple = [trackedPassenger.currentLocation.lat, trackedPassenger.currentLocation.lng];
  
      if (passengerMarkerRef.current) {
        passengerMarkerRef.current.setLatLng(passengerLatLng);
      } else {
        passengerMarkerRef.current = L.marker(passengerLatLng, { icon: passengerIcon })
          .addTo(map)
          .bindPopup(trackedPassenger.name)
          .openPopup();
      }
      map.setView(passengerLatLng, 16); // Center map on passenger
    } else {
      // If no passenger is tracked or they have no location, remove the marker
      if (passengerMarkerRef.current) {
        if (map.hasLayer(passengerMarkerRef.current)) {
            map.removeLayer(passengerMarkerRef.current);
        }
        passengerMarkerRef.current = null;
      }
    }
  }, [trackedPassenger]);
  
  // Handle displaying AI-planned route
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Cleanup function
    const cleanup = () => {
        if (mapRef.current && routingControlRef.current) {
            // The hasControl method does not exist on the map instance.
            // We just remove it. Leaflet handles the check internally.
            mapRef.current.removeControl(routingControlRef.current);
            routingControlRef.current = null;
        }
        
        if (mapRef.current && decoratorRef.current && mapRef.current.hasLayer(decoratorRef.current)) {
            mapRef.current.removeLayer(decoratorRef.current);
            decoratorRef.current = null;
        }
    };

    if (plannedRoute && onRoutePlanned) {
        cleanup(); // Clean up previous route before drawing a new one

        Promise.all([
          import('leaflet-routing-machine'),
          import('leaflet-control-geocoder')
        ]).then(([{default: LRM}, {default: LCGeocoder}]) => {
            if (!mapRef.current) return;

            const geocoder = (LCGeocoder as any).nominatim();
            
            const geocodePromise = (location: string): Promise<L.LatLng | null> => {
                return new Promise((resolve) => {
                    geocoder.geocode(`${location}, India`, (results: any) => {
                        if (results && results.length > 0) {
                            resolve(results[0].center);
                        } else {
                            resolve(null);
                        }
                    }, this);
                });
            };

            Promise.all([
                geocodePromise(plannedRoute.startLocation),
                geocodePromise(plannedRoute.endLocation)
            ]).then(([startCoords, endCoords]) => {
                if (!startCoords || !endCoords) {
                     toast({
                        variant: "destructive",
                        title: "Location Not Found",
                        description: "Could not find geographic coordinates for one or both locations. Please try a different route.",
                     });
                     return;
                }

                if (mapRef.current) {
                    const control = L.Routing.control({
                        waypoints: [ startCoords, endCoords ],
                        routeWhileDragging: false,
                        show: false,
                        addWaypoints: false,
                        geocoder: undefined,
                        createMarker: function(i: number, waypoint: L.Routing.Waypoint, n: number) {
                            const markerName = i === 0 ? plannedRoute.startLocation : plannedRoute.endLocation;
                            const tooltipClass = i === 0 ? 'route-tooltip route-tooltip-start' : 'route-tooltip route-tooltip-end';
                            return L.marker(waypoint.latLng)
                                .bindTooltip(markerName, { permanent: true, direction: 'top', className: tooltipClass })
                                .openTooltip();
                        },
                        lineOptions: {
                           styles: [{color: 'red', opacity: 0.8, weight: 6}]
                        }
                    }).on('routesfound', (e) => {
                        if (mapRef.current) {
                            const routeLine = (e as L.Routing.RoutesFoundEvent).routes[0].coordinates;
                            const polyline = L.polyline(routeLine);
                            
                            const routeDistance = (e as L.Routing.RoutesFoundEvent).routes[0].summary.totalDistance;
                            onRoutePlanned(routeDistance, plannedRoute.startLocation, plannedRoute.endLocation);

                            if (decoratorRef.current && mapRef.current.hasLayer(decoratorRef.current)) {
                                mapRef.current.removeLayer(decoratorRef.current);
                            }

                            decoratorRef.current = L.polylineDecorator(polyline, {
                                patterns: [
                                    {
                                        offset: '10%',
                                        repeat: '15%',
                                        symbol: L.Symbol.arrowHead({
                                            pixelSize: 12,
                                            polygon: true,
                                            pathOptions: { 
                                                stroke: true, 
                                                color: '#000000', 
                                                fillColor: '#000000',
                                                fillOpacity: 1,
                                                weight: 2, 
                                                opacity: 1 
                                            }
                                        })
                                    }
                                ]
                            }).addTo(mapRef.current);
                        }
                    }).addTo(mapRef.current);
                    
                    routingControlRef.current = control;
                }
            });
        });
    }

    return cleanup;
  }, [plannedRoute, onRoutePlanned, toast]);

  return (
    <div className="relative w-full h-full">
        <div ref={mapContainerRef} className="w-full h-full z-0 leaflet-map-container" />
       {userLocation && (
         <div className="leaflet-bottom leaflet-right">
             <div className="leaflet-control-container p-4">
                <Button
                    variant="outline"
                    size="icon"
                    className="map-control-button !h-10 !w-10 shadow-lg"
                    onClick={handleCenterOnUser}
                    title="Center on my location"
                >
                    <LocateFixed className="h-5 w-5" />
                </Button>
            </div>
        </div>
       )}
    </div>
  );
};

export default MapComponent;

