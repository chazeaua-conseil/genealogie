import { Crown, ExternalLink } from "lucide-react";
import { getHistoricalContext, type BirthWindow } from "@/lib/historical-context";

/**
 * Corps du bloc « Contexte historique » de la fiche : chef d'État en place à la
 * naissance et quelques événements de l'année, d'après Wikipédia.
 * Composant serveur asynchrone : à envelopper dans <Suspense>.
 */
export async function HistoricalContextBody({ countryCode, window }: { countryCode: string; window: BirthWindow }) {
  const ctx = await getHistoricalContext(countryCode, window);
  const year = window.from.getUTCFullYear();

  if (!ctx) {
    return <p className="p-5 text-sm text-muted-foreground">Wikipédia n&apos;a pas répondu. Réessayez plus tard.</p>;
  }

  const searchUrl = `https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(`${year} ${ctx.countryName}`)}`;

  return (
    <div className="divide-y divide-border">
      <div className="p-5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {ctx.rulers.length > 1 ? "Chefs d'État dans l'année" : "Chef de l'État"}
        </h3>
        {ctx.rulers.length ? (
          <ul className="mt-2 space-y-2.5">
            {ctx.rulers.map((r, i) => (
              <li key={`${r.name}-${i}`} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-primary">
                  <Crown className="size-3.5" />
                </span>
                <div className="min-w-0 text-sm">
                  {r.url ? (
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-primary hover:underline">
                      {r.name}
                    </a>
                  ) : (
                    <span className="font-medium">{r.name}</span>
                  )}
                  <div className="text-xs text-muted-foreground">{[r.role, r.period, r.note].filter(Boolean).join(" · ")}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-sm text-muted-foreground">Non trouvé sur Wikipédia pour {ctx.countryName} en {year}.</p>
        )}
      </div>

      <div className="p-5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          En {year}, {ctx.countryName}
        </h3>
        {ctx.events.length ? (
          <ul className="mt-2 space-y-3">
            {ctx.events.map((e, i) => (
              <li key={i} className="relative pl-4 text-sm leading-relaxed before:absolute before:left-0 before:top-2 before:size-1.5 before:rounded-full before:bg-primary/60">
                {e.date && <span className="font-medium">{e.date} — </span>}
                {e.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-sm text-muted-foreground">Aucune page d&apos;événements trouvée pour cette année.</p>
        )}
      </div>

      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-xs text-muted-foreground">
        <span>Source : Wikipédia</span>
        {ctx.eventsSource ? (
          <a href={ctx.eventsSource.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            <ExternalLink className="size-3" /> {ctx.eventsSource.label}
            {ctx.eventsSource.lang === "en" && " (en anglais)"}
          </a>
        ) : (
          <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            <ExternalLink className="size-3" /> Rechercher « {year} {ctx.countryName} »
          </a>
        )}
        {ctx.rulersSource && ctx.rulersSource.url !== ctx.eventsSource?.url && (
          <a href={ctx.rulersSource.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            <ExternalLink className="size-3" /> {ctx.rulersSource.label}
            {ctx.rulersSource.url.includes("en.wikipedia") && " (en anglais)"}
          </a>
        )}
      </p>
    </div>
  );
}

export function HistoricalContextSkeleton() {
  return (
    <div className="space-y-3 p-5" aria-busy="true" aria-label="Chargement du contexte historique">
      <div className="h-3 w-28 animate-pulse rounded bg-muted" />
      <div className="h-5 w-48 animate-pulse rounded bg-muted" />
      <div className="h-3 w-36 animate-pulse rounded bg-muted" />
      <div className="mt-4 h-3 w-full animate-pulse rounded bg-muted" />
      <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
      <div className="h-3 w-4/6 animate-pulse rounded bg-muted" />
    </div>
  );
}
