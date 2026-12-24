// The places on the main menu: buildings on the meadow, and the row at the bottom. `x`, `y` is the
// middle of the name sign, `width` how wide the picture is drawn. A row here is all a place needs.
export interface MenuPlace {
  scene: string;
  label: string;
  art: string; // manifest id
  x: number;
  y: number;
  width: number;
}

// Farthest away first: a building further down stands in front.
export const MEADOW_PLACES: MenuPlace[] = [
  { scene: 'Home', art: 'place_house', label: 'Hus', x: 190, y: 560, width: 330 },
  { scene: 'Gym', art: 'place_gym', label: 'Gym', x: 530, y: 735, width: 350 },
  { scene: 'Pets', art: 'place_pets', label: 'Djur', x: 185, y: 960, width: 320 },
];

// Vänner needs the cloud (services/Cloud.ts); a build without its address has no such place.
const ROW = [
  { scene: 'AvatarEditor', art: 'icon_menu_team', label: 'Lag', width: 116 },
  ...(import.meta.env?.VITE_CLOUD_URL
    ? [{ scene: 'Friends', art: 'icon_heart', label: 'Vänner', width: 96 }]
    : []),
  { scene: 'Shop', art: 'icon_menu_shop', label: 'Butik', width: 116 },
];
export const ROW_STEP = ROW.length > 2 ? 190 : 280;
export const MENU_ROW: MenuPlace[] = ROW.map((place, i) => ({
  ...place,
  x: 360 + (i - (ROW.length - 1) / 2) * ROW_STEP,
  y: 1212,
}));
