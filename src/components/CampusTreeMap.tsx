import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Compass,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  MapPin,
  Plus,
} from 'lucide-react';
import { getTreeCoordinates } from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type {
  CampusPlace,
  TreeStatus,
  TreeWithDetails,
} from '../types/models';
import { TreeImage } from './TreeImage';
import { formatDisplayDate } from './StatusIndicator';

interface CampusTreeMapProps {
  trees: TreeWithDetails[];
  focusedTreeId?: number | null;
  focusedPlaceId?: string | null;
  onSelectTree: (treeId: number) => void;
  onPlantAtPlace?: (placeName: string) => void;
}

function getTreePalette(status: TreeStatus) {
  if (status === 'Healthy') {
    return { fill: '#1E6B43', text: '#1E6B43' };
  }
  if (status === 'Needs Attention') {
    return { fill: '#D97706', text: '#B45309' };
  }
  if (status === 'Critical') {
    return { fill: '#EA580C', text: '#C2410C' };
  }
  return { fill: '#B91C1C', text: '#B91C1C' };
}

interface TreePinMarkerProps {
  tree: TreeWithDetails;
  position: { lat: number; lng: number };
  isFocused: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
  onOpenDetails: (treeId: number) => void;
}

function TreePinMarker({
  tree,
  position,
  isFocused,
  isSelected,
  onSelect,
  onClose,
  onOpenDetails,
}: TreePinMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const palette = getTreePalette(tree.status);
  const scale = isFocused || isSelected ? 1.28 : 1;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={`${tree.tag} — ${tree.species} (${tree.location})`}
        zIndex={isFocused || isSelected ? 60 : 30}
        onClick={onSelect}
      >
        <div
          className="cursor-pointer transition-transform duration-150 flex flex-col items-center"
          style={{ transform: `scale(${scale})`, transformOrigin: 'bottom center' }}
        >
          <svg
            width="48"
            height="60"
            viewBox="0 0 36 46"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ filter: 'drop-shadow(0 4px 8px rgba(15,42,30,0.45))' }}
          >
            <path
              d="M18 1.5C9.163 1.5 2 8.663 2 17.5C2 29.2 18 44 18 44C18 44 34 29.2 34 17.5C34 8.663 26.837 1.5 18 1.5Z"
              fill={palette.fill}
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
            <circle cx="18" cy="17" r="10" fill="#FFFFFF" fillOpacity="0.97" />
            <path
              d="M18 9.2C14.8 11.7 13.1 14.3 13.1 17C13.1 19.6 15.2 21.5 18 21.5C20.8 21.5 22.9 19.6 22.9 17C22.9 14.3 21.2 11.7 18 9.2Z"
              fill={palette.fill}
            />
            <path
              d="M18 14.2V23.4"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M18 17.8L15.4 15.8M18 19.2L20.6 17.2"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} maxWidth={312}>
          <div className="font-sans text-[#18241E] w-[280px]">
            <div className="h-44 w-full rounded-lg overflow-hidden mb-2.5 bg-[#E9F3EC]">
              <TreeImage
                src={tree.photo?.path}
                alt={`${tree.species} at ${tree.location}`}
                label={tree.tag}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#133123]">
                {tree.tag}
              </span>
              <span
                className="text-xs font-semibold"
                style={{ color: palette.text }}
              >
                {tree.status}
              </span>
            </div>
            <p className="text-sm font-semibold text-[#133123] mt-0.5 leading-snug">
              {tree.species}
            </p>
            <p className="text-xs text-[#55635B] mt-1 flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#2D6A4F] shrink-0" />
              <span className="truncate">{tree.location}</span>
            </p>
            <p className="text-[11px] text-[#64736A] mt-1 tabular-nums">
              Planted {formatDisplayDate(tree.planted_on)} · {tree.visitCount}{' '}
              care {tree.visitCount === 1 ? 'visit' : 'visits'}
            </p>
            <button
              type="button"
              onClick={() => onOpenDetails(tree.id)}
              className="mt-2.5 w-full px-3 py-1.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-md transition-colors cursor-pointer"
            >
              View Tree Details
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface SubtleLandmarkMarkerProps {
  place: CampusPlace;
  treeCount: number;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
  onPlantAtPlace?: (placeName: string) => void;
}

