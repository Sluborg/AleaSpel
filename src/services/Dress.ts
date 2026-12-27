import type { AssetEntry } from '../data/assets';
import { covers, itemRule, layerOfCategory } from '../data/wardrobe';
import type { WornItem } from './SaveService';

// Puts an item on a look, for Garderob and for trying on in Butiken. Clipping rules: the item takes
// off what it excludes, and anything that excludes it comes off (a dress replaces tops, a top
// takes off the dress).
export function putOn(
  look: Record<string, WornItem>,
  item: AssetEntry,
  tint: number | undefined,
): void {
  const layer = layerOfCategory(item.category);
  if (!layer) return;
  look[layer] = item.tintable && tint !== undefined ? { item: item.id, tint } : { item: item.id };
  const rule = itemRule(item.id);
  for (const l of rule?.excludes ?? []) delete look[l];
  for (const [l, w] of Object.entries(look)) {
    if (l === layer) continue;
    const other = itemRule(w.item);
    if (
      other?.excludes?.includes(layer) ||
      rule?.excludesItem?.test(w.item) ||
      other?.excludesItem?.test(item.id)
    )
      delete look[l];
  }
}

// The same with something new, which must show: what would hide it comes off too.
export function tryOn(look: Record<string, WornItem>, item: AssetEntry, tint?: number): void {
  putOn(look, item, tint);
  for (const [l, w] of Object.entries(look)) if (covers(w.item, item.id)) delete look[l];
}
