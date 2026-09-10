import type { DocumentType } from "@/lib/generated/prisma/enums";

/**
 * French labels for the document typology, in the order they should appear in
 * the picker and on the fiche — civil status first (the bulk of what gets
 * filed), then the registers you search *through*, then everything else.
 */
export const DOCUMENT_TYPES: Array<{
  value: DocumentType;
  label: string;
  group: string;
}> = [
  { value: "BIRTH_CERTIFICATE", label: "Acte de naissance", group: "État civil" },
  { value: "MARRIAGE_CERTIFICATE", label: "Acte de mariage", group: "État civil" },
  { value: "DEATH_CERTIFICATE", label: "Acte de décès", group: "État civil" },
  { value: "MARRIAGE_CONTRACT", label: "Contrat de mariage", group: "État civil" },
  { value: "FAMILY_RECORD_BOOK", label: "Livret de famille", group: "État civil" },
  { value: "BAPTISM_RECORD", label: "Acte de baptême", group: "Registres religieux" },
  { value: "BURIAL_RECORD", label: "Acte de sépulture", group: "Registres religieux" },
  { value: "PARISH_REGISTER", label: "Registre paroissial", group: "Registres religieux" },
  { value: "CENSUS", label: "Recensement", group: "Recherche en archives" },
  { value: "DECENNIAL_TABLE", label: "Table décennale", group: "Recherche en archives" },
  { value: "MILITARY_RECORD", label: "Fiche matricule militaire", group: "Recherche en archives" },
  { value: "NOTARY_DEED", label: "Acte notarié", group: "Autres pièces" },
  { value: "WILL", label: "Testament", group: "Autres pièces" },
  { value: "PRESS_ARTICLE", label: "Article de presse", group: "Autres pièces" },
  { value: "CORRESPONDENCE", label: "Correspondance", group: "Autres pièces" },
  { value: "OTHER", label: "Autre document", group: "Autres pièces" },
];

const LABELS = new Map(DOCUMENT_TYPES.map((t) => [t.value, t.label]));
const ORDER = new Map(DOCUMENT_TYPES.map((t, i) => [t.value, i]));

export function documentTypeLabel(type: DocumentType | null): string {
  return (type && LABELS.get(type)) || "Document";
}

/** Rank of a document type in DOCUMENT_TYPES; unknown types sort last. */
export function documentTypeRank(type: DocumentType | null): number {
  return (type && ORDER.get(type)) ?? DOCUMENT_TYPES.length;
}

/** Picker options grouped by section, preserving DOCUMENT_TYPES order. */
export function documentTypeGroups(): Array<
  [string, Array<{ value: DocumentType; label: string }>]
> {
  const groups = new Map<string, Array<{ value: DocumentType; label: string }>>();
  for (const { value, label, group } of DOCUMENT_TYPES) {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push({ value, label });
  }
  return Array.from(groups.entries());
}
