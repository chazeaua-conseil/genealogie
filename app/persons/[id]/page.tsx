import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import {
  Baby,
  BookOpen,
  Briefcase,
  Cake,
  Camera,
  ChevronLeft,
  Church,
  ExternalLink,
  FileText,
  Flower2,
  GraduationCap,
  Heart,
  HeartCrack,
  Home,
  Landmark,
  MapPin,
  Network,
  Pencil,
  Plane,
  ScrollText,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePersonForCurrentUser } from "@/lib/access";
import { mediaView } from "@/lib/media-view";
import { documentTypeLabel, documentTypeRank } from "@/lib/media";
import { ageBetween, dateToInput, formatDate } from "@/lib/dates";
import { EVENT_ORDER, eventLabel, placeLabel } from "@/lib/events";
import { countryCodeByName } from "@/lib/countries";
import { displayName } from "@/lib/person-display";
import { cn } from "@/lib/utils";
import { PersonAvatar, SexDot } from "@/components/person/sex-dot";
import { EventDialogButton, type EditableEvent } from "@/components/person/event-dialog";
import { AddRelativeButton } from "@/components/person/add-relative-button";
import type { QuickAddTarget } from "@/components/person/quick-add-dialog";
import { PhotoCarousel } from "../_components/PhotoCarousel";
import { AddMediaForm } from "../_components/AddMediaForm";
import { MediaRowActions } from "../_components/MediaRowActions";
import { MediaThumb } from "../_components/MediaThumb";
import { MediaUploader } from "@/components/person/media-uploader";
import { MediaEditButton } from "@/components/person/media-edit-button";
import { HistoricalContextBody, HistoricalContextSkeleton } from "@/components/person/historical-context";
import { birthWindow } from "@/lib/historical-context";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = await prisma.person.findUnique({ where: { id }, select: { givenName: true, surname: true } });
  return { title: p ? displayName(p) : "Fiche" };
}

const EVENT_ICONS: Record<string, typeof Cake> = {
  BIRTH: Cake,
  BAPTISM: Church,
  CONFIRMATION: Church,
  DEATH: Flower2,
  BURIAL: Flower2,
  CREMATION: Flower2,
  OCCUPATION: Briefcase,
  RESIDENCE: Home,
  EDUCATION: GraduationCap,
  MILITARY_SERVICE: Shield,
  CENSUS: ScrollText,
  IMMIGRATION: Plane,
  EMIGRATION: Plane,
  NATURALIZATION: Landmark,
  WILL: FileText,
  PROBATE: FileText,
  MARRIAGE: Heart,
  DIVORCE: HeartCrack,
  OTHER: Sparkles,
};

const FAMILY_TYPE: Record<string, string> = {
  MARRIAGE: "Mariage",
  UNION: "Union libre",
  RELIGIOUS: "Mariage religieux",
  OTHER: "Union",
};

const TABS = [
  { id: "apercu", label: "Aperçu" },
  { id: "chronologie", label: "Chronologie" },
  { id: "medias", label: "Photos & documents" },
] as const;

const relSelect = {
  id: true,
  givenName: true,
  surname: true,
  sex: true,
  isLiving: true,
  events: {
    where: { type: { in: ["BIRTH" as const, "DEATH" as const] } },
    select: { type: true, date: true, dateQualifier: true, datePrecision: true, dateText: true, dateEnd: true },
  },
};

type DateLike = Parameters<typeof formatDate>[0];

type Rel = {
  id: string;
  givenName: string | null;
  surname: string | null;
  sex: "MALE" | "FEMALE" | "UNKNOWN";
  isLiving: boolean;
  events: Array<{ type: string; date: Date | null } & DateLike>;
};

type Item = {
  key: string;
  date: Date | null;
  order: number;
  type: string;
  title: string;
  dateLabel: string | null;
  place: string | null;
  description: string | null;
  notes: string | null;
  family?: boolean;
  linkId?: string;
  editable?: EditableEvent;
};

const yearOf = (r: Rel, type: "BIRTH" | "DEATH") => r.events.find((e) => e.type === type)?.date?.getUTCFullYear() ?? null;
const relYears = (r: Rel) => {
  const b = yearOf(r, "BIRTH");
  const d = yearOf(r, "DEATH");
  if (!b && !d) return "";
  return `${b ?? "?"}${r.isLiving ? "" : ` – ${d ?? "?"}`}`;
};

