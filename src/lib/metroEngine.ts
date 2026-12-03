import stationsData from "@/data/stations.json";
import { MetroLineId, METRO_LINE_ORDER } from "@/constants/metroLines";
import {
  CalculationMode,
  LineDisruption,
  MeetingPointCandidate,
  MetroStation,
  ParticipantJourney,
  RouteLeg,
} from "@/types/metro";

const STATIONS: MetroStation[] = stationsData as MetroStation[];
const STATION_BY_ID = new Map<string, MetroStation>(
  STATIONS.map((s) => [s.id, s])
);

// Cache en mémoire côté serveur pour limiter les appels PRIM et garantir < 3s
const journeyCache = new Map<
  string,
  {
    journey: Omit<
      ParticipantJourney,
      "participantId" | "participantName" | "participantColor"
    >;
    timestamp: number;
  }
>();
const CACHE_TTL_MS = 25 * 1000; // 25 secondes pour actualiser en continu l'attente du prochain métro
let cachedLineReports: {
  disruptions: Map<MetroLineId, LineDisruption>;
  source: "prim" | "simulated_fallback";
  timestamp: number;
} | null = null;

export function getAllStations(): MetroStation[] {
  return STATIONS;
}

export function getStationById(id: string): MetroStation | undefined {
  return STATION_BY_ID.get(id);
}

/**
 * Normalise un code de ligne Navitia/PRIM (ex: "3B" -> "3bis", "7B" -> "7bis", "14" -> "14")
 */
function normalizePrimLineCode(rawCode: string): MetroLineId | null {
  const cleaned = rawCode.trim().toLowerCase();
  if (cleaned === "3b" || cleaned === "3bis") return "3bis";
  if (cleaned === "7b" || cleaned === "7bis") return "7bis";
  if (METRO_LINE_ORDER.includes(cleaned as MetroLineId)) {
    return cleaned as MetroLineId;
  }
  return null;
}

/**
 * Convertit un horodatage Navitia "YYYYMMDDTHHmmss" en objet Date et en "HH:mm"
 */
function parseNavitiaDateTime(dt?: string): {
  secondsOfDay: number;
  formattedTime: string;
} | null {
  if (!dt || dt.length < 15) return null;
  const hours = Number(dt.slice(9, 11));
  const minutes = Number(dt.slice(11, 13));
  const seconds = Number(dt.slice(13, 15));
  if (Number.isNaN(hours) || Number.isNaN(minutes) || Number.isNaN(seconds)) {
    return null;
  }
  return {
    secondsOfDay: hours * 3600 + minutes * 60 + seconds,
    formattedTime: `${String(hours).padStart(2, "0")}h${String(minutes).padStart(2, "0")}`,
  };
}

/**
 * Estime l'attente du prochain métro en mode graphe local selon la ligne
 */
function getEstimatedWaitMinutes(line?: MetroLineId, stationId = ""): number {
  if (!line) return 2;
  const hash = stationId
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  if (line === "14" || line === "1" || line === "4") {
    return 2 + (hash % 2); // 2 à 3 min sur lignes automatiques
  }
  return 3 + (hash % 4); // 3 à 6 min sur les autres lignes
}

/**
 * Temps moyen entre deux stations consécutives selon la ligne (en minutes)
 * Lignes automatiques (14, 1, 4) plus rapides que les lignes historiques sinueuses.
 */
function getHopDurationMinutes(line: MetroLineId): number {
  switch (line) {
    case "14":
      return 1.25;
    case "1":
    case "4":
      return 1.45;
    case "3bis":
    case "7bis":
      return 1.4;
    default:
      return 1.65;
  }
}

const TRANSFER_PENALTY_MINUTES = 4.0;
const INITIAL_WAIT_MINUTES = 1.8;

interface DijkstraNodeState {
  stationId: string;
  line: MetroLineId | null;
  cost: number;
  prevKey: string | null;
}

/**
 * Calcul du plus court chemin réel sur le graphe topologique du métro parisien (Dijkstra multi-états)
 */
export function computeLocalGraphJourney(
  originId: string,
  destinationId: string
): Omit<
  ParticipantJourney,
  "participantId" | "participantName" | "participantColor"
