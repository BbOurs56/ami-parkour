export type MetroLineId =
  | "1"
  | "2"
  | "3"
  | "3bis"
  | "4"
  | "5"
  | "6"
  | "7"
  | "7bis"
  | "8"
  | "9"
  | "10"
  | "11"
  | "12"
  | "13"
  | "14";

export interface MetroLineTheme {
  id: MetroLineId;
  label: string;
  name: string;
  color: string;
  textColor: "#000000" | "#ffffff";
  terminus: string;
}

/**
 * Charte graphique de l'application « ami-parkour »
 */
export const APP_PALETTE = {
  primary: "#4bc0ad", // Turquoise / Vert d'eau (Primaire / Accent / CTA)
  surface: "#ffffff", // Blanc pur (Arrière-plans de cartes, panneaux, surfaces épurées)
  deepBlue: "#004fa3", // Bleu profond (Titres principaux, états actifs, en-têtes, navigation)
  primaryHover: "#3aa392",
  primarySoft: "#eaf8f5",
  deepBlueHover: "#003b7a",
  deepBlueSoft: "#edf4fc",
  textPrimary: "#0f172a",
  textSecondary: "#475569",
  borderLight: "#e2e8f0",
} as const;

/**
 * Palette officielle des lignes du métro parisien (1 à 14 + 3bis et 7bis)
 * Codes hexadécimaux et contrastes strictement conformes à la charte RATP / IDFM.
 */
export const METRO_LINES: Record<MetroLineId, MetroLineTheme> = {
  "1": {
    id: "1",
    label: "1",
    name: "Ligne 1",
    color: "#FFCE00",
    textColor: "#000000",
    terminus: "La Défense ↔ Château de Vincennes",
  },
  "2": {
    id: "2",
    label: "2",
    name: "Ligne 2",
    color: "#0064B0",
    textColor: "#ffffff",
    terminus: "Porte Dauphine ↔ Nation",
  },
  "3": {
    id: "3",
    label: "3",
    name: "Ligne 3",
    color: "#9F9825",
    textColor: "#ffffff",
    terminus: "Pont de Levallois – Bécon ↔ Gallieni",
  },
  "3bis": {
    id: "3bis",
    label: "3b",
    name: "Ligne 3bis",
    color: "#98D4E2",
    textColor: "#000000",
    terminus: "Gambetta ↔ Porte des Lilas",
  },
  "4": {
    id: "4",
    label: "4",
    name: "Ligne 4",
    color: "#C04191",
    textColor: "#ffffff",
    terminus: "Porte de Clignancourt ↔ Bagneux – Lucie Aubrac",
  },
  "5": {
    id: "5",
    label: "5",
    name: "Ligne 5",
    color: "#F28E42",
    textColor: "#000000",
    terminus: "Bobigny – Pablo Picasso ↔ Place d'Italie",
  },
  "6": {
    id: "6",
    label: "6",
    name: "Ligne 6",
    color: "#83C491",
    textColor: "#000000",
    terminus: "Charles de Gaulle – Étoile ↔ Nation",
  },
  "7": {
    id: "7",
    label: "7",
    name: "Ligne 7",
    color: "#F3A4BA",
    textColor: "#000000",
    terminus: "La Courneuve – 8 Mai 1945 ↔ Villejuif / Mairie d'Ivry",
  },
  "7bis": {
    id: "7bis",
    label: "7b",
    name: "Ligne 7bis",
    color: "#83C491",
    textColor: "#000000",
    terminus: "Louis Blanc ↔ Pré-Saint-Gervais",
  },
  "8": {
    id: "8",
    label: "8",
    name: "Ligne 8",
    color: "#CEADD2",
    textColor: "#000000",
    terminus: "Balard ↔ Pointe du Lac",
  },
  "9": {
    id: "9",
    label: "9",
    name: "Ligne 9",
    color: "#D5C900",
    textColor: "#000000",
    terminus: "Pont de Sèvres ↔ Mairie de Montreuil",
  },
  "10": {
    id: "10",
    label: "10",
    name: "Ligne 10",
    color: "#E3B32A",
    textColor: "#000000",
    terminus: "Boulogne – Pont de Saint-Cloud ↔ Gare d'Austerlitz",
  },
  "11": {
    id: "11",
    label: "11",
    name: "Ligne 11",
    color: "#8D5E2A",
    textColor: "#ffffff",
    terminus: "Châtelet ↔ Rosny-Bois-Perrier",
  },
  "12": {
    id: "12",
    label: "12",
    name: "Ligne 12",
    color: "#00814F",
    textColor: "#ffffff",
    terminus: "Mairie d'Aubervilliers ↔ Mairie d'Issy",
  },
  "13": {
    id: "13",
    label: "13",
    name: "Ligne 13",
    color: "#98D4E2",
    textColor: "#000000",
    terminus: "Les Courtilles / Saint-Denis ↔ Châtillon – Montrouge",
  },
  "14": {
    id: "14",
    label: "14",
    name: "Ligne 14",
    color: "#662483",
    textColor: "#ffffff",
    terminus: "Saint-Denis – Pleyel ↔ Aéroport d'Orly",
  },
};

export const METRO_LINE_ORDER: MetroLineId[] = [
  "1",
  "2",
  "3",
  "3bis",
  "4",
  "5",
  "6",
  "7",
  "7bis",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
];

/**
 * Palette de 8 couleurs distinctives pour les participants (2 à 8 personnes)
 * Conçues pour un contraste optimal sur fond clair (CartoDB Positron) et entre elles.
 */
export interface ParticipantColorTheme {
  id: number;
  name: string;
  hex: string;
  softBg: string;
  border: string;
}

export const PARTICIPANT_COLORS: ParticipantColorTheme[] = [
  { id: 1, name: "Corail", hex: "#E11D48", softBg: "#FFE4E6", border: "#FDA4AF" },
  { id: 2, name: "Cobalt", hex: "#2563EB", softBg: "#DBEAFE", border: "#93C5FD" },
  { id: 3, name: "Ambre", hex: "#D97706", softBg: "#FEF3C7", border: "#FCD34D" },
  { id: 4, name: "Violet", hex: "#7C3AED", softBg: "#EDE9FE", border: "#C4B5FD" },
  { id: 5, name: "Émeraude", hex: "#059669", softBg: "#D1FAE5", border: "#6EE7B7" },
  { id: 6, name: "Magenta", hex: "#C026D3", softBg: "#FAE8FF", border: "#F0ABFC" },
  { id: 7, name: "Mandarine", hex: "#EA580C", softBg: "#FFEDD5", border: "#FDBA74" },
  { id: 8, name: "Pétrole", hex: "#0891B2", softBg: "#CFFAFE", border: "#67E8F9" },
];

export function getMetroLineTheme(lineId: string): MetroLineTheme {
  const normalized = lineId.trim().toLowerCase().replace(/^m/, "").replace(/^ligne\s*/, "");
  if (normalized in METRO_LINES) {
    return METRO_LINES[normalized as MetroLineId];
  }
  return {
    id: "1",
    label: lineId,
    name: `Ligne ${lineId}`,
    color: APP_PALETTE.deepBlue,
    textColor: "#ffffff",
    terminus: "",
  };
}
