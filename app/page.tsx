import Link from "next/link";
import {
  ArrowRight,
  BookUser,
  Cake,
  Calendar,
  FileSpreadsheet,
  Flower2,
  Heart,
  History,
  ImageIcon,
  Layers,
  MapPin,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  TreeDeciduous,
  UserPlus,
  Users,
} from "lucide-react";
import { auth, signIn } from "@/auth";
import { getOrCreateDefaultTree } from "@/lib/tree";
import { loadDashboard } from "@/lib/dashboard";
import { PersonAvatar } from "@/components/person/sex-dot";
import { cn } from "@/lib/utils";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export default async function Home() {
  const session = await auth();
  if (!session?.user?.id) return <SignedOutLanding />;

  const tree = await getOrCreateDefaultTree(session.user.id);
  const d = await loadDashboard(tree.id, tree.rootPersonId);
  const firstName = session.user.name?.split(" ")[0];
  const monthName = MONTHS[new Date().getMonth()];

  if (d.stats.persons === 0) return <EmptyTree treeName={tree.name} />;

  return (
    <div className="page space-y-6">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{firstName ? `Bonjour ${firstName},` : "Bonjour,"} voici l&apos;état de</p>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{tree.name}</h1>
        {tree.description && <p className="max-w-2xl text-sm text-muted-foreground">{tree.description}</p>}
      </header>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={Users} label="Personnes" value={d.stats.persons} href="/persons" />
        <Stat icon={Layers} label="Générations" value={d.stats.generations || "—"} hint={d.root ? `depuis ${d.root.given ?? "la racine"}` : "définir « moi »"} />
        <Stat icon={History} label="Plus ancien" value={d.stats.oldestYear ?? "—"} hint="année de naissance" />
        <Stat icon={Heart} label="Unions" value={d.stats.unions} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {/* Root person */}
          {d.root ? (
            <section className="surface-card overflow-hidden">
              <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <PersonAvatar givenName={d.root.given} surname={d.root.surname} sex={d.root.sex === "M" ? "MALE" : d.root.sex === "F" ? "FEMALE" : "UNKNOWN"} size={64} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Personne de référence</p>
                  <h2 className="font-heading text-xl font-semibold">{d.root.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {d.root.years}
                    {d.root.place && ` · ${d.root.place}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/tree?person=${d.root.id}`} className={btn("primary")}>
                    <Network className="size-4" /> Voir l&apos;arbre
                  </Link>
                  <Link href={`/tree?person=${d.root.id}&view=fan`} className={btn("outline")}>
                    Éventail
                  </Link>
                  <Link href={`/persons/${d.root.id}`} className={btn("outline")}>
                    Fiche
                  </Link>
                </div>
              </div>
              <div className="grid grid-cols-3 divide-x divide-border border-t border-border bg-muted/30 text-center text-sm">
                <MiniStat label="Lieux" value={d.stats.places} icon={MapPin} />
                <MiniStat label="Médias" value={d.stats.media} icon={ImageIcon} />
                <MiniStat label="Dates de naissance" value={`${d.completeness} %`} icon={Calendar} />
              </div>
            </section>
          ) : (
            <section className="surface-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
              <Sparkles className="size-6 text-primary" />
              <div className="flex-1">
                <h2 className="font-medium">Définissez votre personne de référence</h2>
                <p className="text-sm text-muted-foreground">
                  Ouvrez l&apos;arbre, sélectionnez-vous et cliquez sur « C&apos;est moi » : le tableau de bord et l&apos;arbre partiront de vous.
                </p>
              </div>
              <Link href="/tree" className={btn("primary")}>
                Ouvrir l&apos;arbre
              </Link>
            </section>
          )}

          {/* Research leads */}
          {d.leads.length > 0 && (
            <section className="surface-card">
              <SectionHeader icon={Search} title="Pistes de recherche" subtitle="Vos ancêtres les plus proches dont un parent manque encore" />
              <ul className="divide-y divide-border">
                {d.leads.map((l) => (
                  <li key={l.personId} className="flex items-center gap-3 px-5 py-3">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-muted px-1.5 text-xs font-semibold tabular-nums text-muted-foreground" title="Génération">
                      G{l.generation}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/persons/${l.personId}`} className="font-medium hover:underline">
                        {l.name}
                      </Link>
                      <span className="ml-2 text-sm tabular-nums text-muted-foreground">{l.years}</span>
                      <p className="text-xs text-muted-foreground">
                        {l.missing === "both" ? "Parents inconnus" : l.missing === "father" ? "Père inconnu" : "Mère inconnue"}
                      </p>
                    </div>
                    <Link href={`/tree?person=${l.personId}&view=family`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                      Compléter <ArrowRight className="size-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Recent */}
          <section className="surface-card">
            <SectionHeader icon={History} title="Modifiés récemment" />
            <ul className="grid border-t border-border sm:grid-cols-2">
              {d.recent.map((p) => (
                <li key={p.id} className="border-b border-border last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0 sm:odd:border-r">
                  <Link href={`/persons/${p.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                    <PersonAvatar givenName={p.givenName} surname={p.surname} sex={p.sex} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {p.givenName} <span className="uppercase">{p.surname}</span>
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {p.updatedAt.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-6">
          {/* This month */}
          <section className="surface-card">
            <SectionHeader icon={Calendar} title={`En ${monthName}`} subtitle="Anniversaires familiaux" />
            {d.anniversaries.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">Aucun événement daté ce mois-ci.</p>
            ) : (
              <ul className="space-y-0.5 px-2 pb-3">
                {d.anniversaries.map((a) => {
                  const Icon = a.kind === "BIRTH" ? Cake : a.kind === "DEATH" ? Flower2 : Heart;
                  return (
                    <li key={a.key}>
                      <Link href={`/persons/${a.personId}`} className="flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-muted/60">
                        <span className="mt-0.5 inline-flex w-9 shrink-0 flex-col items-center rounded-md border border-border bg-background py-1 text-center">
                          <span className="text-sm font-semibold leading-none tabular-nums">{a.day ?? "–"}</span>
                          <span className="mt-0.5 text-[9px] uppercase leading-none text-muted-foreground">{monthName.slice(0, 4)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{a.label}</span>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Icon className="size-3" />
                            {a.kind === "BIRTH" ? "Naissance" : a.kind === "DEATH" ? "Décès" : "Mariage"} il y a {a.years} ans
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Surnames */}
          <section className="surface-card">
            <SectionHeader
              icon={BookUser}
              title="Patronymes principaux"
              action={
                <Link href="/surnames" className="text-xs font-medium text-primary hover:underline">
                  Tout voir
                </Link>
              }
            />
            <ul className="space-y-2.5 px-5 pb-5">
              {d.surnames.map((s) => {
                const max = d.surnames[0]?.count ?? 1;
                return (
                  <li key={s.surname}>
                    <Link href={`/persons?q=${encodeURIComponent(s.surname)}`} className="group block">
                      <div className="mb-1 flex items-baseline justify-between text-sm">
                        <span className="font-medium uppercase tracking-wide group-hover:text-primary">{s.surname}</span>
                        <span className="tabular-nums text-muted-foreground">{s.count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary/70" style={{ width: `${(s.count / max) * 100}%` }} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="surface-card p-5">
            <h2 className="mb-3 text-sm font-semibold">Actions rapides</h2>
            <div className="grid gap-2">
              <Link href="/persons/new" className={btn("outline", "justify-start")}>
                <UserPlus className="size-4" /> Ajouter une personne
              </Link>
              <Link href="/persons/import" className={btn("outline", "justify-start")}>
                <FileSpreadsheet className="size-4" /> Importer un fichier
              </Link>
              <Link href="/tree/members" className={btn("outline", "justify-start")}>
                <Users className="size-4" /> Inviter un proche
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function btn(variant: "primary" | "outline", extra?: string) {
  return cn(
    "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors",
    variant === "primary" ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90" : "border border-border bg-background hover:bg-muted",
    extra,
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  href,
}: {
  icon: typeof Users;
  label: string;
  value: React.ReactNode;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <div className="mt-2 font-heading text-3xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </>
  );
  return href ? (
    <Link href={href} className="surface-card block p-4 transition-colors hover:border-primary/40">
      {body}
    </Link>
  ) : (
    <div className="surface-card p-4">{body}</div>
  );
}

function MiniStat({ label, value, icon: Icon }: { label: string; value: React.ReactNode; icon: typeof Users }) {
  return (
    <div className="flex items-center justify-center gap-2 px-2 py-3">
      <Icon className="size-4 text-muted-foreground" />
      <span className="font-semibold tabular-nums">{value}</span>
      <span className="hidden text-muted-foreground sm:inline">{label}</span>
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  icon: typeof Users;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-5 pb-3 pt-4">
      <Icon className="mt-0.5 size-4 text-primary" />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyTree({ treeName }: { treeName: string }) {
  return (
    <div className="page flex flex-1 items-center justify-center">
      <div className="max-w-lg text-center">
        <span className="mx-auto mb-5 inline-flex size-14 items-center justify-center rounded-2xl bg-brand-subtle text-accent-foreground">
          <TreeDeciduous className="size-7" />
        </span>
        <h1 className="font-heading text-3xl font-semibold">{treeName}</h1>
        <p className="mt-2 text-muted-foreground">
          Cet arbre est encore vide. Commencez par vous-même, puis remontez génération par génération, ou importez un tableur existant.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/persons/new" className={btn("primary")}>
            <UserPlus className="size-4" /> Ajouter la première personne
          </Link>
          <Link href="/persons/import" className={btn("outline")}>
            <FileSpreadsheet className="size-4" /> Importer un CSV
          </Link>
        </div>
      </div>
    </div>
  );
}

function SignedOutLanding() {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden">
      <div className="app-backdrop absolute inset-0 -z-10" />
      <section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-16 lg:grid-cols-2">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" /> Espace familial privé
          </span>
          <h1 className="mt-5 font-heading text-4xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            L&apos;histoire de la famille Chazeau, génération après génération.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground text-pretty">
            Arbres interactifs, fiches détaillées, actes d&apos;état civil et photos de famille, réunis dans un espace réservé aux membres de la famille.
          </p>
          <form
            className="mt-8"
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-3 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-md transition-colors hover:bg-primary/90"
            >
              <GoogleGlyph /> Se connecter avec Google
            </button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">Accès sur invitation uniquement.</p>
        </div>
        <div className="hidden lg:block">
          <IllustrativeTree />
        </div>
      </section>
      <section className="mx-auto grid w-full max-w-6xl gap-3 px-6 pb-16 sm:grid-cols-3">
        {[
          { icon: Network, title: "Arbre interactif", text: "Vue famille, ascendance, descendance et éventail, avec zoom et navigation fluide." },
          { icon: BookUser, title: "Fiches complètes", text: "Chronologie de vie, unions, enfants, actes et photos pour chaque ancêtre." },
          { icon: ShieldCheck, title: "Données protégées", text: "Accès restreint à la famille, sauvegarde automatique chaque nuit." },
        ].map((f) => (
          <div key={f.title} className="surface-card p-5">
            <f.icon className="size-5 text-primary" />
            <h2 className="mt-3 font-medium">{f.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="currentColor"
        d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.65 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12s4.15 9.25 9.25 9.25c5.34 0 8.88-3.75 8.88-9.04 0-.6-.07-1.06-.15-1.51Z"
      />
    </svg>
  );
}

function Box({ x, y, w = 132, tone }: { x: number; y: number; w?: number; tone: "m" | "f" | "root" }) {
return (
  <g transform={`translate(${x} ${y})`}>
    <rect width={w} height={46} rx={10} className={tone === "root" ? "fill-primary" : "fill-card stroke-border"} strokeWidth={1} />
    <rect width={4} height={46} rx={2} className={tone === "m" ? "fill-male" : tone === "f" ? "fill-female" : "fill-primary"} />
    <circle cx={24} cy={23} r={12} className={tone === "root" ? "fill-primary-foreground/25" : tone === "m" ? "fill-male/15" : "fill-female/15"} />
    <rect x={44} y={15} width={w - 64} height={6} rx={3} className={tone === "root" ? "fill-primary-foreground/80" : "fill-foreground/70"} />
    <rect x={44} y={27} width={(w - 64) * 0.6} height={5} rx={2.5} className={tone === "root" ? "fill-primary-foreground/50" : "fill-muted-foreground/40"} />
  </g>
);
}

/** Decorative mini-tree for the landing page (static, no real data). */
function IllustrativeTree() {
  return (
    <svg viewBox="0 0 600 420" className="w-full drop-shadow-sm">
      <g fill="none" strokeWidth={1.5} className="stroke-foreground/20">
        <path d="M 76 76 V 100 H 224 V 76" />
        <path d="M 376 76 V 100 H 524 V 76" />
        <path d="M 150 100 V 140" />
        <path d="M 450 100 V 140" />
        <path d="M 150 186 V 220 H 450 V 186" />
        <path d="M 300 220 V 262" />
        <path d="M 300 308 V 336 H 220 V 360 M 300 336 H 380 V 360" />
      </g>
      <Box x={10} y={30} tone="m" />
      <Box x={158} y={30} tone="f" />
      <Box x={310} y={30} tone="m" />
      <Box x={458} y={30} tone="f" />
      <Box x={84} y={140} tone="m" />
      <Box x={384} y={140} tone="f" />
      <Box x={224} y={262} w={152} tone="root" />
      <Box x={154} y={360} tone="f" />
      <Box x={314} y={360} tone="m" />
    </svg>
  );
}
