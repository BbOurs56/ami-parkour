"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Polyline,
  Marker,
  Popup,
  CircleMarker,
  Tooltip,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MeetingPointCandidate,
  MetroStation,
  Participant,
} from "@/types/metro";
import { MetroLineBadge } from "./MetroLineBadge";

interface MetroMapProps {
  participants: Participant[];
  stationsById: Map<string, MetroStation>;
  selectedCandidate: MeetingPointCandidate | null;
}

/**
 * Ajustement automatique du cadrage (fitBounds) pour englober tous les départs et la station d'arrivée
 */
function MapBoundsUpdater({
  coords,
}: {
  coords: [number, number][];
}) {
  const map = useMap();

  useEffect(() => {
    if (!coords || coords.length === 0) return;

    if (coords.length === 1) {
      map.setView(coords[0], 14, { animate: true });
      return;
    }

    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, {
      padding: [56, 56],
      maxZoom: 15,
      animate: true,
    });
  }, [map, coords]);

  return null;
}

/**
 * Crée un marqueur HTML personnalisé pour le départ d'un participant (à sa couleur)
 */
function createParticipantIcon(name: string, color: string, stationName: string) {
  const safeName = name.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeStation = stationName.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  return L.divIcon({
    className: "custom-participant-marker",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <div style="
          background:${color};
          color:#ffffff;
          font-family:system-ui,-apple-system,sans-serif;
          font-size:11px;
          font-weight:800;
          padding:3px 8px;
          border-radius:9999px;
          border:2px solid #ffffff;
          box-shadow:0 3px 10px rgba(15,23,42,0.28);
          white-space:nowrap;
          line-height:1.2;
        ">
          ${safeName} · <span style="font-weight:600;opacity:0.92;">${safeStation}</span>
        </div>
        <div style="
          width:14px;
          height:14px;
          margin-top:-3px;
          border-radius:9999px;
          background:${color};
          border:3px solid #ffffff;
          box-shadow:0 2px 6px rgba(15,23,42,0.35);
        "></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -28],
  });
}

/**
 * Crée un marqueur cible distinctif (#004fa3 et #4bc0ad) pour la station de rendez-vous
 */
function createMeetingPointIcon(stationName: string, avgMinutes: number) {
  const safeStation = stationName.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  return L.divIcon({
    className: "custom-meeting-marker",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);z-index:999;">
        <div style="
          background:#004fa3;
          color:#ffffff;
          font-family:system-ui,-apple-system,sans-serif;
          font-size:12px;
          font-weight:800;
          padding:5px 11px;
          border-radius:10px;
          border:2px solid #4bc0ad;
          box-shadow:0 6px 18px rgba(0,79,163,0.38);
          white-space:nowrap;
          display:flex;
          align-items:center;
          gap:6px;
        ">
          <span style="
            display:inline-block;
            width:8px;
            height:8px;
            border-radius:9999px;
            background:#4bc0ad;
          "></span>
          <span>RDV : ${safeStation}</span>
          <span style="
            background:#4bc0ad;
            color:#062c26;
            font-size:10px;
            font-weight:900;
            padding:1px 5px;
            border-radius:5px;
          ">~${Math.round(avgMinutes)} min</span>
        </div>
        <div style="
          position:relative;
          width:26px;
          height:26px;
          margin-top:-4px;
          border-radius:9999px;
          background:#004fa3;
          border:4px solid #4bc0ad;
          box-shadow:0 0 0 3px #ffffff, 0 4px 12px rgba(0,79,163,0.45);
          display:flex;
          align-items:center;
          justify-content:center;
        ">
          <div style="
            width:8px;
            height:8px;
            border-radius:9999px;
            background:#ffffff;
          "></div>
        </div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -40],
  });
}

