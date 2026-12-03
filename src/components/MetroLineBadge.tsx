"use client";

import React from "react";
import { getMetroLineTheme, MetroLineId } from "@/constants/metroLines";

interface MetroLineBadgeProps {
  line: MetroLineId | string;
  size?: "xs" | "sm" | "md" | "lg";
  showMetroSymbol?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: "w-4 h-4 text-[10px] leading-none",
  sm: "w-5 h-5 text-[11px] leading-none",
  md: "w-6 h-6 text-xs leading-none",
  lg: "w-7 h-7 text-sm leading-none",
};

export function MetroLineBadge({
  line,
  size = "sm",
  showMetroSymbol = false,
  className = "",
}: MetroLineBadgeProps) {
  const theme = getMetroLineTheme(String(line));
  const isBis = theme.id === "3bis" || theme.id === "7bis";

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      {showMetroSymbol && (
        <span
          aria-hidden="true"
          className={`${SIZE_CLASSES[size]} inline-flex items-center justify-center rounded-full border-[1.5px] border-[#004fa3] bg-white text-[#004fa3] font-bold tracking-tighter shrink-0`}
        >
          M
        </span>
      )}
      <span
        title={`${theme.name} (${theme.terminus})`}
        style={{
          backgroundColor: theme.color,
          color: theme.textColor,
        }}
        className={`${SIZE_CLASSES[size]} ${
          isBis ? "px-1 w-auto min-w-[1.25rem]" : ""
        } inline-flex items-center justify-center rounded-full font-extrabold tracking-tight shrink-0 select-none shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]`}
      >
        {theme.label}
      </span>
    </span>
  );
}
