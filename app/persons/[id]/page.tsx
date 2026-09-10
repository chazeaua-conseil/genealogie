import Link from "next/link";
import {
  Baby,
  Camera,
  ExternalLink,
  FileText,
  Heart,
  Network,
  Pencil,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePersonForCurrentUser } from "@/lib/access";
import { parseMediaLink } from "@/lib/drive";
import { documentTypeLabel, documentTypeRank } from "@/lib/media";
import {
  displayName,
  displayNameSurnameFirst,
  lifespan,
} from "@/lib/person-display";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { PhotoCarousel } from "../_components/PhotoCarousel";
import { AddMediaForm } from "../_components/AddMediaForm";
import { MediaRowActions } from "../_components/MediaRowActions";
import { MediaThumb } from "../_components/MediaThumb";

const familyTypeLabel: Record<
  "MARRIAGE" | "UNION" | "RELIGIOUS" | "OTHER",
  string
> = {
  MARRIAGE: "Mariage",
  UNION: "Union libre",
  RELIGIOUS: "Mariage religieux",
  OTHER: "Union",
};

function shortDate(d: Date | null): string | null {
  return d ? new Intl.DateTimeFormat("fr-FR").format(d) : null;
}

function placeLabel(
  place: { name: string; department: string | null; country: string | null } | null,
): string | null {
  if (!place) return null;
  return [place.name, place.department, place.country === "France" ? null : place.country]
    .filter(Boolean)
    .join(", ");
}