const MAP_STYLES = {
  hot: {
    id: "hot",
    label: "Turquoise & Parcs",
    url: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/">HOT</a> hosted by <a href="https://openstreetmap.fr/">OSM France</a>',
  },
  osmfr: {
    id: "osmfr",
    label: "Paris Coloré",
    url: "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
    attribution:
      '&copy; OpenStreetMap France | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  esri: {
    id: "esri",
    label: "Atlas Urbain",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS",
  },
} as const;

type MapStyleKey = keyof typeof MAP_STYLES;

export default function MetroMap({
  participants,
  stationsById,
  selectedCandidate,
}: MetroMapProps) {
  const [mapStyle, setMapStyle] = useState<MapStyleKey>("hot");
  // Départs valides des participants
  const validParticipantDepartures = useMemo(() => {
    return participants
      .map((p) => {
        const st = stationsById.get(p.stationId);
        return st ? { participant: p, station: st } : null;
      })
      .filter(Boolean) as { participant: Participant; station: MetroStation }[];
  }, [participants, stationsById]);

  // Coordonnées pour fitBounds (départs + arrivée + points des tracés)
  const boundsCoords = useMemo(() => {
    const pts: [number, number][] = [];

    for (const item of validParticipantDepartures) {
      pts.push([item.station.lat, item.station.lon]);
    }

    if (selectedCandidate) {
      pts.push([selectedCandidate.station.lat, selectedCandidate.station.lon]);
      for (const j of selectedCandidate.journeys) {
        for (const coord of j.pathCoordinates) {
          pts.push(coord);
        }
      }
    }

    return pts;
  }, [validParticipantDepartures, selectedCandidate]);

  const showSchematicBadge = Boolean(
    selectedCandidate && selectedCandidate.hasSchematicGeometry
  );

  return (
    <div className="relative w-full h-full bg-slate-100 overflow-hidden">
      <MapContainer
        center={[48.8584, 2.3474]} // Châtelet (Centre de Paris)
        zoom={12}
        scrollWheelZoom={true}
        className="w-full h-full z-0"
        zoomControl={true}
      >
        {/* Fond de carte coloré hébergé par OpenStreetMap France / Esri (sans clé API) */}
        <TileLayer
          key={mapStyle}
          attribution={MAP_STYLES[mapStyle].attribution}
          url={MAP_STYLES[mapStyle].url}
          maxZoom={19}
        />

        <MapBoundsUpdater coords={boundsCoords} />

        {/* Tracés des itinéraires de chaque participant vers la station de rendez-vous sélectionnée */}
        {selectedCandidate &&
          selectedCandidate.journeys.map((journey) => {
            if (journey.pathCoordinates.length < 2) return null;

            return (
              <React.Fragment key={`route-${journey.participantId}`}>
                {/* Halo blanc sous le tracé pour garantir la lisibilité sur la carte et lors des superpositions */}
                <Polyline
                  positions={journey.pathCoordinates}
                  pathOptions={{
                    color: "#ffffff",
                    weight: 8,
                    opacity: 0.9,
                    lineCap: "round",
                    lineJoin: "round",
                  }}
                />
                {/* Tracé principal à la couleur du participant */}
                <Polyline
                  positions={journey.pathCoordinates}
                  pathOptions={{
                    color: journey.participantColor,
                    weight: 4.5,
                    opacity: 0.92,
                    lineCap: "round",
                    lineJoin: "round",
                    dashArray: journey.isExactGeometry ? undefined : "1, 0",
                  }}
                />

                {/* Points uniquement sur les emplacements exacts des stations traversées */}
                {(journey.intermediateStops || []).map((stop, idx) => (
                  <CircleMarker
                    key={`stop-${journey.participantId}-${idx}`}
                    center={stop.coord}
                    radius={4}
                    pathOptions={{
                      color: journey.participantColor,
                      weight: 2.5,
                      fillColor: "#ffffff",
                      fillOpacity: 1,
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -4]}>
                      <span className="font-semibold text-xs text-slate-800">
                        {stop.name}
                      </span>
                    </Tooltip>
                  </CircleMarker>
                ))}
              </React.Fragment>
            );
          })}

        {/* Marqueurs de départ de chaque participant */}
        {validParticipantDepartures.map(({ participant, station }) => (
          <Marker
            key={`marker-${participant.id}`}
            position={[station.lat, station.lon]}
            icon={createParticipantIcon(
              participant.name,
              participant.color,
              station.name
            )}
          >
            <Popup>
              <div className="p-1 space-y-1.5 min-w-[170px]">
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: participant.color }}
                  />
                  <span className="font-bold text-slate-900 text-sm">
                    {participant.name}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Départ :{" "}
                  <strong className="text-[#004fa3]">{station.name}</strong>
                </div>
                <div className="flex items-center flex-wrap gap-1 pt-0.5">
                  {station.lines.map((lineId) => (
                    <MetroLineBadge key={lineId} line={lineId} size="xs" />
                  ))}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Marqueur cible distinctif (#004fa3 & #4bc0ad) pour la station de rendez-vous */}
        {selectedCandidate && (
          <Marker
            position={[
              selectedCandidate.station.lat,
              selectedCandidate.station.lon,
            ]}
            icon={createMeetingPointIcon(
              selectedCandidate.station.name,
              selectedCandidate.averageDurationMinutes
            )}
          >
            <Popup>
              <div className="p-1 space-y-2 min-w-[200px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#4bc0ad] text-slate-950 text-[11px] font-extrabold">
                    Rendez-vous #{selectedCandidate.rank}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#004fa3]">
                    Écart : {selectedCandidate.maxSpreadMinutes} min
                  </span>
                </div>
                <div className="text-sm font-extrabold text-[#004fa3]">
                  {selectedCandidate.station.name}
                </div>
                <div className="flex items-center flex-wrap gap-1">
                  {selectedCandidate.station.lines.map((lineId) => (
                    <MetroLineBadge key={lineId} line={lineId} size="xs" />
                  ))}
                </div>
                <div className="text-xs text-slate-600 border-t border-slate-100 pt-1.5">
                  Temps moyen du groupe :{" "}
                  <strong className="font-mono text-slate-900">
                    {Math.round(selectedCandidate.averageDurationMinutes)} min
                  </strong>
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Sélecteur de style de carte colorée en bas à gauche */}
      <div className="pointer-events-auto absolute bottom-4 left-3 z-[400] hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-sm p-1 shadow-md">
        {(Object.keys(MAP_STYLES) as MapStyleKey[]).map((key) => {
          const active = mapStyle === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setMapStyle(key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                active
                  ? "bg-[#004fa3] text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#004fa3]"
              }`}
            >
              {MAP_STYLES[key].label}
            </button>
          );
        })}
      </div>

      {/* Légende flottante & badge discret « Tracé schématique » en haut à droite de la carte */}
      <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
        {showSchematicBadge && (
          <div
            title="Les stations intermédiaires sont reliées par polyligne sur le graphe du métro parisien."
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#004fa3]/20 bg-white/95 backdrop-blur-sm px-3 py-1 text-xs font-semibold text-[#004fa3] shadow-sm"
          >
            <span className="w-2 h-2 rounded-full bg-[#4bc0ad]" />
            <span>Tracé schématique</span>
          </div>
        )}

        {selectedCandidate && (
          <div className="pointer-events-auto hidden sm:flex flex-col gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-sm p-3 shadow-md max-w-[240px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#004fa3]">
                Station sélectionnée
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#eaf8f5] text-[#004fa3] font-mono text-[11px] font-bold">
                #{selectedCandidate.rank}
              </span>
            </div>
            <div className="text-sm font-extrabold text-slate-900 truncate">
              {selectedCandidate.station.name}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
              {selectedCandidate.journeys.map((j) => (
                <div
                  key={j.participantId}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-700 font-medium"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: j.participantColor }}
                  />
                  <span className="truncate max-w-[75px]">
                    {j.participantName}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {j.durationMinutes}&apos;
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