> {
  const origin = STATION_BY_ID.get(originId);
  const destination = STATION_BY_ID.get(destinationId);

  if (!origin || !destination) {
    throw new Error(`Station introuvable: ${originId} -> ${destinationId}`);
  }

  if (origin.id === destination.id) {
    return {
      originStation: origin,
      destinationStation: destination,
      durationMinutes: 0,
      transfersCount: 0,
      linesUsed: [],
      legs: [],
      pathCoordinates: [[origin.lat, origin.lon]],
      intermediateStations: [origin.name],
      intermediateStops: [],
      isExactGeometry: false,
      source: "local_graph",
      nextTrainMinutes: null,
      nextTrainSeconds: null,
    };
  }

  const cacheKey = `local:${originId}:${destinationId}`;
  const cached = journeyCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.journey;
  }

  const dist = new Map<string, number>();
  const stateMap = new Map<string, DijkstraNodeState>();
  const visited = new Set<string>();
  const queue: { key: string; cost: number }[] = [];

  const startKey = `${origin.id}:START`;
  dist.set(startKey, 0);
  stateMap.set(startKey, {
    stationId: origin.id,
    line: null,
    cost: 0,
    prevKey: null,
  });
  queue.push({ key: startKey, cost: 0 });

  let bestEndKey: string | null = null;
  let bestEndCost = Infinity;

  while (queue.length > 0) {
    let minIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[minIdx].cost) {
        minIdx = i;
      }
    }
    const current = queue[minIdx];
    queue.splice(minIdx, 1);

    if (visited.has(current.key)) continue;
    visited.add(current.key);

    const state = stateMap.get(current.key)!;
    if (state.cost >= bestEndCost) continue;

    if (state.stationId === destination.id) {
      bestEndCost = state.cost;
      bestEndKey = current.key;
      break;
    }

    const station = STATION_BY_ID.get(state.stationId);
    if (!station) continue;

    for (const conn of station.connections) {
      const isTransfer = state.line !== null && state.line !== conn.line;
      const isInitialBoarding = state.line === null;
      const hopTime = getHopDurationMinutes(conn.line);
      const extraPenalty = isInitialBoarding
        ? INITIAL_WAIT_MINUTES
        : isTransfer
        ? TRANSFER_PENALTY_MINUTES
        : 0;

      const nextCost = state.cost + hopTime + extraPenalty;
      const nextKey = `${conn.stationId}:${conn.line}`;

      const knownCost = dist.get(nextKey) ?? Infinity;
      if (nextCost < knownCost) {
        dist.set(nextKey, nextCost);
        stateMap.set(nextKey, {
          stationId: conn.stationId,
          line: conn.line,
          cost: nextCost,
          prevKey: current.key,
        });
        queue.push({ key: nextKey, cost: nextCost });
      }
    }
  }

  if (!bestEndKey) {
    return {
      originStation: origin,
      destinationStation: destination,
      durationMinutes: 25,
      transfersCount: 1,
      linesUsed: [origin.lines[0] || "1"],
      legs: [],
      pathCoordinates: [
        [origin.lat, origin.lon],
        [destination.lat, destination.lon],
      ],
      intermediateStations: [origin.name, destination.name],
      intermediateStops: [],
      isExactGeometry: false,
      source: "local_graph",
      nextTrainMinutes: getEstimatedWaitMinutes(origin.lines[0], origin.id),
      nextTrainSeconds: getEstimatedWaitMinutes(origin.lines[0], origin.id) * 60,
    };
  }

  const steps: { station: MetroStation; line: MetroLineId | null }[] = [];
  let cursor: string | null = bestEndKey;
  while (cursor) {
    const st: DijkstraNodeState = stateMap.get(cursor)!;
    const stationObj = STATION_BY_ID.get(st.stationId)!;
    steps.unshift({ station: stationObj, line: st.line });
    cursor = st.prevKey;
  }

  const legs: RouteLeg[] = [];
  const linesUsed: MetroLineId[] = [];

  if (steps.length > 1) {
    let currentLine = steps[1].line!;
    let legStations: MetroStation[] = [steps[0].station, steps[1].station];

    for (let i = 2; i < steps.length; i++) {
      const step = steps[i];
      if (step.line === currentLine) {
        legStations.push(step.station);
      } else {
        const stopsCount = legStations.length - 1;
        legs.push({
          line: currentLine,
          fromStationId: legStations[0].id,
          fromStationName: legStations[0].name,
          toStationId: legStations[legStations.length - 1].id,
          toStationName: legStations[legStations.length - 1].name,
          durationMinutes: Math.max(
            1,
            Math.round(stopsCount * getHopDurationMinutes(currentLine))
          ),
          stopsCount,
          coordinates: legStations.map((s) => [s.lat, s.lon]),
          isExactGeoJson: false,
        });
        if (!linesUsed.includes(currentLine)) {
          linesUsed.push(currentLine);
        }
        currentLine = step.line!;
        legStations = [legStations[legStations.length - 1], step.station];
      }
    }

    const stopsCount = legStations.length - 1;
    legs.push({
      line: currentLine,
      fromStationId: legStations[0].id,
      fromStationName: legStations[0].name,
      toStationId: legStations[legStations.length - 1].id,
      toStationName: legStations[legStations.length - 1].name,
      durationMinutes: Math.max(
        1,
        Math.round(stopsCount * getHopDurationMinutes(currentLine))
      ),
      stopsCount,
      coordinates: legStations.map((s) => [s.lat, s.lon]),
      isExactGeoJson: false,
    });
    if (!linesUsed.includes(currentLine)) {
      linesUsed.push(currentLine);
    }
  }

  const pathCoordinates: [number, number][] = steps.map((s) => [
    s.station.lat,
    s.station.lon,
  ]);
  const intermediateStations = steps.map((s) => s.station.name);
  const intermediateStops = steps.slice(1, -1).map((s) => ({
    name: s.station.name,
    coord: [s.station.lat, s.station.lon] as [number, number],
  }));
  const transfersCount = Math.max(0, legs.length - 1);
  const durationMinutes = Math.max(2, Math.round(bestEndCost));

  const estWaitMin = getEstimatedWaitMinutes(linesUsed[0], origin.id);
  const result: Omit<
    ParticipantJourney,
    "participantId" | "participantName" | "participantColor"
  > = {
    originStation: origin,
    destinationStation: destination,
    durationMinutes,
    transfersCount,
    linesUsed,
    legs,
    pathCoordinates,
    intermediateStations,
    intermediateStops,
    isExactGeometry: false,
    source: "local_graph",
    nextTrainMinutes: estWaitMin,
    nextTrainSeconds: estWaitMin * 60,
  };

  journeyCache.set(cacheKey, { journey: result, timestamp: Date.now() });
  return result;
}