export default async function PersonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { person } = await requirePersonForCurrentUser(id);

  const parentSelect = {
    id: true,
    givenName: true,
    surname: true,
    sex: true,
  } as const;

  const [events, media, familyChild, unions, childLinks] = await Promise.all([
    prisma.event.findMany({
      where: { personId: id, type: { in: ["BIRTH", "DEATH"] } },
      include: { place: true },
    }),
    prisma.media.findMany({
      where: { personId: id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.familyChild.findFirst({
      where: { childId: id },
      include: {
        family: {
          include: {
            spouseA: { select: parentSelect },
            spouseB: { select: parentSelect },
            children: {
              include: {
                child: {
                  include: {
                    events: {
                      where: { type: "BIRTH" },
                      select: { date: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.family.findMany({
      where: {
        treeId: person.treeId,
        OR: [{ spouseAId: id }, { spouseBId: id }],
      },
      include: {
        spouseA: { select: parentSelect },
        spouseB: { select: parentSelect },
        events: {
          where: { type: { in: ["MARRIAGE", "DIVORCE"] } },
          include: { place: true },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.familyChild.findMany({
      where: { family: { OR: [{ spouseAId: id }, { spouseBId: id }] } },
      include: {
        child: {
          include: {
            events: {
              where: { type: { in: ["BIRTH", "DEATH"] } },
              select: { type: true, date: true },
            },
          },
        },
      },
    }),
  ]);

  const birth = events.find((e) => e.type === "BIRTH");
  const death = events.find((e) => e.type === "DEATH");

  const parents = [
    familyChild?.family.spouseA,
    familyChild?.family.spouseB,
  ].filter((p): p is NonNullable<typeof p> => Boolean(p));

  const siblings = (familyChild?.family.children ?? [])
    .filter((fc) => fc.childId !== id)
    .sort(byBirthYear((fc) => fc.child.events[0]?.date ?? null));

  const children = [...childLinks].sort(
    byBirthYear((cl) => cl.child.events.find((e) => e.date)?.date ?? null),
  );

  const photos = media
    .filter((m) => m.kind === "PHOTO")
    .map((m) => {
      const link = parseMediaLink(m.url);
      return {
        id: m.id,
        caption: m.caption,
        dateLabel: shortDate(m.date),
        thumbnailUrl: link.thumbnailUrl,
        openUrl: link.openUrl,
      };
    });

  const documents = media
    .filter((m) => m.kind === "DOCUMENT")
    .sort(
      (a, b) =>
        documentTypeRank(a.documentType) - documentTypeRank(b.documentType) ||
        (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0),
    );

  const years = lifespan({
    birthYear: birth?.date?.getFullYear() ?? null,
    deathYear: death?.date?.getFullYear() ?? null,
    isLiving: person.isLiving,
  });

  return (
    <main className="container mx-auto max-w-3xl px-4 sm:px-6 py-8">
      <PageHeader
        backHref="/persons"
        backLabel="Toutes les personnes"
        eyebrow={
          <span className="inline-flex items-center gap-2 normal-case">
            <Badge
              variant={
                person.sex === "MALE"
                  ? "male"
                  : person.sex === "FEMALE"
                    ? "female"
                    : "neutral"
              }
            >
              {person.sex === "MALE"
                ? "Masculin"
                : person.sex === "FEMALE"
                  ? "Féminin"
                  : "Sexe inconnu"}
            </Badge>
            {person.isLiving && <Badge variant="brand">Vivant·e</Badge>}
            {years && (
              <span className="tabular-nums text-muted-foreground">{years}</span>
            )}
          </span>
        }
        title={displayName(person)}
        actions={
          <>
            <Link
              href={`/persons/${person.id}/tree`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Network className="h-4 w-4" />
              Voir l&apos;arbre
            </Link>
            <Link
              href={`/persons/${person.id}/edit`}
              className={buttonVariants({ size: "sm" })}
            >
              <Pencil className="h-4 w-4" />
              Modifier
            </Link>
          </>
        }
      />

      <Section title="Identité">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <Field label="Prénoms" value={person.givenName} />
          <Field label="Nom de naissance" value={person.surname} />
          <Field label="Nom d'usage" value={person.marriedName} />
          <Field label="Surnom" value={person.nickname} />
          <Field
            label="Naissance"
            value={joinDateAndPlace(
              shortDate(birth?.date ?? null),
              placeLabel(birth?.place ?? null),
            )}
          />
          <Field
            label="Décès"
            value={
              person.isLiving
                ? null
                : joinDateAndPlace(
                    shortDate(death?.date ?? null),
                    placeLabel(death?.place ?? null),
                  )
            }
          />
        </dl>
        {person.notes && (
          <div className="mt-4 border-t pt-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
              Notes
            </div>
            <p className="text-sm whitespace-pre-wrap text-pretty">
              {person.notes}
            </p>
          </div>
        )}
      </Section>

      <Section title="Photos" icon={<Camera className="h-4 w-4" />}>
        {photos.length === 0 ? (
          <Empty>
            Aucune photo. Colle un lien de partage Google Drive pour
            l&apos;afficher ici.
          </Empty>
        ) : (
          <PhotoCarousel photos={photos} />
        )}

        {photos.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer select-none text-sm text-muted-foreground hover:text-foreground">
              Gérer les photos ({photos.length})
            </summary>
            <ul className="mt-3 rounded-lg border divide-y bg-surface overflow-hidden">
              {photos.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded border">
                    <MediaThumb
                      src={p.thumbnailUrl}
                      alt=""
                      compact
                      className="h-full w-full object-cover"
                      fallbackClassName="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate">
                      {p.caption ?? (
                        <span className="italic text-muted-foreground">
                          Sans légende
                        </span>
                      )}
                    </div>
                    {p.dateLabel && (
                      <div className="text-xs text-muted-foreground">
                        {p.dateLabel}
                      </div>
                    )}
                  </div>
                  <MediaRowActions
                    personId={person.id}
                    mediaId={p.id}
                    label={p.caption ?? "cette photo"}
                    showReorder
                    canMoveUp={i > 0}
                    canMoveDown={i < photos.length - 1}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}

        <AddMediaForm personId={person.id} kind="PHOTO" />
      </Section>

      <Section
        title="Documents d'état civil"
        icon={<FileText className="h-4 w-4" />}
      >
        {documents.length === 0 ? (
          <Empty>
            Aucun document. Actes de naissance, mariage, décès, recensements,
            tables décennales… se rattachent ici par leur lien Drive.
          </Empty>
        ) : (
          <ul className="rounded-lg border divide-y bg-surface overflow-hidden">
            {documents.map((d) => {
              const link = parseMediaLink(d.url, 200);
              const label = documentTypeLabel(d.documentType);
              return (
                <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
                  <a
                    href={link.openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 w-12 shrink-0 overflow-hidden rounded border"
                  >
                    <MediaThumb
                      src={link.thumbnailUrl}
                      alt={label}
                      compact
                      className="h-full w-full object-cover"
                      fallbackClassName="h-full w-full"
                    />
                  </a>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">
                        {label}
                      </span>
                      {d.date && (
                        <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                          {shortDate(d.date)}
                        </span>
                      )}
                    </div>
                    {d.caption && (
                      <div className="text-xs text-muted-foreground truncate">
                        {d.caption}
                      </div>
                    )}
                    <a
                      href={link.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-0.5"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Ouvrir dans Drive
                    </a>
                  </div>
                  <MediaRowActions
                    personId={person.id}
                    mediaId={d.id}
                    label={label}
                  />
                </li>
              );
            })}
          </ul>
        )}

        <AddMediaForm personId={person.id} kind="DOCUMENT" />
      </Section>

      <Section title="Parents" icon={<Users className="h-4 w-4" />}>
        {parents.length === 0 ? (
          <Empty>Aucun parent rattaché.</Empty>
        ) : (
          <PersonList
            items={parents.map((p) => ({
              id: p.id,
              title: displayNameSurnameFirst(p),
              subtitle:
                p.sex === "MALE" ? "Père" : p.sex === "FEMALE" ? "Mère" : "Parent",
            }))}
          />
        )}
      </Section>

      {siblings.length > 0 && (
        <Section title="Frères et sœurs" icon={<Users className="h-4 w-4" />}>
          <PersonList
            items={siblings.map((fc) => ({
              id: fc.child.id,
              title: displayNameSurnameFirst(fc.child),
              subtitle: yearLabel(fc.child.events[0]?.date ?? null),
            }))}
          />
        </Section>
      )}

      <Section title="Unions" icon={<Heart className="h-4 w-4" />}>
        {unions.length === 0 ? (
          <Empty>Aucune union enregistrée.</Empty>
        ) : (
          <ul className="rounded-lg border divide-y bg-surface overflow-hidden">
            {unions.map((u) => {
              const partner = u.spouseAId === person.id ? u.spouseB : u.spouseA;
              const marriage = u.events.find((e) => e.type === "MARRIAGE");
              const divorce = u.events.find((e) => e.type === "DIVORCE");
              const details = [
                shortDate(marriage?.date ?? null) &&
                  `Le ${shortDate(marriage?.date ?? null)}`,
                placeLabel(marriage?.place ?? null),
                divorce &&
                  `Divorce${
                    divorce.date ? ` le ${shortDate(divorce.date)}` : ""
                  }`,
              ].filter(Boolean);
              return (
                <li key={u.id} className="px-3 py-2.5 text-sm">
                  <div className="font-medium">
                    {familyTypeLabel[u.type]}
                    {partner ? (
                      <>
                        {" avec "}
                        <Link
                          href={`/persons/${partner.id}`}
                          className="text-primary hover:underline"
                        >
                          {displayNameSurnameFirst(partner)}
                        </Link>
                      </>
                    ) : (
                      " (partenaire inconnu)"
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {details.length > 0 ? (
                      details.join(" · ")
                    ) : (
                      <span className="italic">
                        Aucune date ni lieu enregistrés
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Enfants" icon={<Baby className="h-4 w-4" />}>
        {children.length === 0 ? (
          <Empty>Aucun enfant rattaché.</Empty>
        ) : (
          <PersonList
            items={children.map((cl) => ({
              id: cl.child.id,
              title: displayNameSurnameFirst(cl.child),
              subtitle: yearLabel(
                cl.child.events.find((e) => e.type === "BIRTH")?.date ?? null,
              ),
            }))}
          />
        )}
      </Section>
    </main>
  );
}

/** Sorts by birth year ascending, undated entries last. */
function byBirthYear<T>(getDate: (item: T) => Date | null) {
  return (a: T, b: T) => {
    const ay = getDate(a)?.getFullYear() ?? Number.POSITIVE_INFINITY;
    const by = getDate(b)?.getFullYear() ?? Number.POSITIVE_INFINITY;
    return ay - by;
  };
}

function yearLabel(date: Date | null): string | null {
  return date ? `Né·e en ${date.getFullYear()}` : null;
}

function joinDateAndPlace(date: string | null, place: string | null) {
  if (date && place) return `${date} — ${place}`;
  return date ?? place;
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-4">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className={value ? "" : "text-muted-foreground italic"}>
        {value ?? "Non renseigné"}
      </dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground text-pretty">{children}</p>;
}

function PersonList({
  items,
}: {
  items: Array<{ id: string; title: string; subtitle: string | null }>;
}) {
  return (
    <ul className="rounded-lg border divide-y bg-surface overflow-hidden">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/persons/${item.id}`}
            className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted/50"
          >
            <span className="font-medium truncate">{item.title}</span>
            {item.subtitle && (
              <span className="text-xs text-muted-foreground shrink-0">
                {item.subtitle}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
