import { MetroLineId } from "@/constants/metroLines";

export interface StationConnection {
  stationId: string;
  line: MetroLineId;
}

export interface MetroStation {
  id: string;
  name: string;
  lat: number;
  lon: number;
  lines: MetroLineId[];
  connections: StationConnection[];
  isHub: boolean;
}

export interface Participant {
  id: string;
  name: string;
  stationId: string;
  stationName: string;
  color: string;
  softBg: string;
  border: string;
}

export type CalculationMode = "equitable" | "fastest";

export interface RouteLeg {
  line: MetroLineId;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  durationMinutes: number;
  stopsCount: number;
  coordinates: [number, number][]; // [lat, lon][]
  isExactGeoJson: boolean;
}

export interface ParticipantJourney {
  participantId: string;
  participantName: string;
  participantColor: string;
  originStation: MetroStation;
  destinationStation: MetroStation;
  durationMinutes: number;
  transfersCount: number;
  linesUsed: MetroLineId[];
  legs: RouteLeg[];
  pathCoordinates: [number, number][]; // [lat, lon][]
  intermediateStations: string[];
  intermediateStops: { name: string; coord: [number, number] }[];
  isExactGeometry: boolean;
  source: "prim" | "local_graph";
  nextTrainMinutes: number | null;
  nextTrainSeconds?: number | null;
  nextTrainDepartureTime?: string;
  nextTrainDirection?: string;
}

export interface LineDisruption {
  line: MetroLineId;
  severity: "perturbation" | "travaux" | "ralentissement";
  title: string;
  message: string;
  updatedAt: string;
}

export interface MeetingPointCandidate {
  rank: number;
  station: MetroStation;
  averageDurationMinutes: number;
  totalDurationMinutes: number;
  maxSpreadMinutes: number; // Écart max (max - min)
  minDurationMinutes: number;
  maxDurationMinutes: number;
  score: number;
  withinTolerance: boolean;
  journeys: ParticipantJourney[];
  disruptions: LineDisruption[];
  hasSchematicGeometry: boolean;
}

export interface CalculationRequest {
  participants: {
    id: string;
    name: string;
    stationId: string;
    color: string;
  }[];
  mode: CalculationMode;
  toleranceMinutes: number;
}

export interface CalculationResponse {
  topCandidates: MeetingPointCandidate[];
  mode: CalculationMode;
  toleranceMinutes: number;
  dataSource: "prim" | "fallback_local";
  primConfigured: boolean;
  computedAt: string;
  computationTimeMs: number;
  candidatesEvaluatedCount: number;
  lineReportsSource: "prim" | "simulated_fallback";
}