/**
 * Vérifie si la clé API PRIM est configurée et valide dans l'environnement
 */
export function isPrimApiConfigured(): boolean {
  const key = process.env.PRIM_API_KEY?.trim();
  return Boolean(
    key &&
      key.length > 8 &&
      key !== "votre_cle_api_prim_ici" &&
      !key.startsWith("YOUR_")
  );
}

/**
 * Appel à l'API PRIM Navitia (/journeys) avec extraction GeoJSON exacte et fallback transparent
 */
async function fetchPrimJourney(
  origin: MetroStation,
  destination: MetroStation
): Promise<Omit<
  ParticipantJourney,
  "participantId" | "participantName" | "participantColor"
> | null> {
  if (!isPrimApiConfigured()) return null;

  if (origin.id === destination.id) {
    return {
      ...computeLocalGraphJourney(origin.id, destination.id),
      isExactGeometry: true,
      source: "prim",
    };
  }

  const cacheKey = `prim:${origin.id}:${destination.id}`;
  const cached = journeyCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.journey;
  }

  const apiKey = process.env.PRIM_API_KEY!.trim();
  const baseUrl = (
    process.env.PRIM_API_BASE_URL?.trim() ||
    "https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia"
  ).replace(/\/$/, "");

  // Format Navitia: lon;lat — filtré sur le mode physique Métro uniquement
  const fromParam = `${origin.lon};${origin.lat}`;
  const toParam = `${destination.lon};${destination.lat}`;
  const url = `${baseUrl}/journeys?from=${encodeURIComponent(
    fromParam
  )}&to=${encodeURIComponent(
    toParam
  )}&allowed_id[]=physical_mode:Metro&count=1&max_nb_transfers=3`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2600);

    const res = await fetch(url, {
      headers: {
        apikey: apiKey,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    const bestJourney = data?.journeys?.[0];
    if (!bestJourney || !Array.isArray(bestJourney.sections)) {
      return null;
    }

    const legs: RouteLeg[] = [];
    const linesUsed: MetroLineId[] = [];
    const allCoords: [number, number][] = [];
    const intermediateStations: string[] = [origin.name];
    const allStopsFromSections: { name: string; coord: [number, number] }[] = [];
    let hasAllGeoJson = true;
    let ptDurationSeconds = 0;
    let firstPtDepartureRaw: string | undefined;
    let firstPtDirection: string | undefined;

    for (const section of bestJourney.sections) {
      if (section.type === "waiting" || section.type === "transfer") {
        ptDurationSeconds += section.duration || 0;
        continue;
      }

      if (section.type !== "public_transport") continue;

      if (!firstPtDepartureRaw && section.departure_date_time) {
        firstPtDepartureRaw = section.departure_date_time;
        firstPtDirection = section.display_informations?.direction;
      }

      ptDurationSeconds += section.duration || 0;

      const rawCode =
        section.display_informations?.code ||
        section.display_informations?.label ||
        "";
      const normalizedLine = normalizePrimLineCode(rawCode);
      if (!normalizedLine) {
        continue;
      }

      const fromName =
        section.from?.stop_point?.name || section.from?.name || origin.name;
      const toName =
        section.to?.stop_point?.name || section.to?.name || destination.name;
      intermediateStations.push(toName);

      // Extraction de la géométrie exacte GeoJSON retournée par Navitia (coordinates: [lon, lat][])
      let legCoords: [number, number][] = [];
      let isExactGeoJson = false;
      if (
        section.geojson?.coordinates &&
        Array.isArray(section.geojson.coordinates) &&
        section.geojson.coordinates.length >= 2
      ) {
        legCoords = section.geojson.coordinates.map(
          (pair: [number, number]) => [pair[1], pair[0]] as [number, number]
        );
        isExactGeoJson = true;
      } else {
        hasAllGeoJson = false;
      }

      const stopDateTimes = section.stop_date_times || [];
      for (let idx = 0; idx < stopDateTimes.length; idx++) {
        const sdt = stopDateTimes[idx];
        const lat = Number(sdt?.stop_point?.coord?.lat);
        const lon = Number(sdt?.stop_point?.coord?.lon);
        const stopName: string = sdt?.stop_point?.name || "";
        if (!Number.isNaN(lat) && !Number.isNaN(lon) && stopName) {
          // Éviter de dupliquer une station de correspondance entre 2 sections consécutives
          if (
            allStopsFromSections.length === 0 ||
            allStopsFromSections[allStopsFromSections.length - 1].name !==
              stopName
          ) {
            allStopsFromSections.push({
              name: stopName,
              coord: [lat, lon],
            });
          }
        }
      }
      const stopsCount = Math.max(1, stopDateTimes.length - 1);
      const secDurationMin = Math.max(
        1,
        Math.round((section.duration || 120) / 60)
      );

      legs.push({
        line: normalizedLine,
        fromStationId: origin.id,
        fromStationName: fromName,
        toStationId: destination.id,
        toStationName: toName,
        durationMinutes: secDurationMin,
        stopsCount,
        coordinates: legCoords,
        isExactGeoJson,
      });

      if (!linesUsed.includes(normalizedLine)) {
        linesUsed.push(normalizedLine);
      }

      for (const pt of legCoords) {
        allCoords.push(pt);
      }
    }

    if (legs.length === 0) {
      return null;
    }

    const fallbackLocal = computeLocalGraphJourney(origin.id, destination.id);
    const finalCoords =
      allCoords.length >= 2 ? allCoords : fallbackLocal.pathCoordinates;
    const isExactGeometry = hasAllGeoJson && allCoords.length >= 2;

    // Temps total réel de station à station en minutes (en soustrayant l'accès voirie initial/final de ~2 min)
    const rawTotalSeconds = bestJourney.duration || ptDurationSeconds || 600;
    const stationToStationSeconds = Math.max(
      ptDurationSeconds,
      rawTotalSeconds - 150
    );

    // Calcul du temps d'attente réel avant le prochain métro à la station de départ
    const currentParsed = parseNavitiaDateTime(data?.context?.current_datetime);
    const depParsed = parseNavitiaDateTime(firstPtDepartureRaw);
    let nextTrainMinutes = getEstimatedWaitMinutes(linesUsed[0], origin.id);
    let nextTrainSeconds = nextTrainMinutes * 60;

    if (currentParsed && depParsed) {
      let diffSeconds = depParsed.secondsOfDay - currentParsed.secondsOfDay;
      if (diffSeconds < 0) diffSeconds += 24 * 3600;
      // Soustraire la marche d'accès initiale simulée par Navitia pour obtenir le délai réel à quai
      const firstSection = bestJourney.sections[0];
      const initialWalkSeconds =
        firstSection?.type === "street_network"
          ? Math.min(150, firstSection.duration || 0)
          : 0;
      const platformWaitSeconds = Math.max(
        40,
        Math.min(900, diffSeconds - initialWalkSeconds)
      );
      nextTrainSeconds = platformWaitSeconds;
      nextTrainMinutes = Math.min(
        15,
        Math.max(1, Math.ceil(platformWaitSeconds / 60))
      );
    }

    const intermediateStops =
      allStopsFromSections.length > 2
        ? allStopsFromSections.slice(1, -1)
        : fallbackLocal.intermediateStops;

    const parsedJourney: Omit<
      ParticipantJourney,
      "participantId" | "participantName" | "participantColor"
    > = {
      originStation: origin,
      destinationStation: destination,
      durationMinutes: Math.max(2, Math.round(stationToStationSeconds / 60)),
      transfersCount: Math.max(0, legs.length - 1),
      linesUsed,
      legs: isExactGeometry ? legs : fallbackLocal.legs,
      pathCoordinates: finalCoords,
      intermediateStations,
      intermediateStops,
      isExactGeometry,
      source: "prim",
      nextTrainMinutes,
      nextTrainSeconds,
      nextTrainDepartureTime: depParsed?.formattedTime,
      nextTrainDirection: firstPtDirection,
    };

    journeyCache.set(cacheKey, {
      journey: parsedJourney,
      timestamp: Date.now(),
    });
    return parsedJourney;
  } catch {
    return null;
  }
}

/**
 * Récupération de l'Info Trafic via PRIM (/line_reports/physical_modes/physical_mode:Metro/line_reports)
 * ou bulletin d'information trafic réaliste en mode fallback local.
 */
export async function getMetroLineReports(): Promise<{
  disruptions: Map<MetroLineId, LineDisruption>;
  source: "prim" | "simulated_fallback";
}> {
  if (
    cachedLineReports &&
    Date.now() - cachedLineReports.timestamp < 5 * 60 * 1000
  ) {
    return {
      disruptions: cachedLineReports.disruptions,
      source: cachedLineReports.source,
    };
  }

  const disruptions = new Map<MetroLineId, LineDisruption>();

  if (isPrimApiConfigured()) {
    const apiKey = process.env.PRIM_API_KEY!.trim();
    const baseUrl = (
      process.env.PRIM_API_BASE_URL?.trim() ||
      "https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia"
    ).replace(/\/$/, "");
    const url = `${baseUrl}/line_reports/physical_modes/physical_mode:Metro/line_reports?count=30`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2400);
      const res = await fetch(url, {
        headers: {
          apikey: apiKey,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        const reports = data?.line_reports || [];
        const allDisruptions = data?.disruptions || [];

        for (const report of reports) {
          const rawCode = report?.line?.code || "";
          const lineCode = normalizePrimLineCode(rawCode);
          const lineId = report?.line?.id;
          if (!lineCode || !lineId) continue;

          // Trouver les perturbations (actives, travaux programmés ou incidents récents) qui impactent cette ligne
          const exactLineDisruptions = allDisruptions
            .filter(
              (d: {
                impacted_objects?: {
                  pt_object?: { id?: string; embedded_type?: string };
                }[];
              }) =>
                Array.isArray(d.impacted_objects) &&
                d.impacted_objects.some(
                  (io) =>
                    io.pt_object?.id === lineId &&
                    io.pt_object?.embedded_type === "line"
                )
            )
            .sort((a: { status?: string }, b: { status?: string }) => {
              const rank = (s?: string) =>
                s === "active" ? 0 : s === "future" ? 1 : 2;
              return rank(a.status) - rank(b.status);
            });

          if (exactLineDisruptions.length > 0) {
            const topDisruption = exactLineDisruptions[0];
            const rawText: string =
              topDisruption?.messages?.[0]?.text ||
              "Perturbation signalée sur la ligne.";
            const cleanText = rawText
              .replace(/<[^>]*>/g, " ")
              .replace(/\s+/g, " ")
              .trim();

            const effect = topDisruption?.severity?.effect || "";
            const severity: LineDisruption["severity"] =
              effect === "NO_SERVICE"
                ? "perturbation"
                : cleanText.toLowerCase().includes("travaux")
                ? "travaux"
                : "ralentissement";

            disruptions.set(lineCode, {
              line: lineCode,
              severity,
              title:
                topDisruption?.severity?.name === "bloquante"
                  ? `Ligne ${lineCode} — Trafic interrompu / Travaux`
                  : `Ligne ${lineCode} — Trafic perturbé`,
              message: cleanText,
              updatedAt: new Date().toISOString(),
            });
          }
        }

        cachedLineReports = {
          disruptions,
          source: "prim",
          timestamp: Date.now(),
        };
        return { disruptions, source: "prim" };
      }
    } catch {
      // Bascule transparente sur le fallback local
    }
  }

  const fallbackAlerts: LineDisruption[] = [
    {
      line: "8",
      severity: "ralentissement",
      title: "Ligne 8 — Trafic ralenti",
      message:
        "Intervalle allongé de 3 min entre République et Reuilly – Diderot (régulation d'exploitation).",
      updatedAt: new Date().toISOString(),
    },
    {
      line: "12",
      severity: "travaux",
      title: "Ligne 12 — Modernisation du réseau",
      message:
        "Travaux de modernisation en soirée à partir de 22h30 sur l'axe Concorde – Montparnasse.",
      updatedAt: new Date().toISOString(),
    },
  ];

  for (const alert of fallbackAlerts) {
    disruptions.set(alert.line, alert);
  }

  cachedLineReports = {
    disruptions,
    source: "simulated_fallback",
    timestamp: Date.now(),
  };

  return { disruptions, source: "simulated_fallback" };
}

/**
 * Calcul du score d'une station candidate selon le mode choisi :
 * - "equitable" : Minimise l'écart max (avec tolérance configurable de 2 à 15 min) tout en pénalisant les trajets longs
 * - "fastest" : Minimise le temps de trajet cumulé total du groupe
 */
export function computeCandidateScore(
  durations: number[],
  mode: CalculationMode,
  toleranceMinutes: number,
  isHub: boolean
): {
  averageDurationMinutes: number;
  totalDurationMinutes: number;
  maxSpreadMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  withinTolerance: boolean;
  score: number;
} {
  const totalDurationMinutes = durations.reduce((acc, d) => acc + d, 0);
  const averageDurationMinutes = Number(
    (totalDurationMinutes / durations.length).toFixed(1)
  );
  const minDurationMinutes = Math.min(...durations);
  const maxDurationMinutes = Math.max(...durations);
  const maxSpreadMinutes = maxDurationMinutes - minDurationMinutes;
  const withinTolerance = maxSpreadMinutes <= toleranceMinutes;

  const hubBonus = isHub ? -0.35 : 0;

  const zeroTripImbalancePenalty =
    minDurationMinutes === 0 && maxDurationMinutes > toleranceMinutes
      ? 6
      : 0;

  if (mode === "fastest") {
    const score =
      totalDurationMinutes +
      maxSpreadMinutes * 0.08 +
      zeroTripImbalancePenalty * 0.4 +
      hubBonus;
    return {
      averageDurationMinutes,
      totalDurationMinutes,
      maxSpreadMinutes,
      minDurationMinutes,
      maxDurationMinutes,
      withinTolerance,
      score: Number(score.toFixed(2)),
    };
  }

  const excessSpread = Math.max(0, maxSpreadMinutes - toleranceMinutes);
  const longTripPenalty = Math.max(0, maxDurationMinutes - 22) * 0.85;

  const score =
    averageDurationMinutes * 1.15 +
    maxSpreadMinutes * 1.65 +
    excessSpread * excessSpread * 1.85 +
    longTripPenalty +
    zeroTripImbalancePenalty +
    hubBonus;

  return {
    averageDurationMinutes,
    totalDurationMinutes,
    maxSpreadMinutes,
    minDurationMinutes,
    maxDurationMinutes,
    withinTolerance,
    score: Number(score.toFixed(2)),
  };
}

/**
 * Algorithme principal de recherche du Top 3 des stations de rendez-vous :
 * 1. Présélection intelligente sur le graphe réel complet (320 stations)
 * 2. Si PRIM_API_KEY est présente, enrichissement parallèle via Navitia (/journeys + geojson) avec cache
 * 3. Classement final et association des alertes Info Trafic temps réel par ligne empruntée
 */
export async function findBestMeetingStations(
  participants: {
    id: string;
    name: string;
    stationId: string;
    color: string;
  }[],
  mode: CalculationMode,
  toleranceMinutes: number
): Promise<{
  topCandidates: MeetingPointCandidate[];
  dataSource: "prim" | "fallback_local";
  primConfigured: boolean;
  candidatesEvaluatedCount: number;
  lineReportsSource: "prim" | "simulated_fallback";
}> {
  const validParticipants = participants.filter((p) =>
    STATION_BY_ID.has(p.stationId)
  );
  if (validParticipants.length < 2) {
    throw new Error(
      "Veuillez sélectionner au moins 2 participants avec une station valide."
    );
  }

  // Étape 1 : Évaluation rapide de l'ensemble du réseau sur le graphe topologique réel
  const preselected: {
    station: MetroStation;
    localJourneys: ParticipantJourney[];
    metrics: ReturnType<typeof computeCandidateScore>;
  }[] = [];

  for (const candidateStation of STATIONS) {
    const localJourneys: ParticipantJourney[] = validParticipants.map((p) => {
      const base = computeLocalGraphJourney(p.stationId, candidateStation.id);
      return {
        ...base,
        participantId: p.id,
        participantName: p.name,
        participantColor: p.color,
      };
    });

    const durations = localJourneys.map((j) => j.durationMinutes);
    const metrics = computeCandidateScore(
      durations,
      mode,
      toleranceMinutes,
      candidateStation.isHub
    );

    preselected.push({
      station: candidateStation,
      localJourneys,
      metrics,
    });
  }

  // Présélection des 4 meilleures candidates pour limiter le nombre d'appels PRIM et garantir < 3s
  preselected.sort((a, b) => a.metrics.score - b.metrics.score);
  const shortlist = preselected.slice(0, 4);

  const primConfigured = isPrimApiConfigured();
  let usedPrimAtLeastOnce = false;

  const [{ disruptions, source: lineReportsSource }, enrichedCandidates] =
    await Promise.all([
      getMetroLineReports(),
      Promise.all(
        shortlist.map(async (item) => {
          if (!primConfigured) {
            return {
              station: item.station,
              journeys: item.localJourneys,
              metrics: item.metrics,
            };
          }

          const journeys: ParticipantJourney[] = await Promise.all(
            validParticipants.map(async (p, idx) => {
              const origin = STATION_BY_ID.get(p.stationId)!;
              const primJourney = await fetchPrimJourney(origin, item.station);
              if (primJourney) {
                usedPrimAtLeastOnce = true;
                return {
                  ...primJourney,
                  participantId: p.id,
                  participantName: p.name,
                  participantColor: p.color,
                };
              }
              return item.localJourneys[idx];
            })
          );

          const durations = journeys.map((j) => j.durationMinutes);
          const metrics = computeCandidateScore(
            durations,
            mode,
            toleranceMinutes,
            item.station.isHub
          );

          return {
            station: item.station,
            journeys,
            metrics,
          };
        })
      ),
    ]);

  enrichedCandidates.sort((a, b) => a.metrics.score - b.metrics.score);

  const top3 = enrichedCandidates.slice(0, 3).map((item, idx) => {
    const usedLinesSet = new Set<MetroLineId>();
    for (const j of item.journeys) {
      for (const l of j.linesUsed) {
        usedLinesSet.add(l);
      }
    }

    const candidateDisruptions: LineDisruption[] = [];
    for (const lineId of Array.from(usedLinesSet)) {
      const d = disruptions.get(lineId);
      if (d) {
        candidateDisruptions.push(d);
      }
    }

    const hasSchematicGeometry = item.journeys.some((j) => !j.isExactGeometry);

    return {
      rank: idx + 1,
      station: item.station,
      averageDurationMinutes: item.metrics.averageDurationMinutes,
      totalDurationMinutes: item.metrics.totalDurationMinutes,
      maxSpreadMinutes: item.metrics.maxSpreadMinutes,
      minDurationMinutes: item.metrics.minDurationMinutes,
      maxDurationMinutes: item.metrics.maxDurationMinutes,
      score: item.metrics.score,
      withinTolerance: item.metrics.withinTolerance,
      journeys: item.journeys,
      disruptions: candidateDisruptions,
      hasSchematicGeometry,
    };
  });

  return {
    topCandidates: top3,
    dataSource: usedPrimAtLeastOnce ? "prim" : "fallback_local",
    primConfigured,
    candidatesEvaluatedCount: STATIONS.length,
    lineReportsSource,
  };
}
