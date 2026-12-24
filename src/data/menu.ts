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
  { scene: 'Home', art: 'place_house', label: 'Huset', x: 190, y: 560, width: 330 },
  { scene: 'Gym', art: 'place_gym', label: 'Gymmet', x: 530, y: 735, width: 350 },
  { scene: 'Pets', art: 'place_pets', label: 'Djuren', x: 185, y: 960, width: 320 },
];

export const MENU_ROW: MenuPlace[] = [
  { scene: 'AvatarEditor', art: 'icon_menu_team', label: 'Mitt lag', x: 220, y: 1212, width: 116 },
  { scene: 'Shop', art: 'icon_menu_shop', label: 'Butiken', x: 500, y: 1212, width: 116 },
];
