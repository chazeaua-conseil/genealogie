/**
 * Données de démonstration, entièrement fictives, pour le développement local.
 *
 *   DEV_LOGIN=1 npx tsx scripts/seed-demo.ts
 *
 * Crée deux arbres pour dev@localhost.test : « Famille Duval » (~6
 * générations, ~90 personnes) et « Branche Lemoine » (petit arbre). Efface
 * d'abord les arbres de démo existants. Refuse de tourner en production.
 */
import "dotenv/config";
import { prisma } from "../lib/prisma";
import type { EventType, Sex } from "../lib/generated/prisma/enums";

if (process.env.NODE_ENV === "production") {
  throw new Error("seed-demo refuse de tourner en production");
}

let seed = 42;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

const PLACES: Array<[string, string, string, number, number]> = [
  ["Clermont-Ferrand", "Puy-de-Dôme", "Auvergne-Rhône-Alpes", 45.7772, 3.087],
  ["Riom", "Puy-de-Dôme", "Auvergne-Rhône-Alpes", 45.8936, 3.1126],
  ["Thiers", "Puy-de-Dôme", "Auvergne-Rhône-Alpes", 45.8565, 3.5477],
  ["Aurillac", "Cantal", "Auvergne-Rhône-Alpes", 44.9264, 2.4396],
  ["Brive-la-Gaillarde", "Corrèze", "Nouvelle-Aquitaine", 45.1589, 1.5321],
  ["Limoges", "Haute-Vienne", "Nouvelle-Aquitaine", 45.8336, 1.2611],
  ["Bussière-Galant", "Haute-Vienne", "Nouvelle-Aquitaine", 45.6286, 1.0367],
  ["Alvignac", "Lot", "Occitanie", 44.8253, 1.6997],
  ["Cahors", "Lot", "Occitanie", 44.4475, 1.4419],
  ["Lyon", "Rhône", "Auvergne-Rhône-Alpes", 45.764, 4.8357],
  ["Paris", "Paris", "Île-de-France", 48.8566, 2.3522],
  ["Bordeaux", "Gironde", "Nouvelle-Aquitaine", 44.8378, -0.5792],
  ["Le Puy-en-Velay", "Haute-Loire", "Auvergne-Rhône-Alpes", 45.0434, 3.8853],
  ["Moulins", "Allier", "Auvergne-Rhône-Alpes", 46.5646, 3.3326],
  ["Tulle", "Corrèze", "Nouvelle-Aquitaine", 45.2671, 1.7706],
];

const MALE = ["Jean", "Pierre", "Antoine", "Louis", "François", "Joseph", "Henri", "Paul", "Jacques", "Étienne", "Marcel", "André", "Guillaume", "Michel", "Léon", "Baptiste"];
const FEMALE = ["Marie", "Jeanne", "Anne", "Marguerite", "Catherine", "Louise", "Françoise", "Madeleine", "Rose", "Hélène", "Suzanne", "Germaine", "Élise", "Claire", "Juliette", "Lucie"];
const SURNAMES = ["Duval", "Lemoine", "Bonnet", "Roux", "Fabre", "Chabrier", "Vidal", "Mazel", "Teyssier", "Bourdier", "Pradel", "Lacombe", "Delmas", "Faure", "Rouchy", "Serre"];
const JOBS = ["cultivateur", "forgeron", "tisserand", "meunier", "instituteur", "cordonnier", "boulanger", "notaire", "couturière", "cheminot", "menuisier", "aubergiste"];

