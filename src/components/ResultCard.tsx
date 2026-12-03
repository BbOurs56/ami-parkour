"use client";

import React, { useEffect, useState } from "react";
import { MeetingPointCandidate } from "@/types/metro";
import { MetroLineBadge } from "./MetroLineBadge";
import {
  AlertTriangle,
  Clock,
  ArrowRightLeft,
  ChevronRight,
} from "lucide-react";

interface ResultCardProps {
  candidate: MeetingPointCandidate;
  isSelected: boolean;
  onSelect: () => void;
  computedAt: string;
}

const RANK_LABELS: Record<number, { badge: string; subtitle: string }> = {
  1: { badge: "#1 Recommandé", subtitle: "Meilleur compromis groupe" },
  2: { badge: "#2 Alternative", subtitle: "Option équilibrée" },
  3: { badge: "#3 Option", subtitle: "Point de chute secondaire" },
};

export function ResultCard({
  candidate,
  isSelected,
  onSelect,
  computedAt,
}: ResultCardProps) {
  const rankMeta = RANK_LABELS[candidate.rank] || {
    badge: `#${candidate.rank}`,
    subtitle: "",
  };

  // Horloge temps réel (actualisée chaque seconde) pour décompter l'attente du prochain métro
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  useEffect(() => {
    const baseTimeMs = new Date(computedAt).getTime() || Date.now();
    const updateElapsed = () => {
      const diffSec = Math.max(0, Math.floor((Date.now() - baseTimeMs) / 1000));
      setElapsedSeconds(diffSec);
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [computedAt]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group relative rounded-xl border text-left transition-all cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#004fa3] ${
        isSelected
          ? "border-[#004fa3] bg-white shadow-[0_6px_20px_-4px_rgba(0,79,163,0.16)] ring-2 ring-[#4bc0ad]"
          : "border-slate-200 bg-white hover:border-[#4bc0ad] hover:shadow-sm"
      }`}
    >
      {/* Bandeau supérieur de statut / rang */}
      <div
        className={`flex items-center justify-between px-4 py-2.5 rounded-t-[11px] border-b ${
          isSelected
            ? "bg-[#004fa3] text-white border-[#004fa3]"
            : "bg-slate-50 text-slate-700 border-slate-100"
        }`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold tracking-tight ${
              candidate.rank === 1
                ? "bg-[#4bc0ad] text-slate-950"
                : isSelected
                ? "bg-white/20 text-white"
                : "bg-slate-200/80 text-slate-700"
            }`}
          >
            {rankMeta.badge}
          </span>
          <span
            className={`text-xs font-medium ${
              isSelected ? "text-blue-100" : "text-slate-500"
            }`}
          >
            {rankMeta.subtitle}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 text-xs font-semibold ${
            isSelected
              ? "text-[#4bc0ad]"
              : "text-[#004fa3] group-hover:translate-x-0.5 transition-transform"
          }`}
        >
          {isSelected ? "Affiché sur la carte" : "Voir le tracé"}
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </div>

      <div className="p-4 space-y-3.5">
        {/* Nom de la station de rendez-vous & pastilles des lignes */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold text-[#004fa3] tracking-tight leading-snug">
              {candidate.station.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {candidate.station.lines.length > 1
                ? `Pôle de correspondance (${candidate.station.lines.length} lignes)`
                : "Station directe"}
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-1">
            <MetroLineBadge
              line={candidate.station.lines[0]}
              size="md"
              showMetroSymbol={true}
            />
            {candidate.station.lines.slice(1).map((lineId) => (
              <MetroLineBadge key={lineId} line={lineId} size="md" />
            ))}
          </div>
        </div>

        {/* Métriques clés : Temps moyen & Écart maximum */}
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#edf4fc]/70 border border-[#004fa3]/10 p-2.5">
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Temps moyen
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <Clock className="w-3.5 h-3.5 text-[#004fa3] self-center shrink-0" />
              <span className="font-mono text-base font-extrabold text-[#004fa3] tabular-nums">
                {Math.round(candidate.averageDurationMinutes)} min
              </span>
            </div>
          </div>

          <div className="flex flex-col border-l border-[#004fa3]/10 pl-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Écart max
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#4bc0ad] self-center shrink-0" />
              <span
                className={`font-mono text-base font-extrabold tabular-nums ${
                  candidate.withinTolerance
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                Écart : {candidate.maxSpreadMinutes} min
              </span>
            </div>
          </div>

          <div className="flex flex-col border-l border-[#004fa3]/10 pl-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total cumulé
            </span>
            <span className="font-mono text-base font-bold text-slate-800 tabular-nums mt-0.5">
              {candidate.totalDurationMinutes} min
            </span>
          </div>
        </div>

        {/* Indicateur Info Trafic (PRIM / Réseau) en cas de perturbation sur une ligne empruntée */}
        {candidate.disruptions.length > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50/90 px-3 py-2 text-xs text-amber-950 space-y-1">
            {candidate.disruptions.map((disruption) => (
              <div key={disruption.line} className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900">
                    <span>Info Trafic</span>
                    <MetroLineBadge line={disruption.line} size="xs" />
                    <span>: {disruption.title}</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed mt-0.5">
                    {disruption.message}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Détail par participant : prénom, pastille couleur, lignes, prochain métro et durée */}
        <div className="space-y-1.5 pt-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Détail des trajets par participant
          </div>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-white">
            {candidate.journeys.map((journey) => {
              const transferText =
                journey.durationMinutes === 0
                  ? "Sur place"
                  : journey.transfersCount === 0
                  ? "Direct"
                  : `${journey.transfersCount} corresp.`;

              const nextMetroTooltip = [
                journey.nextTrainDepartureTime
                  ? `Départ prévu à ${journey.nextTrainDepartureTime}`
                  : null,
                journey.nextTrainDirection
                  ? `Direction ${journey.nextTrainDirection}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <div
                  key={journey.participantId}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  {/* Gauche : Prénom + Pastille couleur + Station de départ & correspondances */}
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 shadow-sm ring-2 ring-white"
                      style={{ backgroundColor: journey.participantColor }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 truncate">
                          {journey.participantName}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-semibold shrink-0 ${
                            journey.transfersCount === 0
                              ? "bg-[#eaf8f5] text-[#004fa3]"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {transferText}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        depuis {journey.originStation.name}
                      </div>
                    </div>
                  </div>

                  {/* Droite : [Numéro(s) de ligne] -> [Prochain métro dans X min] -> [Temps de trajet] */}
                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    {/* 1. Badges des lignes empruntées */}
                    <div className="flex items-center gap-1">
                      {journey.linesUsed.length === 0 ? (
                        <span className="text-[11px] font-medium text-slate-400">
                          —
                        </span>
                      ) : (
                        journey.linesUsed.map((lineId, idx) => (
                          <React.Fragment key={`${lineId}-${idx}`}>
                            {idx > 0 && (
                              <span className="text-slate-300 text-[10px]">
                                →
                              </span>
                            )}
                            <MetroLineBadge line={lineId} size="xs" />
                          </React.Fragment>
                        ))
                      )}
                    </div>

                    {/* 2. Section intermédiaire : « Prochain métro dans ... » actualisée en temps réel */}
                    {journey.nextTrainMinutes !== null &&
                      journey.durationMinutes > 0 && (() => {
                        const initialWaitSec =
                          journey.nextTrainSeconds ??
                          journey.nextTrainMinutes * 60;
                        // Si le train est passé entre deux rafraîchissements, basculer sur la rame suivante (~3 min 30)
                        const rawRemaining = initialWaitSec - elapsedSeconds;
                        const remainingSec =
                          rawRemaining >= 0
                            ? rawRemaining
                            : 210 - (Math.abs(rawRemaining) % 210);

                        const mins = Math.floor(remainingSec / 60);
                        const secs = remainingSec % 60;
                        const isApproaching = remainingSec <= 30;

                        return (
                          <div
                            title={
                              nextMetroTooltip ||
                              `Prochain passage dans ${mins} min ${secs} s`
                            }
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              isApproaching
                                ? "border-[#004fa3]/40 bg-[#004fa3] text-white"
                                : "border-[#4bc0ad]/40 bg-[#eaf8f5] text-[#004fa3]"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full bg-[#4bc0ad] animate-pulse shrink-0`}
                            />
                            {isApproaching ? (
                              <span className="whitespace-nowrap font-bold">
                                À l&apos;approche{" "}
                                <span className="font-mono opacity-90 tabular-nums">
                                  ({remainingSec}s)
                                </span>
                              </span>
                            ) : (
                              <span className="whitespace-nowrap">
                                Prochain métro dans{" "}
                                <strong className="font-mono font-extrabold tabular-nums">
                                  {mins > 0
                                    ? `${mins} min ${String(secs).padStart(2, "0")} s`
                                    : `${secs} s`}
                                </strong>
                              </span>
                            )}
                          </div>
                        );
                      })()}

                    {/* 3. Durée individuelle de trajet */}
                    <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums min-w-[3rem] text-right">
                      {journey.durationMinutes} min
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
