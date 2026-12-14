import type { EventType } from "@/lib/generated/prisma/enums";

/** Event types a person can carry, in the order offered in the picker. */
export const PERSON_EVENT_TYPES: Array<{ value: EventType; label: string; group: string; describe?: string }> = [
  { value: "BIRTH", label: "Naissance", group: "État civil" },
  { value: "BAPTISM", label: "Baptême", group: "Religion" },
  { value: "CONFIRMATION", label: "Confirmation / communion", group: "Religion" },
  { value: "DEATH", label: "Décès", group: "État civil" },
  { value: "BURIAL", label: "Inhumation", group: "État civil" },
  { value: "CREMATION", label: "Crémation", group: "État civil" },
  { value: "OCCUPATION", label: "Profession", group: "Vie", describe: "Métier exercé" },
  { value: "RESIDENCE", label: "Résidence", group: "Vie", describe: "Adresse, lieu-dit…" },
  { value: "EDUCATION", label: "Études / diplôme", group: "Vie", describe: "Établissement, diplôme" },
  { value: "MILITARY_SERVICE", label: "Service militaire", group: "Vie", describe: "Régiment, classe, matricule" },
  { value: "CENSUS", label: "Recensement", group: "Archives", describe: "Foyer, cote" },
  { value: "IMMIGRATION", label: "Immigration", group: "Migrations" },
  { value: "EMIGRATION", label: "Émigration", group: "Migrations" },
  { value: "NATURALIZATION", label: "Naturalisation", group: "Migrations" },
  { value: "WILL", label: "Testament", group: "Archives" },
  { value: "PROBATE", label: "Succession", group: "Archives" },
  { value: "OTHER", label: "Autre événement", group: "Autre", describe: "Décrivez l'événement" },
];

const LABELS: Record<string, string> = {
  ...Object.fromEntries(PERSON_EVENT_TYPES.map((t) => [t.value, t.label])),
  MARRIAGE: "Mariage",
  DIVORCE: "Divorce",
};

export function eventLabel(type: string): string {
  return LABELS[type] ?? "Événement";
}

/** Chronological weight used when two events share no date. */
export const EVENT_ORDER: Record<string, number> = {
  BIRTH: 0,
  BAPTISM: 1,
  CONFIRMATION: 2,
  EDUCATION: 3,
  MILITARY_SERVICE: 4,
  OCCUPATION: 5,
  MARRIAGE: 6,
  RESIDENCE: 7,
  CENSUS: 8,
  IMMIGRATION: 9,
  EMIGRATION: 9,
  NATURALIZATION: 10,
  DIVORCE: 11,
  OTHER: 12,
  WILL: 13,
  DEATH: 14,
  BURIAL: 15,
  CREMATION: 15,
  PROBATE: 16,
};

export function placeLabel(place: { name: string; department?: string | null; country?: string | null } | null | undefined): string | null {
  if (!place) return null;
  return [place.name, place.department, place.country && place.country !== "France" ? place.country : null].filter(Boolean).join(", ");
}
