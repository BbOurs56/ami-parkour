"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import stationsData from "@/data/stations.json";
import { PARTICIPANT_COLORS } from "@/constants/metroLines";
import {
  CalculationMode,
  CalculationResponse,
  MetroStation,
  Participant,
} from "@/types/metro";
import { StationAutocomplete } from "./StationAutocomplete";
import { ResultCard } from "./ResultCard";
import {
  Plus,
  Trash2,
  Sparkles,
  Scale,
  Zap,
  Compass,
  SlidersHorizontal,
  Users,
  RotateCcw,
  ChevronUp,
  ChevronDown,
} from "lucide-react";

// Chargement dynamique de Leaflet côté client uniquement
const MetroMap = dynamic(() => import("./MetroMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 gap-2">
      <div className="w-8 h-8 rounded-full border-3 border-[#004fa3] border-t-[#4bc0ad] animate-spin" />
      <span className="text-xs font-semibold text-[#004fa3]">
        Chargement du plan du réseau parisien…
      </span>
    </div>
  ),
});

const ALL_STATIONS = stationsData as MetroStation[];

function createParticipant(
  index: number,
  name?: string,
  stationId = "",
  stationName = ""
): Participant {
  const palette = PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length];
  return {
    id: `p-${index + 1}-${Math.random().toString(36).slice(2, 7)}`,
    name: name ?? `Personne ${index + 1}`,
    stationId,
    stationName,
    color: palette.hex,
    softBg: palette.softBg,
    border: palette.border,
  };
}

