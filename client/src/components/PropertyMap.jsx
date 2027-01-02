import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import markerUrl from 'leaflet/dist/images/marker-icon.png';
import markerRetina from 'leaflet/dist/images/marker-icon-2x.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';
import { priceLabel, STATUS_LABELS } from './catalogLabels';

const sofia = [42.6977, 23.3219];
const markerIcon = L.icon({ iconUrl: markerUrl, iconRetinaUrl: markerRetina, shadowUrl, iconSize: [25,41], iconAnchor: [12,41], popupAnchor: [1,-34], shadowSize: [41,41] });
function FitMarkers({ positions }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length === 1) map.setView(positions[0], 15, { animate: false });
    else if (positions.length > 1) map.fitBounds(positions, { padding: [36,36], maxZoom: 15, animate: false });
    else map.setView(sofia, 11, { animate: false });
  }, [map, positions]);
  return null;
}
function Pick({ onPick }) {
  useMapEvents({ click: e => onPick?.({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }) });
  return null;
}
const isPoint = c => c && c.lat !== '' && c.lng !== '' && c.lat != null && c.lng != null && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng)) && Math.abs(+c.lat) <= 90 && Math.abs(+c.lng) <= 180;
export default function PropertyMap({ properties = [], onSelect, highlighted, onHighlight, height = 380, selectedCoordinates, onPick }) {
  const [tileError, setTileError] = useState(false);
  const tileEvents = useMemo(() => ({ tileerror: () => setTileError(true), tileload: () => setTileError(false) }), []);
  const points = useMemo(() => properties.filter(p => isPoint(p.coordinates)), [properties]);
  const markers = useMemo(() => points.map(p => {
    const options = { html: String(properties.indexOf(p) + 1), iconSize: [30, 30], popupAnchor: [0, -16] };
    return {
      icon: L.divIcon({ ...options, className: 'map-key' }),
      active: L.divIcon({ ...options, className: 'map-key is-current' }),
      events: onHighlight && { mouseover: () => onHighlight(p._id), mouseout: () => onHighlight(null) }
    };
  }), [points, properties, onHighlight]);
  // Use stable coordinates rather than refitting whenever a popup is opened.
  const signature = JSON.stringify(points.map(p => [+p.coordinates.lat,+p.coordinates.lng]));
  const positions = useMemo(() => JSON.parse(signature), [signature]);
  const pickPosition = isPoint(selectedCoordinates) ? [+selectedCoordinates.lat,+selectedCoordinates.lng] : null;
  return <div className="property-map" aria-label="Property map" style={{ height }}>
    <MapContainer center={pickPosition || sofia} zoom={pickPosition ? 15 : 11} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false} zoomAnimation={false} fadeAnimation={false} markerZoomAnimation={false}>
      <TileLayer eventHandlers={tileEvents} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {onPick ? <><Pick onPick={onPick} />{pickPosition && <Marker position={pickPosition} icon={markerIcon}><Popup>Selected location</Popup></Marker>}</> : <>
        <FitMarkers positions={positions} />
        {points.map((p, index) => <Marker key={p._id} title={p.title} position={positions[index]}
          icon={!onSelect ? markerIcon : highlighted === p._id ? markers[index].active : markers[index].icon}
          zIndexOffset={highlighted === p._id ? 1000 : 0} eventHandlers={markers[index].events}>
          <Popup><strong>{p.title}</strong><br />{p.address}<br />{p.area} m² · {priceLabel(p)}<br />{STATUS_LABELS[p.status]}{onSelect && <><br /><button type="button" className="map-button" onClick={() => onSelect(p)}>Details</button></>}</Popup>
        </Marker>)}
      </>}
    </MapContainer>
    {tileError && <p className="map-warning" role="status">The map tiles are unavailable. Property markers remain visible.</p>}
  </div>;
}
