"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePersonForCurrentUser } from "@/lib/access";
import { parseFuzzyDate } from "@/lib/dates";
import { PERSON_EVENT_TYPES } from "@/lib/events";
import { EventInputSchema, getOrCreatePlace } from "../_lib/form";

const TYPES = PERSON_EVENT_TYPES.map((t) => t.value) as [string, ...string[]];

const Input = z.object({
  type: z.enum(TYPES),
  description: z
    .string()
    .trim()
    .max(500)
    .transform((s) => s || null),
  notes: z
    .string()
    .trim()
    .max(5000)
    .transform((s) => s || null),
});

export type EventActionResult = { ok: true } | { ok: false; error: string };

/** Creates (no eventId) or updates an event of `personId`. */
export async function savePersonEvent(personId: string, eventId: string | null, formData: FormData): Promise<EventActionResult> {
  const { person, userId } = await requirePersonForCurrentUser(personId);

  const parsed = Input.safeParse({
    type: formData.get("type"),
    description: formData.get("description") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "Type d'événement invalide." };
  const { type, description, notes } = parsed.data;

  const get = (k: string) => formData.get(`event.${k}`) ?? "";
  const ev = EventInputSchema.parse({
    date: get("date"),
    placeText: get("placeText"),
    placeName: get("placeName"),
    placeDepartment: get("placeDepartment"),
    placeRegion: get("placeRegion"),
    placeCountry: get("placeCountry"),
    placeCountryCode: get("placeCountryCode"),
    placeLatitude: get("placeLatitude"),
    placeLongitude: get("placeLongitude"),
  });
  const date = parseFuzzyDate(ev.date);
  const place = await getOrCreatePlace(person.treeId, ev, userId);

  // Birth and death are unique per person: editing "a second birth" would
  // silently hide the first one on every screen.
  if ((type === "BIRTH" || type === "DEATH") && !eventId) {
    const dup = await prisma.event.findFirst({ where: { personId, type: type as "BIRTH" | "DEATH" } });
    if (dup) return { ok: false, error: `Un événement « ${type === "BIRTH" ? "Naissance" : "Décès"} » existe déjà : modifiez-le.` };
  }

  const data = {
    type: type as (typeof PERSON_EVENT_TYPES)[number]["value"],
    date: date.date,
    dateEnd: date.dateEnd,
    dateQualifier: date.qualifier,
    datePrecision: date.precision,
    dateText: date.text,
    placeId: place?.id ?? null,
    description,
    notes,
  };

  if (eventId) {
    const existing = await prisma.event.findFirst({ where: { id: eventId, personId } });
    if (!existing) return { ok: false, error: "Événement introuvable." };
    await prisma.event.update({ where: { id: eventId }, data });
  } else {
    await prisma.event.create({ data: { ...data, treeId: person.treeId, personId, createdById: userId } });
  }

  if (type === "DEATH" && person.isLiving) {
    await prisma.person.update({ where: { id: personId }, data: { isLiving: false, updatedById: userId } });
  } else {
    await prisma.person.update({ where: { id: personId }, data: { updatedById: userId } });
  }

  revalidatePath(`/persons/${personId}`);
  revalidatePath("/tree");
  return { ok: true };
}

export async function deletePersonEvent(personId: string, eventId: string): Promise<EventActionResult> {
  await requirePersonForCurrentUser(personId);
  const existing = await prisma.event.findFirst({ where: { id: eventId, personId } });
  if (!existing) return { ok: false, error: "Événement introuvable." };
  await prisma.event.delete({ where: { id: eventId } });
  revalidatePath(`/persons/${personId}`);
  revalidatePath("/tree");
  return { ok: true };
}