export function AMiCheminApp() {
  const stationsById = useMemo(
    () => new Map<string, MetroStation>(ALL_STATIONS.map((s) => [s.id, s])),
    []
  );

  // État des participants (2 par défaut au démarrage)
  const [participants, setParticipants] = useState<Participant[]>(() => [
    createParticipant(0, "Personne 1", "bastille", "Bastille"),
    createParticipant(
      1,
      "Personne 2",
      "montparnasse-bienvenue",
      "Montparnasse – Bienvenüe"
    ),
  ]);

  // Mode de calcul : "equitable" (par défaut) ou "fastest"
  const [mode, setMode] = useState<CalculationMode>("equitable");
  // Tolérance d'écart (2 à 15 min, 5 min par défaut)
  const [toleranceMinutes, setToleranceMinutes] = useState<number>(5);

  // Résultats du calcul Top 3
  const [result, setResult] = useState<CalculationResponse | null>(null);
  const [selectedRank, setSelectedRank] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Tiroir mobile : hauteur étendue ou réduite pour voir la carte
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState<boolean>(true);

  const validParticipantsCount = useMemo(
    () => participants.filter((p) => stationsById.has(p.stationId)).length,
    [participants, stationsById]
  );

  const executeCalculation = useCallback(
    async (
      currentParticipants: Participant[],
      currentMode: CalculationMode,
      currentTolerance: number,
      silent = false
    ) => {
      const valid = currentParticipants.filter((p) =>
        stationsById.has(p.stationId)
      );
      if (valid.length < 2) {
        if (!silent) {
          setErrorMessage(
            "Sélectionnez une station de départ pour au moins 2 participants."
          );
        }
        return;
      }

      if (!silent) {
        setIsLoading(true);
        setErrorMessage(null);
      }

      try {
        const res = await fetch("/api/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participants: valid.map((p) => ({
              id: p.id,
              name: p.name.trim() || "Participant",
              stationId: p.stationId,
              color: p.color,
            })),
            mode: currentMode,
            toleranceMinutes: currentTolerance,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Erreur lors du calcul.");
        }

        setResult(data as CalculationResponse);
        if (!silent) {
          setSelectedRank(1); // La proposition #1 est sélectionnée par défaut lors d'un nouveau calcul
        }
      } catch (err: unknown) {
        if (!silent) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Impossible de calculer le point de rendez-vous."
          );
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [stationsById]
  );

  // Calcul initial au chargement pour offrir une expérience immédiate
  useEffect(() => {
    executeCalculation(participants, mode, toleranceMinutes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rafraîchissement silencieux en arrière-plan toutes les 45s pour synchroniser les prochains passages PRIM
  useEffect(() => {
    if (validParticipantsCount < 2) return;
    const refreshTimer = setInterval(() => {
      executeCalculation(participants, mode, toleranceMinutes, true);
    }, 45000);
    return () => clearInterval(refreshTimer);
  }, [
    participants,
    mode,
    toleranceMinutes,
    validParticipantsCount,
    executeCalculation,
  ]);

  // Ajouter un participant (maximum 8)
  const handleAddParticipant = () => {
    if (participants.length >= 8) return;
    const nextIdx = participants.length;
    setParticipants((prev) => [
      ...prev,
      createParticipant(nextIdx, `Personne ${nextIdx + 1}`),
    ]);
  };

  // Supprimer un participant (minimum 2)
  const handleRemoveParticipant = (id: string) => {
    if (participants.length <= 2) return;
    const updated = participants
      .filter((p) => p.id !== id)
      .map((p, idx) => {
        const palette = PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length];
        return {
          ...p,
          color: palette.hex,
          softBg: palette.softBg,
          border: palette.border,
        };
      });
    setParticipants(updated);
    if (updated.filter((p) => stationsById.has(p.stationId)).length >= 2) {
      executeCalculation(updated, mode, toleranceMinutes);
    }
  };

  // Modifier le prénom d'un participant
  const handleNameChange = (id: string, newName: string) => {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name: newName } : p))
    );
  };

  // Sélectionner la station de départ d'un participant
  const handleStationSelect = (id: string, station: MetroStation | null) => {
    const updated = participants.map((p) =>
      p.id === id
        ? {
            ...p,
            stationId: station ? station.id : "",
            stationName: station ? station.name : "",
          }
        : p
    );
    setParticipants(updated);

    // Si tous les participants renseignés (>= 2) ont une station, recalculer automatiquement
    const valid = updated.filter((p) => stationsById.has(p.stationId));
    if (station && valid.length >= 2) {
      executeCalculation(updated, mode, toleranceMinutes);
    }
  };

  // Bouton d'action secondaire : « Tester avec un exemple » (Bastille, République, Montparnasse)
  const handleLoadExample = () => {
    const exampleParticipants: Participant[] = [
      createParticipant(0, "Camille", "bastille", "Bastille"),
      createParticipant(1, "Lucas", "republique", "République"),
      createParticipant(
        2,
        "Inès",
        "montparnasse-bienvenue",
        "Montparnasse – Bienvenüe"
      ),
    ];
    setParticipants(exampleParticipants);
    setMode("equitable");
    setToleranceMinutes(5);
    executeCalculation(exampleParticipants, "equitable", 5);
  };

  // Réinitialiser le formulaire
  const handleReset = () => {
    const resetList = [
      createParticipant(0, "Personne 1", "", ""),
      createParticipant(1, "Personne 2", "", ""),
    ];
    setParticipants(resetList);
    setResult(null);
    setErrorMessage(null);
  };

  // Changement de mode ("equitable" / "fastest")
  const handleModeChange = (newMode: CalculationMode) => {
    setMode(newMode);
    if (validParticipantsCount >= 2) {
      executeCalculation(participants, newMode, toleranceMinutes);
    }
  };

  // Changement du curseur de tolérance (2 à 15 min)
  const handleToleranceChange = (newTolerance: number) => {
    setToleranceMinutes(newTolerance);
    if (validParticipantsCount >= 2 && mode === "equitable") {
      executeCalculation(participants, mode, newTolerance);
    }
  };

  const selectedCandidate = useMemo(() => {
    if (!result || result.topCandidates.length === 0) return null;
    return (
      result.topCandidates.find((c) => c.rank === selectedRank) ||
      result.topCandidates[0]
    );
  }, [result, selectedRank]);

  return (
    <div className="flex flex-col lg:flex-row h-screen w-screen overflow-hidden bg-white text-slate-900">
      {/* =====================================================================
          MOBILE : Carte interactive en haut (42vh ou 62vh selon l'état du tiroir)
          DESKTOP : Carte plein écran à droite (60% de la largeur, order-2)
      ===================================================================== */}
      <main
        aria-label="Carte interactive du réseau Métro de Paris"
        className={`w-full lg:w-[60%] lg:h-full lg:order-2 relative shrink-0 transition-all duration-300 ${
          mobileSheetExpanded ? "h-[38vh]" : "h-[64vh]"
        }`}
      >
        <MetroMap
          participants={participants}
          stationsById={stationsById}
          selectedCandidate={selectedCandidate}
        />

        {/* Bouton bascule carte/tiroir sur mobile uniquement */}
        <button
          type="button"
          onClick={() => setMobileSheetExpanded((prev) => !prev)}
          className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-[450] inline-flex items-center gap-1.5 rounded-full bg-[#004fa3] text-white px-3.5 py-1.5 text-xs font-bold shadow-md border border-[#4bc0ad]"
        >
          {mobileSheetExpanded ? (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-[#4bc0ad]" />
              <span>Agrandir la carte</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-[#4bc0ad]" />
              <span>Voir la configuration & résultats</span>
            </>
          )}
        </button>
      </main>

      {/* =====================================================================
          DESKTOP : Panneau latéral gauche (40%) sur fond #ffffff
          MOBILE : Tiroir scrollable ergonomique en bas
      ===================================================================== */}
      <aside
        aria-label="Configuration des participants et résultats"
        className={`w-full lg:w-[40%] lg:h-full lg:order-1 flex flex-col bg-[#ffffff] border-t lg:border-t-0 lg:border-r border-slate-200 z-10 overflow-hidden ${
          mobileSheetExpanded ? "h-[62vh]" : "h-[36vh]"
        }`}
      >
        {/* En-tête de l'application (#004fa3 & #4bc0ad) */}
        <header className="shrink-0 bg-[#004fa3] text-white px-5 py-4 border-b-4 border-[#4bc0ad]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center shadow-sm shrink-0">
                <img
                  src="/logo.png"
                  alt="Logo ami-parkour"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-extrabold tracking-tight leading-none">
                    ami-parkour
                  </h1>
                  <span className="px-2 py-0.5 rounded-full bg-white/15 text-[#4bc0ad] text-[10px] font-bold uppercase tracking-wider">
                    Métro Paris
                  </span>
                </div>
                <p className="text-xs text-blue-100 mt-1">
                  Trouvez la station idéale pour réunir de 2 à 8 personnes
                </p>
              </div>
            </div>

            {/* Action secondaire : Démarrage rapide « Tester avec un exemple » */}
            <button
              type="button"
              onClick={handleLoadExample}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:bg-white/25 border border-[#4bc0ad]/60 px-3 py-1.5 text-xs font-bold text-white transition-colors shrink-0 focus:outline-none focus:ring-2 focus:ring-[#4bc0ad]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#4bc0ad]" />
              <span>Tester avec un exemple</span>
            </button>
          </div>
        </header>

        {/* Contenu scrollable du panneau (Formulaire + Mode + Top 3 Résultats) */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* SECTION 1 : Gestion des participants (2 à 8 personnes) */}
          <section aria-labelledby="participants-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#004fa3]" />
                <h2
                  id="participants-heading"
                  className="text-sm font-extrabold uppercase tracking-wider text-[#004fa3]"
                >
                  1. Participants ({participants.length}/8)
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Réinitialiser les stations"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#004fa3] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Vider</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {participants.map((participant, idx) => (
                <div
                  key={participant.id}
                  style={{
                    borderLeftColor: participant.color,
                  }}
                  className="rounded-xl border border-slate-200 border-l-4 bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-all hover:border-slate-300"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: participant.color }}
                        aria-hidden="true"
                      />
                      <label
                        htmlFor={`name-${participant.id}`}
                        className="sr-only"
                      >
                        Prénom du participant {idx + 1}
                      </label>
                      <input
                        id={`name-${participant.id}`}
                        type="text"
                        value={participant.name}
                        onChange={(e) =>
                          handleNameChange(participant.id, e.target.value)
                        }
                        onBlur={() => {
                          if (validParticipantsCount >= 2) {
                            executeCalculation(
                              participants,
                              mode,
                              toleranceMinutes
                            );
                          }
                        }}
                        placeholder={`Personne ${idx + 1}`}
                        maxLength={24}
                        className="w-full max-w-[180px] text-xs font-bold text-slate-900 bg-slate-50 hover:bg-slate-100 focus:bg-white px-2 py-1 rounded border border-transparent focus:border-[#004fa3] focus:outline-none transition-colors"
                      />
                    </div>

                    {participants.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveParticipant(participant.id)}
                        aria-label={`Supprimer ${participant.name}`}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <StationAutocomplete
                    inputId={`station-${participant.id}`}
                    stations={ALL_STATIONS}
                    selectedStationId={participant.stationId}
                    onSelect={(st) => handleStationSelect(participant.id, st)}
                    participantColor={participant.color}
                    placeholder="Station de départ (ex : Bastille, Nation, Odéon…)"
                  />
                </div>
              ))}
            </div>

            {/* Bouton Ajouter un participant (jusqu'à 8 personnes) */}
            {participants.length < 8 && (
              <button
                type="button"
                onClick={handleAddParticipant}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#004fa3]/35 bg-[#edf4fc]/40 hover:bg-[#edf4fc] py-2.5 text-xs font-bold text-[#004fa3] transition-colors focus:outline-none focus:ring-2 focus:ring-[#004fa3]"
              >
                <Plus className="w-4 h-4 text-[#4bc0ad]" />
                <span>
                  Ajouter un participant ({8 - participants.length} restant
                  {8 - participants.length > 1 ? "s" : ""})
                </span>
              </button>
            )}
          </section>

          {/* SECTION 2 : Mode de calcul & Curseur de tolérance d'équité */}
          <section
            aria-labelledby="mode-heading"
            className="space-y-3 pt-2 border-t border-slate-100"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#004fa3]" />
              <h2
                id="mode-heading"
                className="text-sm font-extrabold uppercase tracking-wider text-[#004fa3]"
              >
                2. Critère d&apos;optimisation
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Mode 1 : Le plus équitable */}
              <button
                type="button"
                aria-pressed={mode === "equitable"}
                onClick={() => handleModeChange("equitable")}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#004fa3] ${
                  mode === "equitable"
                    ? "border-[#004fa3] bg-[#edf4fc] ring-1 ring-[#004fa3]"
                    : "border-slate-200 bg-white hover:border-[#4bc0ad]"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Scale
                    className={`w-4 h-4 ${
                      mode === "equitable"
                        ? "text-[#004fa3]"
                        : "text-slate-400"
                    }`}
                  />
                  <span
                    className={`text-xs font-extrabold ${
                      mode === "equitable"
                        ? "text-[#004fa3]"
                        : "text-slate-800"
                    }`}
                  >
                    Le plus équitable
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                  Équilibre les temps de trajet entre chacun (écart minimal).
                </p>
              </button>

              {/* Mode 2 : Le plus rapide */}
              <button
                type="button"
                aria-pressed={mode === "fastest"}
                onClick={() => handleModeChange("fastest")}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#004fa3] ${
                  mode === "fastest"
                    ? "border-[#004fa3] bg-[#edf4fc] ring-1 ring-[#004fa3]"
                    : "border-slate-200 bg-white hover:border-[#4bc0ad]"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Zap
                    className={`w-4 h-4 ${
                      mode === "fastest" ? "text-[#004fa3]" : "text-slate-400"
                    }`}
                  />
                  <span
                    className={`text-xs font-extrabold ${
                      mode === "fastest" ? "text-[#004fa3]" : "text-slate-800"
                    }`}
                  >
                    Le plus rapide
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                  Minimise le temps de trajet cumulé total du groupe.
                </p>
              </button>
            </div>

            {/* Curseur de tolérance d'écart (2 à 15 minutes, défaut 5 min) en mode Équitable */}
            {mode === "equitable" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="tolerance-slider"
                    className="font-bold text-slate-700"
                  >
                    Tolérance d&apos;écart maximum :
                  </label>
                  <span className="px-2 py-0.5 rounded bg-[#4bc0ad] text-slate-950 font-mono font-extrabold text-xs">
                    ± {toleranceMinutes} min
                  </span>
                </div>
                <input
                  id="tolerance-slider"
                  type="range"
                  min={2}
                  max={15}
                  step={1}
                  value={toleranceMinutes}
                  onChange={(e) =>
                    handleToleranceChange(Number(e.target.value))
                  }
                  className="w-full accent-[#004fa3] cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                />
                <div className="flex justify-between text-[10px] font-medium text-slate-400">
                  <span>Strict (2 min)</span>
                  <span>Recommandé (5 min)</span>
                  <span>Souple (15 min)</span>
                </div>
              </div>
            )}

            {/* Bouton principal CTA (#4bc0ad) */}
            <button
              type="button"
              disabled={isLoading || validParticipantsCount < 2}
              onClick={() =>
                executeCalculation(participants, mode, toleranceMinutes)
              }
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#4bc0ad] hover:bg-[#3aa392] disabled:bg-slate-200 disabled:text-slate-400 text-slate-950 font-extrabold text-sm py-3 px-4 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[#004fa3] focus:ring-offset-1"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-slate-950 border-t-transparent animate-spin" />
                  <span>Calcul des itinéraires en cours…</span>
                </>
              ) : (
                <>
                  <Compass className="w-4 h-4 stroke-[2.5]" />
                  <span>Calculer le point de rendez-vous</span>
                </>
              )}
            </button>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                {errorMessage}
              </div>
            )}
          </section>

          {/* SECTION 3 : Affichage des résultats (Top 3 des stations de rendez-vous) */}
          {result && result.topCandidates.length > 0 && (
            <section
              aria-labelledby="results-heading"
              className="space-y-3.5 pt-3 border-t border-slate-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2
                    id="results-heading"
                    className="text-sm font-extrabold uppercase tracking-wider text-[#004fa3]"
                  >
                    3. Top 3 des stations de rendez-vous
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cliquez sur une station pour afficher ses itinéraires sur la
                    carte
                  </p>
                </div>

                <span
                  title={
                    result.dataSource === "prim"
                      ? "Calculé via l'API PRIM Île-de-France Mobilités (Navitia)"
                      : "Calculé sur le graphe topologique complet du métro parisien (320 stations)"
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#edf4fc] px-2.5 py-1 text-[11px] font-bold text-[#004fa3]"
                >
                  <span className="w-2 h-2 rounded-full bg-[#4bc0ad]" />
                  <span>
                    {result.dataSource === "prim"
                      ? "API PRIM Live"
                      : `Réseau Métro (${result.computationTimeMs} ms)`}
                  </span>
                </span>
              </div>

              <div className="space-y-3">
                {result.topCandidates.map((candidate) => (
                  <ResultCard
                    key={candidate.station.id}
                    candidate={candidate}
                    isSelected={
                      selectedCandidate?.station.id === candidate.station.id
                    }
                    onSelect={() => setSelectedRank(candidate.rank)}
                    computedAt={result.computedAt}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
