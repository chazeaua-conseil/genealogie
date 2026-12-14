import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PageHeader } from "@/components/page-header";
import { BulkPersonsGrid } from "./BulkPersonsGrid";

export default async function BulkPersonsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        backHref="/persons"
        backLabel="Retour à la liste"
        eyebrow="Saisie rapide"
        title="Ajouter plusieurs personnes"
        description="Une ligne par personne : identité, naissance et décès. Les liens de parenté (parents, unions) se posent ensuite depuis chaque fiche."
      />
      <BulkPersonsGrid />
    </div>
  );
}
