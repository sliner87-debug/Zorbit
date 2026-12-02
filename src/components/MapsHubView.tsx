import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Bookmark,
  Car,
  Crosshair,
  Footprints,
  HardDriveDownload,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Share2,
  Trash2,
  TrainFront,
  Bike,
} from 'lucide-react';
import { OfflineDocServiceType, SavedPlaceBookmark } from '../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

type TravelModeOption = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

interface SelectedPlaceDetails {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  rating?: number | null;
  googleMapsURI?: string | null;
}

interface RouteSummaryData {
  distanceMeters: number;
  durationMillis: number;
  travelMode: TravelModeOption;
  originLabel: string;
  destinationLabel: string;
}

interface MapsHubViewProps {
  savedPlaces: SavedPlaceBookmark[];
  onSavePlaceBookmark: (placeId: string, label: string) => Promise<void>;
  onDeletePlaceBookmark: (bookmarkId: string) => Promise<void>;
  onSaveRouteToVault: (doc: {
    title: string;
    content: string;
    serviceType: OfflineDocServiceType;
    category: string;
    offlinePinned: boolean;
  }) => Promise<string>;
  onSharePlaceToWorkspace: (title: string, content: string) => void;
}

function checkQuotaRejection(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

/**
 * Modern Places Autocomplete hook using Places API (New):
 * AutocompleteSuggestion.fetchAutocompleteSuggestions + AutocompleteSessionToken
 */
function usePlaceAutocomplete(inputValue: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = inputValue.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setIsLoading(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
        });
        if (!cancelled) {
          setSuggestions(res?.suggestions ?? []);
        }
      } catch (err) {
        checkQuotaRejection(err);
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, inputValue]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, isLoading, resetSession };
}

/**
 * Modern Routes API polyline renderer using useMapsLibrary('routes') -> Route.computeRoutes()
 */