export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((t) => t.id === tabParam)?.id ?? "apercu";
  const { person, userId } = await requirePersonForCurrentUser(id);

  const [full, events, media, birthFamily, unions, tree, member] = await Promise.all([
    prisma.person.findUniqueOrThrow({
      where: { id },
      select: { updatedAt: true, updatedBy: { select: { name: true, email: true } } },
    }),
    prisma.event.findMany({ where: { personId: id }, include: { place: true } }),
    prisma.media.findMany({ where: { personId: id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.familyChild.findFirst({
      where: { childId: id },
      include: {
        family: {
          include: {
            spouseA: { select: relSelect },
            spouseB: { select: relSelect },
            children: { include: { child: { select: relSelect } } },
          },
        },
      },
    }),
    prisma.family.findMany({
      where: { treeId: person.treeId, OR: [{ spouseAId: id }, { spouseBId: id }] },
      include: {
        spouseA: { select: relSelect },
        spouseB: { select: relSelect },
        events: { where: { type: { in: ["MARRIAGE", "DIVORCE"] } }, include: { place: true } },
        children: { include: { child: { select: relSelect } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.tree.findUnique({ where: { id: person.treeId }, select: { rootPersonId: true } }),
    prisma.treeMember.findFirst({ where: { treeId: person.treeId, userId }, select: { role: true } }),
  ]);
  const canEdit = member?.role !== "VIEWER";

  const birth = events.find((e) => e.type === "BIRTH") ?? null;
  const death = events.find((e) => e.type === "DEATH") ?? null;
  const baptism = events.find((e) => e.type === "BAPTISM") ?? null;
  const burial = events.find((e) => e.type === "BURIAL") ?? null;
  const occupations = events.filter((e) => e.type === "OCCUPATION" && e.description);
  const residences = events.filter((e) => e.type === "RESIDENCE");

  // Contexte historique : pays de naissance (France par défaut si le lieu n'en précise pas) et période de naissance.
  const birthCountry = birth?.place ? (birth.place.country ? countryCodeByName(birth.place.country) : "fr") : null;
  const birthPeriod = birth ? birthWindow(birth) : null;

  const parents = [birthFamily?.family.spouseA, birthFamily?.family.spouseB].filter((p): p is NonNullable<typeof p> => Boolean(p)) as Rel[];
  const father = parents.find((p) => p.sex === "MALE") ?? (parents.length === 2 ? parents[0] : null);
  const mother = parents.find((p) => p !== father) ?? null;
  const sortByBirth = (a: Rel, b: Rel) => (yearOf(a, "BIRTH") ?? 9999) - (yearOf(b, "BIRTH") ?? 9999);
  const siblings = (birthFamily?.family.children ?? [])
    .map((c) => c.child as Rel)
    .filter((c) => c.id !== id)
    .sort(sortByBirth);

  const unionViews = unions.map((u) => {
    const partner = (u.spouseAId === id ? u.spouseB : u.spouseA) as Rel | null;
    return {
      id: u.id,
      type: u.type,
      partner,
      marriage: u.events.find((e) => e.type === "MARRIAGE") ?? null,
      divorce: u.events.find((e) => e.type === "DIVORCE") ?? null,
      children: u.children.map((c) => c.child as Rel).sort(sortByBirth),
    };
  });

  const name = displayName(person);
  const ageNow = person.isLiving ? ageBetween(birth?.date ?? null, new Date()) : ageBetween(birth?.date ?? null, death?.date ?? null);
  const sexValue = person.sex;
  const fem = sexValue === "FEMALE" ? "e" : "";

  // Photos & documents
  const photoMedia = media.filter((m) => m.kind === "PHOTO");
  const photos = photoMedia.map((m) => {
    const view = mediaView(m);
    return {
      id: m.id,
      caption: m.caption,
      date: m.date ? m.date.toISOString().slice(0, 10) : null,
      dateLabel: m.date ? new Intl.DateTimeFormat("fr-FR").format(m.date) : null,
      thumbnailUrl: view.thumbnailUrl,
      displayUrl: view.displayUrl,
      openUrl: view.openUrl,
      uploaded: view.uploaded,
    };
  });
  const documents = media
    .filter((m) => m.kind === "DOCUMENT")
    .sort((a, b) => documentTypeRank(a.documentType) - documentTypeRank(b.documentType) || (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
  const portrait = photoMedia[0] ? mediaView(photoMedia[0]).thumbnailUrl : null;

  // Timeline: own events + family milestones.
  const items: Item[] = events.map((e) => ({
    key: e.id,
    date: e.date,
    order: EVENT_ORDER[e.type] ?? 12,
    type: e.type,
    title: e.type === "OCCUPATION" && e.description ? capitalize(e.description) : eventLabel(e.type),
    dateLabel: formatDate(e),
    place: placeLabel(e.place),
    description: e.type === "OCCUPATION" ? null : e.description,
    notes: e.notes,
    editable: {
      id: e.id,
      type: e.type,
      dateInput: dateToInput(e),
      placeText: e.place?.name ?? "",
      countryCode: countryCodeByName(e.place?.country),
      description: e.description,
      notes: e.notes,
    },
  }));
  const relLabel = (r: Rel, m: string, f: string, n: string) => (r.sex === "FEMALE" ? f : r.sex === "MALE" ? m : n);
  for (const u of unionViews) {
    const pn = u.partner ? displayName(u.partner) : "un conjoint inconnu";
    if (u.marriage) {
      items.push({ key: u.marriage.id, date: u.marriage.date, order: EVENT_ORDER.MARRIAGE, type: "MARRIAGE", title: `${FAMILY_TYPE[u.type] ?? "Union"} avec ${pn}`, dateLabel: formatDate(u.marriage), place: placeLabel(u.marriage.place), description: null, notes: null, linkId: u.partner?.id });
    }
    if (u.divorce) {
      items.push({ key: u.divorce.id, date: u.divorce.date, order: EVENT_ORDER.DIVORCE, type: "DIVORCE", title: `Divorce d'avec ${pn}`, dateLabel: formatDate(u.divorce), place: placeLabel(u.divorce.place), description: null, notes: null, linkId: u.partner?.id });
    }
    for (const c of u.children) {
      const b = c.events.find((e) => e.type === "BIRTH");
      if (b?.date) {
        items.push({ key: `cb-${c.id}`, date: b.date, order: 7, type: "BIRTH", title: `Naissance de ${relLabel(c, "son fils", "sa fille", "son enfant")} ${c.givenName ?? ""}`, dateLabel: formatDate(b), place: null, description: null, notes: null, family: true, linkId: c.id });
      }
    }
    const pd = u.partner?.events.find((e) => e.type === "DEATH");
    if (u.partner && pd?.date && (!death?.date || pd.date < death.date)) {
      items.push({ key: `pd-${u.partner.id}`, date: pd.date, order: 13, type: "DEATH", title: `Décès de ${relLabel(u.partner, "son époux", "son épouse", "son conjoint")} ${u.partner.givenName ?? ""}`, dateLabel: formatDate(pd), place: null, description: null, notes: null, family: true, linkId: u.partner.id });
    }
  }
  for (const p of parents) {
    const pd = p.events.find((e) => e.type === "DEATH");
    if (pd?.date && (!birth?.date || pd.date > birth.date) && (!death?.date || pd.date < death.date)) {
      items.push({ key: `pa-${p.id}`, date: pd.date, order: 13, type: "DEATH", title: `Décès de ${relLabel(p, "son père", "sa mère", "son parent")} ${p.givenName ?? ""}`, dateLabel: formatDate(pd), place: null, description: null, notes: null, family: true, linkId: p.id });
    }
  }
  items.sort((a, b) => {
    if (a.date && b.date) return a.date.getTime() - b.date.getTime() || a.order - b.order;
    return a.order - b.order;
  });

  const anchor: Omit<QuickAddTarget, "relation"> = {
    anchorId: person.id,
    anchorName: name,
    anchorSurname: person.surname,
    anchorSex: person.sex,
    unions: unionViews.map((u) => ({ familyId: u.id, label: u.partner ? `avec ${displayName(u.partner)}` : "Autre parent inconnu" })),
  };

  return (
    <div className="pb-16">
      {/* Hero */}
      <section className="relative border-b border-border bg-gradient-to-b from-brand-subtle/60 to-background">
        <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
          <Link href="/persons" className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ChevronLeft className="size-4" /> Personnes
          </Link>
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end">
            <PersonAvatar givenName={person.givenName} surname={person.surname} sex={sexValue} photoUrl={portrait} size={104} className="shadow-md ring-4" />
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Pill>
                  <SexDot sex={sexValue} /> {sexValue === "MALE" ? "Homme" : sexValue === "FEMALE" ? "Femme" : "Sexe inconnu"}
                </Pill>
                {person.isLiving && <Pill className="bg-brand-subtle text-accent-foreground">Vivant{fem}</Pill>}
                {tree?.rootPersonId === person.id && <Pill className="bg-primary text-primary-foreground ring-primary">Personne de référence</Pill>}
                {occupations[0] && <Pill className="capitalize">{occupations[0].description}</Pill>}
              </div>
              <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                {person.givenName} <span className="uppercase">{person.surname}</span>
              </h1>
              {(person.marriedName || person.nickname) && (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {person.marriedName && <>Nom d&apos;usage : {person.marriedName}</>}
                  {person.marriedName && person.nickname && " · "}
                  {person.nickname && <>dit « {person.nickname} »</>}
                </p>
              )}
              <p className="mt-2 text-[15px] text-foreground/80">
                {birth ? (
                  <>
                    Né{fem} {formatDate(birth) ?? "à une date inconnue"}
                    {birth.place && <> à {birth.place.name}</>}
                  </>
                ) : (
                  "Naissance non renseignée"
                )}
                {!person.isLiving && death && (
                  <>
                    {" · "}décédé{fem} {formatDate(death)}
                    {death.place && <> à {death.place.name}</>}
                  </>
                )}
                {ageNow !== null && <span className="text-muted-foreground"> ({ageNow} ans)</span>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pb-1">
              <Link href={`/tree?person=${person.id}`} className={btnClass("primary")}>
                <Network className="size-4" /> Voir dans l&apos;arbre
              </Link>
              {canEdit && (
                <Link href={`/persons/${person.id}/edit`} className={btnClass("outline")}>
                  <Pencil className="size-4" /> Modifier
                </Link>
              )}
            </div>
          </div>
          <nav className="-mb-px mt-6 flex gap-1 overflow-x-auto" aria-label="Sections de la fiche">
            {TABS.map((t) => {
              const count = t.id === "medias" ? media.length : t.id === "chronologie" ? items.length : null;
              return (
                <Link
                  key={t.id}
                  href={t.id === "apercu" ? `/persons/${person.id}` : `/persons/${person.id}?tab=${t.id}`}
                  scroll={false}
                  aria-current={tab === t.id ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                    tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                  {count !== null && count > 0 && <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{count}</span>}
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-[1fr_360px] lg:px-8">
        <div className="min-w-0 space-y-6">
          {tab === "apercu" && (
            <>
              <Card title="Faits essentiels" icon={BookOpen}>
                <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
                  <Fact label="Naissance" ev={birth} />
                  {baptism && <Fact label="Baptême" ev={baptism} />}
                  {!person.isLiving && <Fact label="Décès" ev={death} />}
                  {burial && <Fact label="Inhumation" ev={burial} />}
                  {occupations.length > 0 && (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Profession{occupations.length > 1 ? "s" : ""}</dt>
                      <dd className="mt-1 text-sm capitalize">{[...new Set(occupations.map((o) => o.description))].join(", ")}</dd>
                    </div>
                  )}
                  {residences.length > 0 && (
                    <div>
                      <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Résidence{residences.length > 1 ? "s" : ""}</dt>
                      <dd className="mt-1 text-sm">{[...new Set(residences.map((r) => r.place?.name ?? r.description).filter(Boolean))].join(", ") || "—"}</dd>
                    </div>
                  )}
                </dl>
                {canEdit && (
                  <div className="border-t border-border px-5 py-3">
                    <EventDialogButton personId={person.id} />
                  </div>
                )}
              </Card>

              {photos.length > 0 && (
                <Card
                  title="Photos"
                  icon={Camera}
                  action={
                    <Link href={`/persons/${person.id}?tab=medias`} scroll={false} className="text-xs font-medium text-primary hover:underline">
                      Gérer
                    </Link>
                  }
                >
                  <div className="p-4">
                    <PhotoCarousel photos={photos} />
                  </div>
                </Card>
              )}

              {birthCountry && birthPeriod && (
                <Card
                  title="Contexte historique"
                  icon={Landmark}
                  action={
                    <span className="text-xs text-muted-foreground">
                      À la naissance · {birthPeriod.from.getUTCFullYear()}
                    </span>
                  }
                >
                  <Suspense fallback={<HistoricalContextSkeleton />}>
                    <HistoricalContextBody countryCode={birthCountry} window={birthPeriod} />
                  </Suspense>
                </Card>
              )}

              <Card
                title="Parcours de vie"
                icon={Sparkles}
                action={
                  items.length > 6 ? (
                    <Link href={`/persons/${person.id}?tab=chronologie`} scroll={false} className="text-xs font-medium text-primary hover:underline">
                      Tout voir ({items.length})
                    </Link>
                  ) : undefined
                }
              >
                {items.length ? <Timeline items={items.slice(0, 6)} birth={birth?.date ?? null} personId={person.id} canEdit={false} /> : <p className="p-5 text-sm text-muted-foreground">Aucun événement enregistré.</p>}
              </Card>

              <Card title="Notes et biographie" icon={FileText}>
                <div className="p-5">
                  {person.notes ? (
                    <p className="whitespace-pre-line text-sm leading-relaxed">{person.notes}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Aucune note.{" "}
                      {canEdit && (
                        <Link href={`/persons/${person.id}/edit`} className="text-primary hover:underline">
                          Rédiger une biographie
                        </Link>
                      )}
                    </p>
                  )}
                </div>
              </Card>
            </>
          )}

          {tab === "chronologie" && (
            <Card title="Chronologie" icon={Sparkles} action={canEdit ? <EventDialogButton personId={person.id} /> : undefined}>
              {items.length ? <Timeline items={items} birth={birth?.date ?? null} personId={person.id} canEdit={canEdit} /> : <p className="p-5 text-sm text-muted-foreground">Aucun événement enregistré.</p>}
            </Card>
          )}

          {tab === "medias" && (
            <>
              {canEdit && <MediaUploader personId={person.id} />}
              <Card title={`Photos (${photos.length})`} icon={Camera}>
                <div className="space-y-4 p-4">
                  {photos.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucune photo pour l&apos;instant.</p>
                  ) : (
                    <>
                      <PhotoCarousel photos={photos} />
                      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                        {photos.map((p, i) => (
                          <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                            <div className="size-10 shrink-0 overflow-hidden rounded-md border border-border">
                              <MediaThumb src={p.thumbnailUrl} alt="" compact uploaded={p.uploaded} className="size-full object-cover" fallbackClassName="size-full" />
                            </div>
                            <div className="min-w-0 flex-1 text-sm">
                              <div className="truncate">{p.caption ?? <span className="italic text-muted-foreground">Sans légende</span>}</div>
                              {p.dateLabel && <div className="text-xs text-muted-foreground">{p.dateLabel}</div>}
                            </div>
                            {canEdit && <MediaEditButton personId={person.id} mediaId={p.id} kind="PHOTO" caption={p.caption} date={p.date} documentType={null} />}
                            {canEdit && <MediaRowActions personId={person.id} mediaId={p.id} label={p.caption ?? "cette photo"} uploaded={p.uploaded} showReorder canMoveUp={i > 0} canMoveDown={i < photos.length - 1} />}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {canEdit && <AddMediaForm personId={person.id} kind="PHOTO" />}
                </div>
              </Card>

              <Card title={`Documents (${documents.length})`} icon={FileText}>
                <div className="@container space-y-4 p-4">
                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Actes de naissance, mariage, décès, recensements, fiches matricules… Déposez leurs scans ou PDF ci-dessus, ou collez un lien Drive.</p>
                  ) : (
                    <ul className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
                      {documents.map((d) => {
                        const link = mediaView(d);
                        const label = documentTypeLabel(d.documentType);
                        return (
                          <li key={d.id} className="group overflow-hidden rounded-xl border border-border bg-card">
                            <a href={link.openUrl} target="_blank" rel="noopener noreferrer" className="block aspect-[4/3] overflow-hidden bg-muted">
                              {link.isPdf && !link.thumbnailUrl ? (
                                <div className="flex size-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
                                  <FileText className="size-9" />
                                  <span className="text-xs font-medium">PDF</span>
                                </div>
                              ) : (
                                <MediaThumb src={link.thumbnailUrl} alt={label} uploaded={link.uploaded} className="size-full object-cover transition-transform group-hover:scale-[1.02]" fallbackClassName="size-full" />
                              )}
                            </a>
                            <div className="flex items-start gap-2 p-3">
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">{label}</div>
                                <div className="truncate text-xs text-muted-foreground">
                                  {[d.date ? new Intl.DateTimeFormat("fr-FR").format(d.date) : null, d.caption].filter(Boolean).join(" · ") || "—"}
                                </div>
                                <a href={link.openUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                                  <ExternalLink className="size-3" /> Ouvrir
                                </a>
                              </div>
                              {canEdit && <MediaEditButton personId={person.id} mediaId={d.id} kind="DOCUMENT" caption={d.caption} date={d.date ? d.date.toISOString().slice(0, 10) : null} documentType={d.documentType} />}
                              {canEdit && <MediaRowActions personId={person.id} mediaId={d.id} label={label} uploaded={link.uploaded} />}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {canEdit && <AddMediaForm personId={person.id} kind="DOCUMENT" />}
                </div>
              </Card>
            </>
          )}
        </div>

        {/* Family column */}
        <aside className="space-y-6">
          <Card title="Parents" icon={Users}>
            <div className="space-y-1 p-2">
              {father ? <RelRow r={father} role="Père" /> : canEdit && <AddRelativeButton target={{ ...anchor, relation: "father" }} label="Ajouter le père" className="w-full" />}
              {mother ? <RelRow r={mother} role="Mère" /> : canEdit && <AddRelativeButton target={{ ...anchor, relation: "mother" }} label="Ajouter la mère" className="w-full" />}
              {!canEdit && parents.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">Parents inconnus</p>}
            </div>
          </Card>

          <Card title={unionViews.length > 1 ? "Unions et enfants" : "Union et enfants"} icon={Heart}>
            <div className="divide-y divide-border">
              {unionViews.map((u) => (
                <div key={u.id} className="p-2">
                  {u.partner ? <RelRow r={u.partner} role={FAMILY_TYPE[u.type]} /> : <p className="px-3 py-2 text-sm italic text-muted-foreground">Autre parent inconnu</p>}
                  {(u.marriage || u.divorce) && (
                    <p className="px-3 pb-1 text-xs text-muted-foreground">
                      {u.marriage && (
                        <>
                          {formatDate(u.marriage) ?? "Date inconnue"}
                          {u.marriage.place && ` · ${u.marriage.place.name}`}
                        </>
                      )}
                      {u.divorce && <> · divorcés {formatDate(u.divorce) ?? ""}</>}
                    </p>
                  )}
                  {u.children.length > 0 && (
                    <div className="ml-5 mt-1 border-l-2 border-border pl-2">
                      <p className="px-2 pt-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        {u.children.length} enfant{u.children.length > 1 ? "s" : ""}
                      </p>
                      {u.children.map((c) => (
                        <RelRow key={c.id} r={c} compact />
                      ))}
                    </div>
                  )}
                  {canEdit && (
                    <div className="ml-5 mt-1 pl-2">
                      <AddRelativeButton target={{ ...anchor, relation: "child", familyId: u.id }} label="Ajouter un enfant" className="h-7 border-0 px-2 text-xs" />
                    </div>
                  )}
                </div>
              ))}
              {canEdit && (
                <div className="p-3">
                  <AddRelativeButton target={{ ...anchor, relation: "spouse" }} label={unionViews.length ? "Ajouter une autre union" : "Ajouter un conjoint"} className="w-full justify-center" />
                </div>
              )}
              {!canEdit && unionViews.length === 0 && <p className="p-4 text-sm text-muted-foreground">Aucune union connue.</p>}
            </div>
          </Card>

          <Card title={`Frères et sœurs${siblings.length ? ` (${siblings.length})` : ""}`} icon={Baby}>
            <div className="space-y-0.5 p-2">
              {siblings.map((s) => (
                <RelRow key={s.id} r={s} compact />
              ))}
              {siblings.length === 0 && <p className="px-3 py-1.5 text-sm text-muted-foreground">Aucun frère ni sœur connu.</p>}
              {canEdit && <AddRelativeButton target={{ ...anchor, relation: "sibling" }} label="Ajouter un frère ou une sœur" className="h-7 border-0 px-2 text-xs" />}
            </div>
          </Card>

          <p className="px-1 text-xs text-muted-foreground">
            Dernière modification le {full.updatedAt.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
            {full.updatedBy && <> par {full.updatedBy.name ?? full.updatedBy.email}</>}.
          </p>
        </aside>
      </div>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function btnClass(variant: "primary" | "outline") {
  return cn(
    "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors",
    variant === "primary" ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90" : "border border-border bg-background hover:bg-muted",
  );
}

function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-0.5 font-medium ring-1 ring-border", className)}>{children}</span>;
}

function Card({ title, icon: Icon, action, children }: { title: string; icon: typeof Cake; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="surface-card overflow-hidden">
      <header className="flex items-center gap-2.5 border-b border-border px-5 py-3">
        <Icon className="size-4 text-primary" />
        <h2 className="flex-1 text-sm font-semibold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function Fact({ label, ev }: { label: string; ev: (DateLike & { place: { name: string; department: string | null; country: string | null } | null }) | null }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm">
        {ev ? (
          <>
            <span className="font-medium">{formatDate(ev) ?? "Date inconnue"}</span>
            {ev.place && (
              <span className="mt-0.5 flex items-center gap-1 text-muted-foreground">
                <MapPin className="size-3" /> {placeLabel(ev.place)}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">Non renseigné</span>
        )}
      </dd>
    </div>
  );
}

function RelRow({ r, role, compact }: { r: Rel; role?: string; compact?: boolean }) {
  return (
    <Link href={`/persons/${r.id}`} className={cn("flex items-center gap-3 rounded-lg px-2 transition-colors hover:bg-muted/70", compact ? "py-1.5" : "py-2")}>
      {compact ? <SexDot sex={r.sex} className="ml-1" /> : <PersonAvatar givenName={r.givenName} surname={r.surname} sex={r.sex} size={36} />}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm", !compact && "font-medium")}>
          {r.givenName} <span className="uppercase">{r.surname}</span>
        </span>
        {!compact && role && <span className="block text-xs text-muted-foreground">{role}</span>}
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">{relYears(r)}</span>
    </Link>
  );
}

function Timeline({ items, birth, personId, canEdit }: { items: Item[]; birth: Date | null; personId: string; canEdit: boolean }) {
  return (
    <ol className="relative px-5 py-4">
      <span aria-hidden className="absolute bottom-7 left-[2.25rem] top-7 w-px bg-border" />
      {items.map((it) => {
        const Icon = EVENT_ICONS[it.type] ?? Sparkles;
        const age = it.type === "BIRTH" && !it.family ? null : ageBetween(birth, it.date);
        return (
          <li key={it.key} className="group relative flex gap-4 py-2.5">
            <span
              className={cn(
                "relative z-10 mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card",
                it.family ? "bg-muted text-muted-foreground" : "bg-brand-subtle text-accent-foreground",
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium tabular-nums text-muted-foreground">
                {it.dateLabel ?? "Date inconnue"}
                {age !== null && <span className="font-normal"> · à {age} ans</span>}
              </div>
              <div className={cn("text-sm", it.family ? "text-foreground/80" : "font-medium")}>
                {it.linkId ? (
                  <Link href={`/persons/${it.linkId}`} className="hover:text-primary hover:underline">
                    {it.title}
                  </Link>
                ) : (
                  it.title
                )}
              </div>
              {(it.place || it.description) && <p className="mt-0.5 text-sm text-muted-foreground">{[it.description, it.place].filter(Boolean).join(" · ")}</p>}
              {it.notes && <p className="mt-1.5 whitespace-pre-line rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{it.notes}</p>}
            </div>
            {canEdit && it.editable && <EventDialogButton personId={personId} event={it.editable} variant="icon" />}
          </li>
        );
      })}
    </ol>
  );
}
