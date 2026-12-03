"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { MetroStation } from "@/types/metro";
import { MetroLineBadge } from "./MetroLineBadge";
import { Search, X, Check } from "lucide-react";

interface StationAutocompleteProps {
  stations: MetroStation[];
  selectedStationId: string;
  onSelect: (station: MetroStation | null) => void;
  placeholder?: string;
  participantColor: string;
  inputId: string;
}

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-–—']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function StationAutocomplete({
  stations,
  selectedStationId,
  onSelect,
  placeholder = "Rechercher une station (ex : Bastille, République…)",
  participantColor,
  inputId,
}: StationAutocompleteProps) {
  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) || null,
    [stations, selectedStationId]
  );

  const [query, setQuery] = useState(selectedStation?.name || "");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Synchroniser le texte quand la station sélectionnée change depuis l'extérieur (ex: bouton "Tester avec un exemple")
  useEffect(() => {
    setQuery(selectedStation ? selectedStation.name : "");
  }, [selectedStation]);

  // Fermer le menu au clic à l'extérieur
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        if (selectedStation) {
          setQuery(selectedStation.name);
        }
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedStation]);

  const filteredStations = useMemo(() => {
    const normQuery = normalizeText(query);
    if (!normQuery || (selectedStation && query === selectedStation.name)) {
      // Afficher d'abord les grands pôles de correspondance quand le champ est simplement focalisé
      return [...stations]
        .sort((a, b) => b.lines.length - a.lines.length || a.name.localeCompare(b.name, "fr"))
        .slice(0, 12);
    }

    const exactStarts: MetroStation[] = [];
    const wordMatches: MetroStation[] = [];
    const lineMatches: MetroStation[] = [];

    const lineMatchQuery = normQuery.replace(/^ligne\s*/, "").replace(/^m\s*/, "");

    for (const st of stations) {
      const normName = normalizeText(st.name);
      if (normName.startsWith(normQuery)) {
        exactStarts.push(st);
      } else if (normName.includes(normQuery)) {
        wordMatches.push(st);
      } else if (
        st.lines.some((l) => l.toLowerCase() === lineMatchQuery)
      ) {
        lineMatches.push(st);
      }
    }

    return [...exactStarts, ...wordMatches, ...lineMatches].slice(0, 10);
  }, [stations, query, selectedStation]);

  const handleSelectStation = (station: MetroStation) => {
    onSelect(station);
    setQuery(station.name);
    setIsOpen(false);
  };

  const handleClear = () => {
    onSelect(null);
    setQuery("");
    setIsOpen(true);
    setHighlightedIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "Enter")) {
      setIsOpen(true);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredStations.length > 0 ? (prev + 1) % filteredStations.length : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredStations.length > 0
          ? (prev - 1 + filteredStations.length) % filteredStations.length
          : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (isOpen && filteredStations[highlightedIndex]) {
        handleSelectStation(filteredStations[highlightedIndex]);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      if (selectedStation) {
        setQuery(selectedStation.name);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`relative flex items-center w-full rounded-lg border bg-white transition-colors ${
          isOpen
            ? "border-[#004fa3] ring-2 ring-[#004fa3]/15"
            : selectedStation
            ? "border-slate-300 hover:border-slate-400"
            : "border-slate-300 hover:border-[#4bc0ad]"
        }`}
      >
        <span className="pl-2.5 pr-1.5 text-slate-400 pointer-events-none shrink-0">
          <Search className="w-4 h-4" />
        </span>

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls={`${inputId}-listbox`}
          value={query}
          onFocus={() => {
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightedIndex(0);
            if (e.target.value.trim() === "") {
              onSelect(null);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full py-2 pr-2 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none font-medium truncate"
        />

        {/* Badges de la station sélectionnée directement dans le champ */}
        {selectedStation && !isOpen && (
          <div className="flex items-center gap-1 pr-1.5 shrink-0">
            {selectedStation.lines.slice(0, 4).map((lineId) => (
              <MetroLineBadge key={lineId} line={lineId} size="xs" />
            ))}
            {selectedStation.lines.length > 4 && (
              <span className="text-[10px] font-semibold text-slate-500">
                +{selectedStation.lines.length - 4}
              </span>
            )}
          </div>
        )}

        {query.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Effacer la station sélectionnée"
            className="p-1.5 mr-1 text-slate-400 hover:text-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#004fa3]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Menu déroulant des résultats d'autocomplétion */}
      {isOpen && (
        <ul
          ref={listRef}
          id={`${inputId}-listbox`}
          role="listbox"
          aria-label="Stations du métro parisien"
          className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg ring-1 ring-black/5"
        >
          {filteredStations.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-slate-500">
              Aucune station trouvée pour « {query} ».
            </li>
          ) : (
            filteredStations.map((station, idx) => {
              const isHighlighted = idx === highlightedIndex;
              const isSelected = station.id === selectedStationId;

              return (
                <li
                  key={station.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault(); // Évite la perte de focus avant la sélection
                    handleSelectStation(station);
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer text-sm transition-colors ${
                    isHighlighted
                      ? "bg-[#edf4fc] text-[#004fa3]"
                      : "text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: isSelected
                          ? participantColor
                          : isHighlighted
                          ? "#004fa3"
                          : "#cbd5e1",
                      }}
                    />
                    <span className="font-medium truncate">{station.name}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#4bc0ad] shrink-0" />
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {station.lines.map((lineId) => (
                      <MetroLineBadge key={lineId} line={lineId} size="xs" />
                    ))}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
