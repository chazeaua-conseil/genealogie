import { redirect } from "next/navigation";

/** Ancienne vue d'ascendance : remplacée par l'arbre interactif. */
export default async function LegacyTreePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/tree?person=${id}&view=ancestors`);
}
