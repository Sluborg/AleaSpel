import fs from 'node:fs';
const read = (p) => fs.readFileSync(p, 'utf8');
const theme = JSON.parse(read('src/ui/theme.json'));
const entries = JSON.parse(read('public/assets/manifest.json')).assets;
const files = fs.readdirSync('src', { recursive: true }).filter((x) => x.endsWith('.ts'));
const code = Object.fromEntries(files.map((f) => [f, read('src/' + f)]));
// Width and height from a PNG or WebP header.
function imageSize(b) {
  if (b.toString('ascii', 0, 4) !== 'RIFF') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
const assets = entries.map(({ id, file, category, layer, tintable }) => {
  const src = fs.readFileSync('public/assets/' + file);
  const [w, h] = imageSize(src);
  return {
    id,
    file,
    category,
    layer,
    tintable,
    w,
    h,
    kb: Math.ceil(src.length / 1024),
    refs: files.filter((f) => code[f].includes("'" + id + "'") || code[f].includes('"' + id + '"')),
  };
});
if (new Set(assets.map((a) => a.id)).size !== assets.length) throw Error('Dubbla bild-id');
const names = {
  Boot: ['Start', 'Teknik', 'Läser bildlista och koordinater'],
  Preload: ['Laddning', 'Teknik', 'Startbilder och förlopp'],
  MainMenu: ['Kartan', 'Start', 'Platser · gåvor · dagliga stjärnor · medaljer'],
  Sky: ['Stjärnhopp', 'Spel', 'Kartan → studsmattan · fem hopp · resultat'],
  Home: ['Mina hus', 'Rum', 'Kartan → huset · möblera · lager · Lådan · Ute'],
  Garden: ['Trädgården', 'Rum', 'Mina hus → Ute · Bygg · In · Lådan'],
  Clubhouse: ['Klubbstugan', 'Rum', 'Kartan → klubbstugan · fest · prisskåp · Lådan'],
  Gym: ['Mitt gym', 'Rum', 'Kartan → Mitt gym · utrustning · träna'],
  Gift: ['Daglig present', 'Start', 'Kartan → paketet · öppna · belöning'],
  Shop: ['Butiken', 'Start', 'Möbler · gym · kläder · köp'],
  AvatarEditor: ['Mitt lag', 'Studio', 'Kartan → Mitt lag · byt gymnast · namn · tillfällen'],
  Wardrobe: [
    'Garderob och ansikte',
    'Studio',
    'Mitt lag → Garderob eller Ansikte · zoom · färg · före · ångra',
  ],
  Makeup: ['Sminkbordet', 'Studio', 'Ansikte → Smink · rouge · ögon · läppar · ansikte'],
  Pets: [
    'Lagets djur',
    'Djur',
    'Välj djur · skötsel · mat · lek · ' +
      [
        ...code['data/petActivities.ts']
          .split('export interface PetFood')[0]
          .matchAll(/name: ['"]([^'"]+)/g),
      ]
        .map((m) => m[1])
        .join(' · '),
  ],
  MoveLab: ['Rörelselabbet', 'Teknik', 'Håll in loggan på kartan'],
  MinigameHub: ['Tävlingar', 'Spel', 'Grenar · svårighetsgrad · lag'],
  TeamCompetition: ['Tävlingsdag', 'Spel', 'Lag · motståndare · poäng · final'],
  Trampoline: ['Studsmatta', 'Spel', 'Mönster · hopp · resultat'],
  Beam: ['Bom', 'Spel', 'Mönster · balans · resultat'],
  Bars: ['Barr', 'Spel', 'Mönster · sving · resultat'],
  Vault: ['Hopp', 'Spel', 'Mönster · hopp · resultat'],
  OrderGame: ['Sifferhopp, bokstavsjakt och para ihop', 'Spel', 'Tävlingar → ordning och par'],
  TimingGame: ['Pricka rätt', 'Spel', 'Tävlingar → tajmning'],
  ColorMemory: ['Färgminne', 'Spel', 'Tävlingar → färger'],
};
const sceneList = code['main.ts']
  .split(/scene:\s*\[/)[1]
  .split(']')[0]
  .match(/\w+Scene/g);
const screens = sceneList.map((cls) => {
  const file = files.find((f) => f.endsWith('/' + cls + '.ts'));
  const id = code[file].match(/super\(['"]([^'"]+)/)[1];
  const [title, group, details] = names[id] ?? [id, 'Ny', 'Beskrivning saknas'];
  const chain = [];
  let f = file;
  while (f && !chain.includes(f)) {
    chain.push(f);
    const base = code[f].match(/extends (\w+Scene)\b/)?.[1];
    f = files.find((a) => a.endsWith('/' + base + '.ts'));
  }
  if (id === 'Pets') chain.push('scenes/pets/petGames.ts');
  if (group === 'Spel' && chain.some((a) => a.includes('GameScene')))
    chain.push('scenes/minigames/challenges.ts');
  const all = chain.map((a) => code[a]).join('\n');
  return {
    id,
    title,
    group,
    details,
    chain,
    buttons: (all.match(/\bcreateButton\(/g) || []).length,
    custom: (all.match(/\.setInteractive\(/g) || []).length,
    refs: assets.filter((a) => a.refs.some((f) => chain.includes(f))).map((a) => a.id),
  };
});
const out = 'dist/design';
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + '/index.html', read('scripts/design.html'));
fs.writeFileSync(out + '/index.json', JSON.stringify({ theme, screens, assets }, null, 2));
console.log(screens.length, 'scenes,', assets.length, 'assets');
