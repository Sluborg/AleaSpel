// Words for friend codes: easy to say, no å ä ö, nothing that can be laughed at.
export const CODE_WORDS =
  'ANKA APELSIN BANAN BLOMMA BOLL BULLE DELFIN DRAKE EKORRE ELEFANT FISK FJUN GLASS GRODA HAMSTER HJORT HUMLA IGLO JORDGUBBE KAKA KANIN KATT KOALA KOMET KORALL LAMA LEMUR LJUS LOTUS MANDEL MELON MINT MOLN MUFFIN NALLE PANDA PINGVIN PLANET POPCORN PUDEL RADISA RAKET REGN ROBOT ROS SAFIR SMULA SOMMAR SPARV STRAND TIGER TULPAN UGGLA UTTER VALP VIOL VULKAN ZEBRA'.split(
    ' ',
  );

// What friends can leave each other. The game draws them (src/data/hellos.ts); the server takes no
// other text.
export const HELLOS = [
  'heart',
  'star',
  'highfive',
  'trophy',
  'present',
  'flower',
  'paw',
  'rainbow',
  'cookie',
  'laugh',
];

// Never shown to others, wherever in a name they stand.
const ANYWHERE =
  'fitta fuck kuken knull slyna horunge bitch nigg neger nazi hitler penis vagina bajskorv jävl satan helvete asshole dickhead pussy whore cunt suicide våldta'.split(
    ' ',
  );
// Bad on their own, but part of ordinary words too.
const ALONE =
  'kuk hora porr porn rape slut cp idiot bög bajs runk sex dick cock ass shit fan mord död dö hata mobba ful fet äcklig äckel dum'.split(
    ' ',
  );

const LOOKALIKE: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

const plain = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[013457@$!]/g, (c) => LOOKALIKE[c]);
const letters = (text: string) => text.replace(/[^a-zåäöéü]/g, '');
const single = (text: string) => text.replace(/(.)\1+/g, '$1');

export function isBad(name: string): boolean {
  const low = plain(name);
  const whole = letters(low);
  const found = (list: string[], word: string) =>
    list.includes(word) || list.some((w) => single(w) === single(word));
  if (ANYWHERE.some((w) => whole.includes(w) || single(whole).includes(single(w)))) return true;
  return [whole, ...low.split(/[^a-zåäöéü]+/)].some((w) => w && found(ALONE, w));
}
