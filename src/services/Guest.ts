// A friend's save as it comes from the cloud: another phone wrote it, so nothing in it is trusted.
// Only what this game can draw is let through, the rest gets the usual value.
import { FURNITURE } from '../data/furniture';
import { PET_SPECIES } from '../data/pets';
import { LAYERS } from '../data/wardrobe';
import { OCCASIONS } from '../data/occasions';
import type { AssetManifest } from '../data/assets';
import {
  freshSave,
  SAVE_VERSION,
  upgradeSave,
  type FurnitureItem,
  type Gymnast,
  type Pet,
  type Position,
  type SaveData,
  type Trophy,
  type WornItem,
} from './SaveService';

type Json = Record<string, unknown>;
const row = (x: unknown): Json =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Json) : {};
const rows = (x: unknown, most: number): Json[] =>
  Array.isArray(x) ? x.slice(0, most).map(row) : [];
const number = (x: unknown, least: number, most: number, usual: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(most, Math.max(least, x)) : usual;
const text = (x: unknown, usual: string) =>
  (typeof x === 'string' && x.replace(/\s+/g, ' ').trim().slice(0, 16)) || usual;
const spot = (x: unknown): Position => ({
  x: number(row(x).x, -5000, 5000, 400),
  y: number(row(x).y, -5000, 5000, 900),
});

export function guestSave(raw: unknown, manifest: AssetManifest | undefined): SaveData | 'newer' {
  const given = row(raw);
  if (number(given.version, 0, 1e6, 0) > SAVE_VERSION) return 'newer';
  const from = row(upgradeSave(given));
  const save = freshSave();
  const layers = new Set(LAYERS.map((l) => l.id));
  const layerOf = new Map((manifest?.assets ?? []).map((a) => [a.id, a.layer]));

  const look = (x: unknown): Record<string, WornItem> =>
    Object.fromEntries(
      Object.entries(row(x)).flatMap(([layer, w]): [string, WornItem][] => {
        const { item, tint, amount } = row(w);
        if (!layers.has(layer) || typeof item !== 'string' || layerOf.get(item) !== layer)
          return [];
        return [
          [
            layer,
            {
              item,
              ...(tint !== undefined && { tint: number(tint, 0, 0xffffff, 0xffffff) }),
              ...(amount !== undefined && { amount: number(amount, 0, 1, 1) }),
            },
          ],
        ];
      }),
    );
  const gymnasts = rows(from.gymnasts, 12).map((g, i): Gymnast => ({
    id: `g${i + 1}`,
    name: text(g.name, 'Gymnast'),
    outfit: look(g.outfit),
    looks: Object.fromEntries(
      // Only the looks there are: a missing one falls back to what she wears otherwise.
      OCCASIONS.filter((o) => row(g.looks)[o.id]).map((o) => [o.id, look(row(g.looks)[o.id])]),
    ),
    bests: {},
    levels: {},
  }));
  if (gymnasts.length) save.gymnasts = gymnasts;
  const active = rows(from.gymnasts, 12).findIndex((g) => g.id === from.activeGymnastId);
  save.activeGymnastId = `g${Math.max(0, active) + 1}`;

  const places = row(row(from.clubhouse).pets);
  for (const id of ['gymnast', 'home']) if (places[id]) save.clubhouse.pets[id] = spot(places[id]);
  // In the order they were moved: it says who is in Lagrummet (teamInRoom).
  const team = rows(from.gymnasts, 12).map((g) => g.id);
  for (const id of Object.keys(places))
    if (team.includes(id)) save.clubhouse.pets[`g${team.indexOf(id) + 1}`] = spot(places[id]);
  save.pets = rows(from.pets, 60).flatMap((p, i): Pet[] => {
    const kind = PET_SPECIES.find((s) => s.id === p.species);
    if (!kind) return [];
    const id = `p${i + 1}`;
    if (typeof p.id === 'string' && Object.hasOwn(places, p.id))
      save.clubhouse.pets[id] = spot(places[p.id]);
    const part = (layer: string) =>
      layerOf.get(`pet_${kind.id}_${String(p[layer])}`) === layer ? String(p[layer]) : undefined;
    return [
      {
        id,
        name: text(p.name, kind.name),
        species: kind.id,
        color: number(p.color, 0, 0xffffff, 0xffffff),
        needs: { food: 100, clean: 100, fun: 100 },
        updatedAt: Date.now(),
        traits: {},
        known: [],
        pattern: part('pattern'),
        accessory: part('accessory'),
      },
    ];
  });

  const kinds = new Set(FURNITURE.map((f) => f.id));
  save.furniture = rows(from.furniture, 400)
    .filter((f) => kinds.has(String(f.def)) && !f.stored)
    .map((f, i): FurnitureItem => ({
      uid: `v${i}`,
      def: String(f.def),
      ...spot(f),
      ...(f.z !== undefined && { z: number(f.z, -1e5, 1e5, 0) }),
    }));
  save.team.trophies = rows(row(from.team).trophies, 500)
    .filter((t) => [1, 2, 3].includes(Number(t.place)) && /^\d{4}-\d\d-\d\d$/.test(String(t.date)))
    .map((t) => ({ place: Number(t.place) as Trophy['place'], date: String(t.date) }));
  save.medals = Math.round(number(from.medals, 0, 1e7, 0));
  return save;
}
