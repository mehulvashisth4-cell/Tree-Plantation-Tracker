import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  CAMPUS_SEARCH_QUERY,
  syncDiscoveredCampusPlaces,
} from '../services/api.js';
import type {
  CampusAnchor,
  CampusPlace,
  CampusZoneCategory,
  LivePlacePhoto,
} from '../types/models';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

interface CampusMapsContextValue {
  hasApiKey: boolean;
  campusAnchor: CampusAnchor | null;
  places: CampusPlace[];
  hostels: CampusPlace[];
  academicBlocks: CampusPlace[];
  gardens: CampusPlace[];
  loading: boolean;
  error: string | null;
  dataVersion: number;
  searchCampusPlace: (query: string) => Promise<CampusPlace | null>;
}

const CampusMapsContext = createContext<CampusMapsContextValue | null>(null);

function isQuotaError(err: unknown): boolean {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('429')
  );
}

function extractPlacePhotos(
  place: google.maps.places.Place,
  maxWidth = 1000,
  limit = 6
): LivePlacePhoto[] {
  if (!place.photos || place.photos.length === 0) return [];
  const results: LivePlacePhoto[] = [];
  for (const photo of place.photos.slice(0, limit)) {
    try {
      const uri = photo.getURI({ maxWidth });
      if (!uri) continue;
      const firstAttr = photo.authorAttributions?.[0];
      results.push({
        uri,
        attribution: firstAttr
          ? {
              displayName: firstAttr.displayName || 'Google Maps Contributor',
              uri: firstAttr.uri || undefined,
            }
          : null,
      });
    } catch {
      // Skip unreadable photo entry
    }
  }
  return results;
}

