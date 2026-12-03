import { NextRequest, NextResponse } from "next/server";
import { findBestMeetingStations } from "@/lib/metroEngine";
import { CalculationRequest, CalculationResponse } from "@/types/metro";

export async function POST(req: NextRequest) {
  const startTime = performance.now();

  try {
    const body = (await req.json()) as CalculationRequest;
    const {
      participants,
      mode = "equitable",
      toleranceMinutes = 5,
    } = body;

    if (!Array.isArray(participants) || participants.length < 2) {
      return NextResponse.json(
        {
          error:
            "Au moins 2 participants avec une station de départ sont requis.",
        },
        { status: 400 }
      );
    }

    if (participants.length > 8) {
      return NextResponse.json(
        {
          error: "Le nombre maximum de participants est limité à 8 personnes.",
        },
        { status: 400 }
      );
    }

    const clampedTolerance = Math.min(
      15,
      Math.max(2, Number(toleranceMinutes) || 5)
    );

    const result = await findBestMeetingStations(
      participants,
      mode === "fastest" ? "fastest" : "equitable",
      clampedTolerance
    );

    const computationTimeMs = Math.round(performance.now() - startTime);

    const response: CalculationResponse = {
      topCandidates: result.topCandidates,
      mode: mode === "fastest" ? "fastest" : "equitable",
      toleranceMinutes: clampedTolerance,
      dataSource: result.dataSource,
      primConfigured: result.primConfigured,
      computedAt: new Date().toISOString(),
      computationTimeMs,
      candidatesEvaluatedCount: result.candidatesEvaluatedCount,
      lineReportsSource: result.lineReportsSource,
    };

    return NextResponse.json(response);
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Erreur interne lors du calcul du point de rendez-vous.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
