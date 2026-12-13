/// <reference types="google.maps" />
import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { AttendancePunch, GeofenceConfig } from '../types/erp';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface AttendanceGeoMapProps {
  geofence: GeofenceConfig;
  punches: AttendancePunch[];
  userPosition: { lat: number; lng: number; accuracyMeters: number } | null;
  focusedCoords: { lat: number; lng: number; key: number } | null;
  pickSiteMode: boolean;
  onPickSiteCoords?: (lat: number, lng: number) => void;
}

/** Imperative Google Maps Circle overlay kept strictly in useRef (no state churn). */
function GeofenceCircleOverlay({
  lat,
  lng,
  radiusMeters,
}: {
  lat: number;
  lng: number;
  radiusMeters: number;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Circle) return;
    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center: { lat, lng },
        radius: radiusMeters,
        strokeColor: '#d91b38',
        strokeOpacity: 0.88,
        strokeWeight: 2,
        fillColor: '#d91b38',
        fillOpacity: 0.12,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter({ lat, lng });
      circleRef.current.setRadius(radiusMeters);
      circleRef.current.setMap(map);
    }
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, [map, lat, lng, radiusMeters]);

  return null;
}

/** Camera pan helper triggered only when primitive focus key changes. */
function CameraFocusController({
  focusedCoords,
}: {
  focusedCoords: { lat: number; lng: number; key: number } | null;
}) {
  const map = useMap();
  const lat = focusedCoords?.lat;
  const lng = focusedCoords?.lng;
  const focusKey = focusedCoords?.key;

  useEffect(() => {
    if (!map || lat === undefined || lng === undefined || focusKey === undefined) return;
    map.panTo({ lat, lng });
    map.setZoom(16);
  }, [map, lat, lng, focusKey]);

  return null;
}

function StaffPunchMarker({
  punch,
  isSelected,
  onSelect,
  onClose,
}: {
  punch: AttendancePunch;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const inside = punch.withinGeofence;
  const isOut = punch.status === 'Checked Out';
  const pinBg = isOut ? '#64748b' : inside ? '#059669' : '#d97706';
  const pinBorder = isOut ? '#334155' : inside ? '#065f46' : '#92400e';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: punch.lat, lng: punch.lng }}
        title={`${punch.employeeName} (${punch.role}) — ${punch.distanceMeters} m`}
        onClick={onSelect}
      >
        <Pin background={pinBg} borderColor={pinBorder} glyphColor="#ffffff" />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} maxWidth={260}>
          <div className="text-xs text-slate-800 space-y-1 p-0.5">
            <div className="font-semibold text-slate-900">{punch.employeeName}</div>
            <div className="text-slate-600">
              {punch.role} · {punch.department}
            </div>
            <div className="font-mono text-[11px] text-slate-700 pt-1 border-t border-slate-200 space-y-0.5">
              <div>Check-In: {punch.checkInAt}</div>
              {punch.checkOutAt && <div>Check-Out: {punch.checkOutAt}</div>}
              <div>
                Distance: {punch.distanceMeters} m ({punch.withinGeofence ? 'Inside Fence' : 'Outside Fence'})
              </div>
              <div>
                GPS: {punch.lat.toFixed(5)}, {punch.lng.toFixed(5)} (±{punch.accuracyMeters} m)
              </div>
            </div>
            {punch.note && <div className="text-[11px] text-slate-600 italic pt-0.5">{punch.note}</div>}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function AttendanceGeoMap({
  geofence,
  punches,
  userPosition,
  focusedCoords,
  pickSiteMode,
  onPickSiteCoords,
}: AttendanceGeoMapProps) {
  const [selectedPunchId, setSelectedPunchId] = useState<string | null>(null);
  const [siteInfoOpen, setSiteInfoOpen] = useState(false);
  const [siteMarkerRef, siteMarker] = useAdvancedMarkerRef();

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="h-[420px] w-full bg-slate-100 border border-slate-200 rounded-lg flex flex-col items-center justify-center p-6 text-center space-y-2">
        <div className="text-sm font-semibold text-slate-900">Google Maps API Key Not Configured</div>
        <p className="text-xs text-slate-600 max-w-md">
          Provision VITE_GOOGLE_MAPS_API_KEY to render the live dealership geofence perimeter and staff GPS check-in pins.
        </p>
        <div className="font-mono text-xs text-slate-500">
          Campus Center: {geofence.lat.toFixed(5)}, {geofence.lng.toFixed(5)} · Radius {geofence.radiusMeters} m
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[420px] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
      <APIProvider
        apiKey={GOOGLE_MAPS_API_KEY}
        libraries={['marker']}
        language="en"
        region="IN"
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat: geofence.lat, lng: geofence.lng }}
          defaultZoom={16}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={true}
          fullscreenControl={true}
          onClick={(ev) => {
            if (pickSiteMode && onPickSiteCoords && ev.detail.latLng) {
              onPickSiteCoords(ev.detail.latLng.lat, ev.detail.latLng.lng);
            } else {
              setSelectedPunchId(null);
              setSiteInfoOpen(false);
            }
          }}
        >
          <GeofenceCircleOverlay
            lat={geofence.lat}
            lng={geofence.lng}
            radiusMeters={geofence.radiusMeters}
          />
          <CameraFocusController focusedCoords={focusedCoords} />

          {/* Dealership Campus Anchor Pin */}
          <AdvancedMarker
            ref={siteMarkerRef}
            position={{ lat: geofence.lat, lng: geofence.lng }}
            title={`${geofence.siteName} (${geofence.radiusMeters} m geofence)`}
            onClick={() => {
              setSelectedPunchId(null);
              setSiteInfoOpen(true);
            }}
          >
            <Pin background="#d91b38" borderColor="#881326" glyphColor="#ffffff" scale={1.15} />
          </AdvancedMarker>
          {siteInfoOpen && siteMarker && (
            <InfoWindow anchor={siteMarker} onCloseClick={() => setSiteInfoOpen(false)} maxWidth={260}>
              <div className="text-xs text-slate-800 space-y-1 p-0.5">
                <div className="font-semibold text-slate-900">{geofence.siteName}</div>
                <div className="text-slate-600">{geofence.address}</div>
                <div className="font-mono text-[11px] text-slate-700 pt-1 border-t border-slate-200">
                  Fence Radius: {geofence.radiusMeters} m · Shift: {geofence.shiftStartTime}
                </div>
              </div>
            </InfoWindow>
          )}

          {/* Live User GPS Preview Marker */}
          {userPosition && (
            <AdvancedMarker
              position={{ lat: userPosition.lat, lng: userPosition.lng }}
              title={`Your Live GPS (±${userPosition.accuracyMeters} m)`}
            >
              <div className="w-4 h-4 rounded-full bg-sky-600 border-2 border-white shadow-md" />
            </AdvancedMarker>
          )}

          {/* Staff Check-In Pins */}
          {punches.map((punch) => (
            <StaffPunchMarker
              key={punch.id}
              punch={punch}
              isSelected={selectedPunchId === punch.id}
              onSelect={() => {
                setSiteInfoOpen(false);
                setSelectedPunchId(punch.id);
              }}
              onClose={() => setSelectedPunchId(null)}
            />
          ))}
        </GoogleMap>
      </APIProvider>

      {pickSiteMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 bg-slate-900 text-white text-xs font-medium px-3 py-1.5 rounded-md shadow">
          Click anywhere on the map to set the Dealership Geofence Center
        </div>
      )}
    </div>
  );
}