function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function CampusDiscoveryRunner({ children }: { children: ReactNode }) {
  const placesLibrary = useMapsLibrary('places');

  const [campusAnchor, setCampusAnchor] = useState<CampusAnchor | null>(null);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(MAPS_API_KEY));
  const [error, setError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  // StrictMode-safe in-flight promise sharing & one-time latch
  const inFlightRef = useRef<Promise<{
    anchor: CampusAnchor;
    discovered: CampusPlace[];
  } | null> | null>(null);
  const settledRef = useRef(false);

  useEffect(() => {
    if (!placesLibrary || !MAPS_API_KEY) {
      if (!MAPS_API_KEY) setLoading(false);
      return;
    }
    if (settledRef.current) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    const runDiscovery = async () => {
      // 1. Fetch GLA University, Mathura root location & real campus photos
      const { places: mainResults } = await placesLibrary.Place.searchByText({
        textQuery: CAMPUS_SEARCH_QUERY,
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
          'id',
          'photos',
        ],
        language: 'en',
        region: 'IN',
        maxResultCount: 1,
      });

      const rootPlace = mainResults?.[0];
      if (!rootPlace || !rootPlace.location) {
        return null;
      }

      const rootLat = rootPlace.location.lat();
      const rootLng = rootPlace.location.lng();
      const anchor: CampusAnchor = {
        lat: rootLat,
        lng: rootLng,
        displayName: rootPlace.displayName || 'GLA University, Mathura',
        formattedAddress: rootPlace.formattedAddress || '',
        placeId: rootPlace.id || '',
        photos: extractPlacePhotos(rootPlace, 1400, 8),
      };

      // 2. Fetch real Hostels, Academic Blocks, and Gardens/Grounds inside GLA University Mathura
      const campusBias = {
        center: { lat: rootLat, lng: rootLng },
        radius: 1400,
      };

      const categoryQueries: {
        category: CampusZoneCategory;
        textQuery: string;
      }[] = [
        {
          category: 'hostel',
          textQuery: 'Hostel GLA University Mathura',
        },
        {
          category: 'academic',
          textQuery: 'Academic Block Department GLA University Mathura',
        },
        {
          category: 'garden',
          textQuery: 'Garden Park Ground Lawn GLA University Mathura',
        },
      ];

      const settledGroups = await Promise.allSettled(
        categoryQueries.map(async ({ category, textQuery }) => {
          const { places: found } = await placesLibrary.Place.searchByText({
            textQuery,
            fields: [
              'displayName',
              'formattedAddress',
              'location',
              'id',
              'photos',
            ],
            locationBias: campusBias,
            language: 'en',
            region: 'IN',
            maxResultCount: 8,
          });
          return { category, found: found || [] };
        })
      );

      const seenIds: Record<string, boolean> = {};
      const seenNames: Record<string, boolean> = {};
      const discovered: CampusPlace[] = [];

      settledGroups.forEach((result) => {
        if (result.status !== 'fulfilled') {
          if (isQuotaError(result.reason)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          return;
        }
        const { category, found } = result.value;
        found.forEach((p) => {
          if (!p.location || !p.displayName) return;
          const lat = p.location.lat();
          const lng = p.location.lng();
          // Keep places genuinely within ~2.2 km of GLA University Mathura
          if (distanceMeters(rootLat, rootLng, lat, lng) > 2200) return;

          const idKey = p.id || `${lat.toFixed(5)},${lng.toFixed(5)}`;
          const nameKey = p.displayName.trim().toLowerCase();
          if (seenIds[idKey] || seenNames[nameKey]) return;
          if (idKey === anchor.placeId) return;

          seenIds[idKey] = true;
          seenNames[nameKey] = true;

          const photos = extractPlacePhotos(p, 900, 1);
          discovered.push({
            placeId: idKey,
            name: p.displayName.trim(),
            category,
            address: p.formattedAddress || anchor.formattedAddress,
            lat,
            lng,
            photo: photos[0] || null,
          });
        });
      });

      return { anchor, discovered };
    };

    const promise = inFlightRef.current || (inFlightRef.current = runDiscovery());

    promise
      .then((res) => {
        if (cancelled) return;
        settledRef.current = true;
        if (!res) {
          setError('Could not resolve GLA University, Mathura on Google Maps.');
          setLoading(false);
          return;
        }

        setCampusAnchor(res.anchor);
        setPlaces(res.discovered);
        syncDiscoveredCampusPlaces(res.anchor, res.discovered);
        setDataVersion((v) => v + 1);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        settledRef.current = true;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setError(
          'Unable to fetch GLA University campus locations from Google Maps right now.'
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLibrary]);

  const searchCampusPlace = useCallback(
    async (query: string): Promise<CampusPlace | null> => {
      if (!placesLibrary || !query.trim()) return null;
      try {
        const { places: found } = await placesLibrary.Place.searchByText({
          textQuery: `${query.trim()} GLA University Mathura`,
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'id',
            'photos',
          ],
          locationBias: campusAnchor
            ? {
                center: { lat: campusAnchor.lat, lng: campusAnchor.lng },
                radius: 2000,
              }
            : undefined,
          language: 'en',
          region: 'IN',
          maxResultCount: 1,
        });

        const match = found?.[0];
        if (!match || !match.location || !match.displayName) return null;

        const lower = match.displayName.toLowerCase();
        const inferredCategory: CampusZoneCategory = lower.includes('hostel')
          ? 'hostel'
          : lower.includes('garden') ||
              lower.includes('park') ||
              lower.includes('ground') ||
              lower.includes('lawn')
            ? 'garden'
            : 'academic';

        const photos = extractPlacePhotos(match, 900, 1);
        const created: CampusPlace = {
          placeId: match.id || `${match.location.lat()},${match.location.lng()}`,
          name: match.displayName.trim(),
          category: inferredCategory,
          address:
            match.formattedAddress || campusAnchor?.formattedAddress || '',
          lat: match.location.lat(),
          lng: match.location.lng(),
          photo: photos[0] || null,
        };

        setPlaces((prev) => {
          if (prev.some((p) => p.placeId === created.placeId)) return prev;
          const next = [created, ...prev];
          if (campusAnchor) {
            syncDiscoveredCampusPlaces(campusAnchor, next);
          }
          return next;
        });
        setDataVersion((v) => v + 1);
        return created;
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        return null;
      }
    },
    [placesLibrary, campusAnchor]
  );

  const hostels = places.filter((p) => p.category === 'hostel');
  const academicBlocks = places.filter((p) => p.category === 'academic');
  const gardens = places.filter((p) => p.category === 'garden');

  return (
    <CampusMapsContext.Provider
      value={{
        hasApiKey: Boolean(MAPS_API_KEY),
        campusAnchor,
        places,
        hostels,
        academicBlocks,
        gardens,
        loading,
        error,
        dataVersion,
        searchCampusPlace,
      }}
    >
      {children}
    </CampusMapsContext.Provider>
  );
}

export function CampusMapsProvider({ children }: { children: ReactNode }) {
  if (!MAPS_API_KEY) {
    return (
      <CampusMapsContext.Provider
        value={{
          hasApiKey: false,
          campusAnchor: null,
          places: [],
          hostels: [],
          academicBlocks: [],
          gardens: [],
          loading: false,
          error: 'Google Maps API key is not configured.',
          dataVersion: 0,
          searchCampusPlace: async () => null,
        }}
      >
        {children}
      </CampusMapsContext.Provider>
    );
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'marker', 'core']}
      language="en"
      region="IN"
    >
      <CampusDiscoveryRunner>{children}</CampusDiscoveryRunner>
    </APIProvider>
  );
}

export function useCampusMaps() {
  const ctx = useContext(CampusMapsContext);
  if (!ctx) {
    throw new Error('useCampusMaps must be used inside CampusMapsProvider');
  }
  return ctx;
}