function SubtleLandmarkMarker({
  place,
  treeCount,
  isSelected,
  onSelect,
  onClose,
  onPlantAtPlace,
}: SubtleLandmarkMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const zoneLabel =
    place.category === 'hostel'
      ? 'Hostel Area'
      : place.category === 'garden'
        ? 'Garden / Ground'
        : 'Academic Block';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lng }}
        title={`${place.name} (${zoneLabel})`}
        zIndex={isSelected ? 45 : 10}
        onClick={onSelect}
      >
        <div className="px-2 py-0.5 rounded bg-white/95 border border-[#1B4332]/40 shadow-sm text-[10px] font-medium text-[#133123] max-w-[125px] truncate cursor-pointer hover:bg-[#E9F3EC]">
          {place.name}
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} maxWidth={240}>
          <div className="font-sans text-[#18241E] p-1">
            <p className="text-[11px] font-medium text-[#2D6A4F]">{zoneLabel}</p>
            <p className="text-sm font-semibold text-[#133123] mt-0.5">
              {place.name}
            </p>
            <p className="text-xs text-[#55635B] mt-1 tabular-nums">
              {treeCount} registered {treeCount === 1 ? 'tree' : 'trees'} here
            </p>
            {onPlantAtPlace && (
              <button
                type="button"
                onClick={() => onPlantAtPlace(place.name)}
                className="mt-2.5 w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-md transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Plant Tree Here</span>
              </button>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface CampusMapCanvasProps {
  trees: TreeWithDetails[];
  places: CampusPlace[];
  focusedTreeId?: number | null;
  focusedPlaceId?: string | null;
  mapTypeId: 'roadmap' | 'hybrid';
  showLandmarks: boolean;
  fitAllNonce: number;
  recenterNonce: number;
  onSelectTree: (treeId: number) => void;
  onPlantAtPlace?: (placeName: string) => void;
}

function CampusMapCanvas({
  trees,
  places,
  focusedTreeId,
  focusedPlaceId,
  mapTypeId,
  showLandmarks,
  fitAllNonce,
  recenterNonce,
  onSelectTree,
  onPlantAtPlace,
}: CampusMapCanvasProps) {
  const map = useMap();
  const coreLibrary = useMapsLibrary('core');
  const { campusAnchor } = useCampusMaps();

  const [selectedTreeId, setSelectedTreeId] = useState<number | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const hasCenteredRef = useRef(false);

  const plottedTrees = useMemo(() => {
    if (!campusAnchor) return [];
    return trees
      .map((tree) => {
        const coords = getTreeCoordinates(tree, campusAnchor);
        if (!coords) return null;
        return {
          tree,
          position: { lat: coords[0], lng: coords[1] },
        };
      })
      .filter(
        (
          item
        ): item is { tree: TreeWithDetails; position: { lat: number; lng: number } } =>
          item !== null
      );
  }, [trees, campusAnchor]);

  const treeCountsByPlace = useMemo(() => {
    const counts: Record<string, number> = {};
    trees.forEach((t) => {
      const key = t.location.trim().toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [trees]);

  // Center on GLA University Mathura trees as soon as anchor resolves
  useEffect(() => {
    if (!map || !campusAnchor || hasCenteredRef.current) return;
    hasCenteredRef.current = true;
    map.setCenter({ lat: campusAnchor.lat, lng: campusAnchor.lng });
    map.setZoom(16);
  }, [map, campusAnchor]);

  // Fit bounds to all plotted trees
  useEffect(() => {
    if (!map || !coreLibrary || fitAllNonce === 0) return;
    if (plottedTrees.length > 0) {
      const bounds = new coreLibrary.LatLngBounds();
      plottedTrees.forEach((item) => bounds.extend(item.position));
      map.fitBounds(bounds, 56);
    } else if (campusAnchor) {
      map.setCenter({ lat: campusAnchor.lat, lng: campusAnchor.lng });
      map.setZoom(16);
    }
  }, [map, coreLibrary, fitAllNonce, plottedTrees, campusAnchor]);

  // Recenter on GLA University Mathura
  useEffect(() => {
    if (!map || !campusAnchor || recenterNonce === 0) return;
    map.panTo({ lat: campusAnchor.lat, lng: campusAnchor.lng });
    map.setZoom(16);
    setSelectedPlaceId(null);
    setSelectedTreeId(null);
  }, [map, campusAnchor, recenterNonce]);

  // Focus a specific tree from table
  useEffect(() => {
    if (!focusedTreeId || !map) return;
    const match = plottedTrees.find((p) => p.tree.id === focusedTreeId);
    if (match) {
      map.panTo(match.position);
      map.setZoom(18);
      setSelectedPlaceId(null);
      setSelectedTreeId(focusedTreeId);
    }
  }, [focusedTreeId, map, plottedTrees]);

  // Focus a specific campus zone if requested
  useEffect(() => {
    if (!focusedPlaceId || !map) return;
    const match = places.find((p) => p.placeId === focusedPlaceId);
    if (match) {
      map.panTo({ lat: match.lat, lng: match.lng });
      map.setZoom(17);
      setSelectedTreeId(null);
      setSelectedPlaceId(match.placeId);
    }
  }, [focusedPlaceId, map, places]);

  // Sync map type toggle
  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapTypeId);
  }, [map, mapTypeId]);

  return (
    <GoogleMap
      mapId="DEMO_MAP_ID"
      defaultCenter={
        campusAnchor
          ? { lat: campusAnchor.lat, lng: campusAnchor.lng }
          : { lat: 27.6057, lng: 77.5933 }
      }
      defaultZoom={16}
      gestureHandling="greedy"
      mapTypeId={mapTypeId}
      mapTypeControl={false}
      streetViewControl={false}
      fullscreenControl={true}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full"
    >
      {showLandmarks &&
        places.map((place) => (
          <SubtleLandmarkMarker
            key={place.placeId}
            place={place}
            treeCount={treeCountsByPlace[place.name.trim().toLowerCase()] || 0}
            isSelected={selectedPlaceId === place.placeId}
            onSelect={() => {
              setSelectedTreeId(null);
              setSelectedPlaceId((prev) =>
                prev === place.placeId ? null : place.placeId
              );
            }}
            onClose={() => setSelectedPlaceId(null)}
            onPlantAtPlace={onPlantAtPlace}
          />
        ))}

      {plottedTrees.map(({ tree, position }) => (
        <TreePinMarker
          key={tree.id}
          tree={tree}
          position={position}
          isFocused={focusedTreeId === tree.id}
          isSelected={selectedTreeId === tree.id}
          onSelect={() => {
            setSelectedPlaceId(null);
            setSelectedTreeId((prev) => (prev === tree.id ? null : tree.id));
          }}
          onClose={() => setSelectedTreeId(null)}
          onOpenDetails={onSelectTree}
        />
      ))}
    </GoogleMap>
  );
}

/**
 * Interactive Google Maps Platform tree map for GLA University, Mathura.
 * Keeps planted trees front and center on satellite imagery, with an optional
 * toggle to display reference campus zone labels (gardens, blocks, hostels).
 */
export function CampusTreeMap({
  trees,
  focusedTreeId,
  focusedPlaceId,
  onSelectTree,
  onPlantAtPlace,
}: CampusTreeMapProps) {
  const { hasApiKey, campusAnchor, places, loading, error } = useCampusMaps();

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('hybrid');
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [fitAllNonce, setFitAllNonce] = useState(0);
  const [recenterNonce, setRecenterNonce] = useState(0);

  if (!hasApiKey) {
    return (
      <div className="bg-white border border-[#E3DFD3] rounded-xl p-6 text-sm text-[#55635B] flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-[#B45309] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-[#133123]">
            Google Maps API key not configured
          </p>
          <p className="mt-1">
            Enable Google Maps Platform in AI Studio to display GLA University,
            Mathura tree locations on the interactive campus map.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E3DFD3] rounded-2xl overflow-hidden">
      {/* Header & Controls */}
      <div className="px-5 py-4 border-b border-[#EAE6DC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#133123]">
              GLA University, Mathura — Planted Trees Map
            </h2>
            {loading && (
              <Loader2
                className="h-4 w-4 text-[#2D6A4F] animate-spin shrink-0"
                aria-label="Syncing campus coordinates from Google Maps"
              />
            )}
          </div>
          <p className="text-xs text-[#55635B] mt-0.5 truncate">
            {campusAnchor?.formattedAddress ? (
              <>
                <span>{campusAnchor.formattedAddress}</span>
                <span className="mx-1.5 text-[#A8B3AC]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {trees.length} trees plotted
                </span>
              </>
            ) : (
              'Syncing GLA University, Mathura campus coordinates from Google Maps...'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLandmarks((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              showLandmarks
                ? 'bg-[#E9F3EC] text-[#133123] border-[#2D6A4F]/40'
                : 'bg-[#F6F4EE] text-[#4C5C53] hover:bg-[#EAE6DC] border-[#DCD6C8]'
            }`}
          >
            {showLandmarks ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Campus Zone Labels</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setMapTypeId((prev) => (prev === 'hybrid' ? 'roadmap' : 'hybrid'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B4332] bg-[#F6F4EE] hover:bg-[#EAE6DC] border border-[#DCD6C8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {mapTypeId === 'hybrid' ? 'Roadmap View' : 'Satellite View'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setRecenterNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B4332] bg-[#F6F4EE] hover:bg-[#EAE6DC] border border-[#DCD6C8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Recenter</span>
          </button>

          <button
            type="button"
            onClick={() => setFitAllNonce((n) => n + 1)}
            className="px-3 py-1.5 text-xs font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Fit All Trees
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mx-5 mt-3 text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 flex items-center gap-2"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Explicit sized container (CF2) for Google Maps */}
      <div
        className="w-full h-[420px] sm:h-[470px] bg-[#EAE6DC]"
        aria-label="Interactive Google Map of GLA University Mathura showing planted campus trees"
      >
        <CampusMapCanvas
          trees={trees}
          places={places}
          focusedTreeId={focusedTreeId}
          focusedPlaceId={focusedPlaceId}
          mapTypeId={mapTypeId}
          showLandmarks={showLandmarks}
          fitAllNonce={fitAllNonce}
          recenterNonce={recenterNonce}
          onSelectTree={onSelectTree}
          onPlantAtPlace={onPlantAtPlace}
        />
      </div>

      {/* Tree Survival Legend */}
      <div className="px-5 py-2.5 bg-[#FAF8F4] border-t border-[#EAE6DC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4C5C53]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-semibold text-[#133123]">Tree Condition:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1E6B43]" />
            Healthy
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
            Needs Attention
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
            Critical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" />
            Dead
          </span>
        </div>
        <span className="text-[11px] text-[#64736A]">
          Click any green tree marker to inspect species photo, plantation date,
          and care record
        </span>
      </div>
    </div>
  );
}