const ActiveRouteLayer: React.FC<{
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  originLabel: string;
  destinationLabel: string;
  travelMode: TravelModeOption;
  onRouteComputed: (summary: RouteSummaryData | null) => void;
  onRouteError: (msg: string | null) => void;
}> = ({
  origin,
  destination,
  originLabel,
  destinationLabel,
  travelMode,
  onRouteComputed,
  onRouteError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!routesLib || !map || !origin || !destination) {
      onRouteComputed(null);
      return;
    }

    let cancelled = false;
    onRouteError(null);

    const request = {
      origin,
      destination,
      travelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    // Modern client SDK wrapper Route.computeRoutes (bypasses CORS, replaces deprecated DirectionsService)
    (routesLib.Route as any)
      .computeRoutes(request)
      .then((response: { routes?: any[] }) => {
        if (cancelled) return;
        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          onRouteComputed(null);
          onRouteError('No route found for the selected travel mode.');
          return;
        }

        const polylines: google.maps.Polyline[] = primaryRoute.createPolylines();
        polylines.forEach((pl) => {
          pl.setOptions({
            strokeColor: '#2563EB',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          pl.setMap(map);
        });
        polylinesRef.current = polylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        onRouteComputed({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          travelMode,
          originLabel,
          destinationLabel,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        checkQuotaRejection(err);
        onRouteComputed(null);
        onRouteError(err instanceof Error ? err.message : 'Unable to compute route.');
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, origin, destination, travelMode, originLabel, destinationLabel]);

  return null;
};

const SelectedPlaceMarker: React.FC<{
  place: SelectedPlaceDetails;
}> = ({ place }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        onClick={() => setOpen((v) => !v)}
      >
        <Pin background="#2563EB" glyphColor="#FFFFFF" borderColor="#1E40AF" />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-slate-900 max-w-[220px] space-y-1 p-0.5">
            <div className="font-semibold text-xs">{place.displayName}</div>
            <div className="text-[11px] text-slate-600">{place.formattedAddress}</div>
            {typeof place.rating === 'number' && (
              <div className="text-[11px] font-medium text-slate-700">
                Rating: {place.rating.toFixed(1)} / 5
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const MapsWorkspaceInner: React.FC<MapsHubViewProps> = ({
  savedPlaces,
  onSavePlaceBookmark,
  onDeletePlaceBookmark,
  onSaveRouteToVault,
  onSharePlaceToWorkspace,
}) => {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [searchInput, setSearchInput] = useState('');
  const { suggestions, isLoading: searching, resetSession } = usePlaceAutocomplete(searchInput);

  const [selectedPlace, setSelectedPlace] = useState<SelectedPlaceDetails | null>(null);
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [originLabel, setOriginLabel] = useState('Current Location');
  const [travelMode, setTravelMode] = useState<TravelModeOption>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummaryData | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSelectPrediction = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport', 'rating', 'googleMapsURI'],
      });
      if (!place.location) return;
      const loc = { lat: place.location.lat(), lng: place.location.lng() };
      setSelectedPlace({
        id: place.id,
        displayName: place.displayName || suggestion.placePrediction.text.text,
        formattedAddress: place.formattedAddress || '',
        location: loc,
        rating: place.rating,
        googleMapsURI: place.googleMapsURI,
      });
      setSearchInput('');
      resetSession();
      if (map) {
        if (place.viewport) {
          map.fitBounds(place.viewport);
        } else {
          map.panTo(loc);
          map.setZoom(15);
        }
      }
    } catch (err) {
      checkQuotaRejection(err);
    }
  };

  const handleOpenSavedPlace = async (bookmark: SavedPlaceBookmark) => {
    if (!placesLib) return;
    try {
      const place = new placesLib.Place({ id: bookmark.placeId });
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport', 'rating', 'googleMapsURI'],
      });
      if (!place.location) return;
      const loc = { lat: place.location.lat(), lng: place.location.lng() };
      setSelectedPlace({
        id: place.id,
        displayName: place.displayName || bookmark.label,
        formattedAddress: place.formattedAddress || '',
        location: loc,
        rating: place.rating,
        googleMapsURI: place.googleMapsURI,
      });
      if (map) {
        map.panTo(loc);
        map.setZoom(15);
      }
    } catch (err) {
      checkQuotaRejection(err);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Geolocation is not supported by this browser.');
      return;
    }
    setGeoMessage('Locating device...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setOriginCoords(coords);
        setOriginLabel('My Current Location');
        setGeoMessage(null);
        if (map) {
          map.panTo(coords);
          map.setZoom(13);
        }
      },
      () => {
        setGeoMessage('Location permission declined. Search any place to set as origin.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSetSelectedAsOrigin = () => {
    if (!selectedPlace) return;
    setOriginCoords(selectedPlace.location);
    setOriginLabel(selectedPlace.displayName);
  };

  const handleSaveCurrentPlace = async () => {
    if (!selectedPlace) return;
    await onSavePlaceBookmark(selectedPlace.id, selectedPlace.displayName.slice(0, 120));
    setSavedNotice('Place bookmarked to your synced hub.');
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleSaveItineraryOffline = async () => {
    if (!selectedPlace) return;
    const routeBlock = routeSummary
      ? `\n\n## Route Summary (${routeSummary.travelMode})\n- From: ${routeSummary.originLabel}\n- To: ${routeSummary.destinationLabel}\n- Distance: ${(routeSummary.distanceMeters / 1000).toFixed(2)} km\n- Estimated Duration: ${Math.max(1, Math.round(routeSummary.durationMillis / 60000))} mins`
      : '';
    await onSaveRouteToVault({
      title: `Maps Brief: ${selectedPlace.displayName}`.slice(0, 160),
      content: `# ${selectedPlace.displayName}\n\n- Address: ${selectedPlace.formattedAddress}\n- Place ID: ${selectedPlace.id}${routeBlock}`,
      serviceType: 'maps-itinerary',
      category: 'Travel',
      offlinePinned: true,
    });
    setSavedNotice('Saved itinerary to Offline Vault.');
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const handlePushToTeam = () => {
    if (!selectedPlace) return;
    const routeLine = routeSummary
      ? `\n- Route (${routeSummary.travelMode}): ${(routeSummary.distanceMeters / 1000).toFixed(1)} km · ~${Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min from ${routeSummary.originLabel}`
      : '';
    onSharePlaceToWorkspace(
      `Site Plan: ${selectedPlace.displayName}`,
      `# ${selectedPlace.displayName}\n\n- Location: ${selectedPlace.formattedAddress}${routeLine}\n\n## Team Logistics\n- Confirm arrival window and meeting notes below.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Google Maps & Places Hub
          </h1>
          <p className="text-sm orbit-muted">
            Search live places, compute Routes API directions, and bridge itineraries to Offline Vault or Team Rooms
          </p>
        </div>

        <button
          type="button"
          onClick={handleLocateMe}
          className="min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium orbit-surface hover:opacity-90 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Crosshair className="w-4 h-4 orbit-accent-text" />
          Use My Location
        </button>
      </div>

      {geoMessage && (
        <div className="text-xs orbit-muted px-1">{geoMessage}</div>
      )}

      {savedNotice && (
        <div className="rounded-xl border px-4 py-2.5 text-xs font-medium orbit-elevated">
          {savedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls Panel */}
        <div className="lg:col-span-4 space-y-4">
          {/* Place Search */}
          <div className="rounded-2xl border p-4 orbit-surface space-y-3">
            <label className="block text-xs font-semibold">Search Places (Places API New)</label>
            <div className="relative">
              <Search className="w-4 h-4 orbit-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search an address, venue, or landmark..."
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border text-sm orbit-surface focus:outline-none focus:ring-2"
                style={{ borderColor: 'var(--orbit-border)' }}
              />
            </div>

            {searching && (
              <div className="flex items-center gap-2 text-xs orbit-muted">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Searching Google Places...
              </div>
            )}

            {suggestions.length > 0 && (
              <ul className="divide-y rounded-xl border overflow-hidden orbit-surface" style={{ borderColor: 'var(--orbit-border)' }}>
                {suggestions.map((sug, idx) => (
                  <li key={sug.placePrediction?.placeId ?? idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectPrediction(sug)}
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:opacity-80 orbit-surface flex items-start gap-2 min-h-[44px]"
                    >
                      <MapPin className="w-3.5 h-3.5 orbit-accent-text shrink-0 mt-0.5" />
                      <span>{sug.placePrediction?.text.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Selected Place & Routing Card */}
          {selectedPlace && (
            <div className="rounded-2xl border p-4 orbit-surface space-y-3.5">
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold">{selectedPlace.displayName}</h2>
                <p className="text-xs orbit-muted">{selectedPlace.formattedAddress}</p>
                {typeof selectedPlace.rating === 'number' && (
                  <p className="text-xs font-mono-tabular orbit-muted">
                    Google Rating · {selectedPlace.rating.toFixed(1)} / 5.0
                  </p>
                )}
              </div>

              {/* Travel Mode Segmented Buttons */}
              <div className="space-y-2">
                <div className="text-xs font-medium orbit-muted">
                  Route from {originCoords ? originLabel : 'set an origin first'}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'DRIVING', icon: Car, label: 'Drive' },
                      { id: 'WALKING', icon: Footprints, label: 'Walk' },
                      { id: 'BICYCLING', icon: Bike, label: 'Bike' },
                      { id: 'TRANSIT', icon: TrainFront, label: 'Transit' },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = travelMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setTravelMode(mode.id)}
                        className={`min-h-[40px] rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 ${
                          active ? 'orbit-accent-bg border-transparent' : 'orbit-elevated'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>

                {!originCoords && (
                  <button
                    type="button"
                    onClick={handleSetSelectedAsOrigin}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold orbit-elevated flex items-center justify-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Set as Route Origin (then search destination)
                  </button>
                )}
              </div>

              {routeSummary && (
                <div className="rounded-xl border p-3 orbit-elevated space-y-1 text-xs">
                  <div className="font-semibold">
                    {routeSummary.originLabel} → {routeSummary.destinationLabel}
                  </div>
                  <div className="font-mono-tabular orbit-muted">
                    {(routeSummary.distanceMeters / 1000).toFixed(2)} km ·{' '}
                    {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min ({routeSummary.travelMode.toLowerCase()})
                  </div>
                </div>
              )}

              {routeError && <p className="text-xs text-amber-600 dark:text-amber-400">{routeError}</p>}

              {/* Cross-Service Actions */}
              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSaveCurrentPlace()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-elevated flex items-center justify-center gap-2"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  Bookmark Place ID
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveItineraryOffline()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold orbit-accent-bg flex items-center justify-center gap-2"
                >
                  <HardDriveDownload className="w-3.5 h-3.5" />
                  Save Itinerary to Offline Vault
                </button>
                <button
                  type="button"
                  onClick={handlePushToTeam}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold orbit-surface flex items-center justify-center gap-2"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Send to Team Workspace
                </button>
              </div>
            </div>
          )}

          {/* Synced Saved Place IDs */}
          <div className="rounded-2xl border p-4 orbit-surface space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold">Saved Places</h2>
              <span className="text-xs orbit-muted font-mono-tabular">{savedPlaces.length}</span>
            </div>
            {savedPlaces.length > 0 ? (
              <div className="divide-y" style={{ borderColor: 'var(--orbit-border)' }}>
                {savedPlaces.map((bp) => (
                  <div key={bp.id} className="flex items-center justify-between gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenSavedPlace(bp)}
                      className="text-left text-xs font-medium hover:underline truncate flex-1 min-h-[36px] flex items-center gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 orbit-accent-text shrink-0" />
                      <span className="truncate">{bp.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePlaceBookmark(bp.id)}
                      className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center orbit-muted hover:text-red-500"
                      aria-label={`Remove ${bp.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs orbit-muted">
                Search for any place above to inspect details, calculate routes, or bookmark its Place ID.
              </p>
            )}
          </div>
        </div>

        {/* Interactive Google Map Canvas (explicit height prevents CF2 0x0 collapse) */}
        <div className="lg:col-span-8 rounded-2xl border overflow-hidden orbit-surface relative h-[420px] lg:h-[580px] w-full">
          {loadingStatus === APILoadingStatus.FAILED ||
          loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
            <div className="w-full h-full flex items-center justify-center p-6 text-center">
              <div className="space-y-2 max-w-sm">
                <p className="text-sm font-semibold">Unable to load Google Maps</p>
                <p className="text-xs orbit-muted">
                  Verify your network connection or Google Maps API key configuration.
                </p>
              </div>
            </div>
          ) : (
            <>
              {!isLoaded && (
                <div className="absolute inset-0 z-10 flex items-center justify-center orbit-surface">
                  <Loader2 className="w-6 h-6 animate-spin orbit-accent-text" />
                </div>
              )}
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: 37.422, lng: -122.084 }}
                defaultZoom={11}
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                {originCoords && (
                  <AdvancedMarker position={originCoords}>
                    <Pin background="#0F766E" glyphColor="#FFFFFF" borderColor="#115E59" />
                  </AdvancedMarker>
                )}

                {selectedPlace && <SelectedPlaceMarker place={selectedPlace} />}

                <ActiveRouteLayer
                  origin={originCoords}
                  destination={selectedPlace?.location ?? null}
                  originLabel={originLabel}
                  destinationLabel={selectedPlace?.displayName ?? 'Destination'}
                  travelMode={travelMode}
                  onRouteComputed={setRouteSummary}
                  onRouteError={setRouteError}
                />
              </GoogleMap>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const MapsHubView: React.FC<MapsHubViewProps> = (props) => {
  if (!MAPS_API_KEY) {
    return (
      <div className="rounded-2xl border p-8 orbit-surface text-center space-y-2">
        <h2 className="font-display text-lg font-bold">Google Maps Setup Needed</h2>
        <p className="text-sm orbit-muted">
          Configure VITE_GOOGLE_MAPS_API_KEY in your environment to enable interactive Maps, Places search, and Routes.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="US">
      <MapsWorkspaceInner {...props} />
    </APIProvider>
  );
};