async function main() {
  const user = await prisma.user.upsert({
    where: { email: "dev@localhost.test" },
    update: {},
    create: { email: "dev@localhost.test", name: "Développeur local" },
  });

  const old = await prisma.tree.findMany({
    where: { members: { some: { userId: user.id } } },
    select: { id: true },
  });
  for (const t of old) await prisma.tree.delete({ where: { id: t.id } });

  const main = await prisma.tree.create({
    data: {
      name: "Famille Duval",
      description: "Arbre de démonstration (données fictives).",
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  const placeIds = new Map<string, string>();
  for (const [name, department, region, latitude, longitude] of PLACES) {
    const p = await prisma.place.create({
      data: { treeId: main.id, name, department, region, country: "France", latitude, longitude },
    });
    placeIds.set(name, p.id);
  }
  const localPlace = (lineage: string[]) => placeIds.get(pick(lineage))!;

  type Created = { id: string; sex: Sex; surname: string; birthYear: number; region: string[] };

  async function person(
    sex: Sex,
    surname: string,
    birthYear: number,
    region: string[],
    opts: { living?: boolean; given?: string } = {},
  ): Promise<Created> {
    const given = opts.given ?? (sex === "MALE" ? pick(MALE) : pick(FEMALE));
    const living = opts.living ?? birthYear > 1945;
    const p = await prisma.person.create({
      data: {
        treeId: main.id,
        givenName: rand() < 0.3 && birthYear < 1900 ? `${given} ${sex === "MALE" ? pick(MALE) : pick(FEMALE)}` : given,
        surname,
        sex,
        isLiving: living,
        notes: rand() < 0.2 ? `Note de recherche : registres consultés aux Archives départementales.` : null,
        createdById: user.id,
      },
    });
    const ev = async (type: EventType, year: number, extra: { description?: string; qualifier?: "EXACT" | "ABOUT" } = {}) =>
      prisma.event.create({
        data: {
          treeId: main.id,
          personId: p.id,
          type,
          date: new Date(Date.UTC(year, between(0, 11), between(1, 28))),
          dateQualifier: extra.qualifier ?? "EXACT",
          placeId: localPlace(region),
          description: extra.description,
          createdById: user.id,
        },
      });
    await ev("BIRTH", birthYear, { qualifier: birthYear < 1780 && rand() < 0.5 ? "ABOUT" : "EXACT" });
    if (birthYear < 1880 && rand() < 0.6) await ev("BAPTISM", birthYear);
    if (birthYear < 1950 && rand() < 0.7) await ev("OCCUPATION", birthYear + between(18, 30), { description: pick(JOBS) });
    if (birthYear > 1860 && birthYear < 1930 && sex === "MALE" && rand() < 0.5) {
      await ev("MILITARY_SERVICE", birthYear + 20, { description: "Classe " + (birthYear + 20) });
    }
    if (rand() < 0.3) await ev("RESIDENCE", birthYear + between(25, 50));
    if (!living) {
      const dy = Math.min(birthYear + between(35, 88), 2024);
      await ev("DEATH", dy);
      if (rand() < 0.5) await ev("BURIAL", dy);
    }
    return { id: p.id, sex, surname, birthYear, region };
  }

  async function union(a: Created, b: Created, year: number) {
    const f = await prisma.family.create({
      data: { treeId: main.id, type: "MARRIAGE", spouseAId: a.id, spouseBId: b.id, createdById: user.id },
    });
    await prisma.event.create({
      data: {
        treeId: main.id,
        familyId: f.id,
        type: "MARRIAGE",
        date: new Date(Date.UTC(year, between(0, 11), between(1, 28))),
        placeId: localPlace(b.region),
        createdById: user.id,
      },
    });
    return f.id;
  }

  async function children(familyId: string, father: Created, from: number, n: number, region: string[]) {
    const out: Created[] = [];
    for (let i = 0; i < n; i++) {
      const c = await person(rand() < 0.5 ? "MALE" : "FEMALE", father.surname, from + i * between(1, 3), region);
      await prisma.familyChild.create({ data: { familyId, childId: c.id } });
      out.push(c);
    }
    return out;
  }

  const regions = [
    ["Clermont-Ferrand", "Riom", "Thiers"],
    ["Limoges", "Bussière-Galant", "Brive-la-Gaillarde", "Tulle"],
    ["Alvignac", "Cahors", "Aurillac"],
    ["Le Puy-en-Velay", "Moulins", "Lyon"],
  ];

  // Ascendance : on remonte 6 générations depuis la racine, en complétant
  // une partie des branches seulement, comme dans un vrai arbre.
  const root = await person("MALE", "Duval", 1988, ["Clermont-Ferrand"], { living: true, given: "Lucas" });

  async function ancestors(child: Created, depth: number) {
    if (depth === 0 || rand() < 0.05 * (6 - depth)) return;
    const y = child.birthYear - between(24, 34);
    const region = rand() < 0.7 ? child.region : pick(regions);
    const father = await person("MALE", child.surname, y, region);
    const mother = await person("FEMALE", pick(SURNAMES.filter((s) => s !== child.surname)), y + between(-2, 5), pick(regions));
    const fid = await union(father, mother, child.birthYear - between(1, 3));
    await prisma.familyChild.create({ data: { familyId: fid, childId: child.id } });
    // Frères et sœurs
    if (rand() < 0.75) await children(fid, father, child.birthYear + between(2, 3), between(1, 4), region);
    await ancestors(father, depth - 1);
    await ancestors(mother, depth - 1);
  }
  await ancestors(root, 6);

  // Descendance de la racine
  const spouse = await person("FEMALE", "Lemoine", 1990, ["Lyon"], { living: true, given: "Camille" });
  const fRoot = await union(root, spouse, 2015);
  await children(fRoot, root, 2016, 2, ["Clermont-Ferrand"]);

  await prisma.tree.update({ where: { id: main.id }, data: { rootPersonId: root.id } });

  // Petit second arbre, pour tester le multi-arbres.
  const second = await prisma.tree.create({
    data: {
      name: "Branche Lemoine",
      description: "Recherches sur la famille de Camille.",
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  const camille = await prisma.person.create({
    data: { treeId: second.id, givenName: "Camille", surname: "Lemoine", sex: "FEMALE", isLiving: true, createdById: user.id },
  });
  await prisma.tree.update({ where: { id: second.id }, data: { rootPersonId: camille.id } });

  const count = await prisma.person.count({ where: { treeId: main.id } });
  console.log(`Arbre « Famille Duval » : ${count} personnes. Arbre « Branche Lemoine » : 1 personne.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
