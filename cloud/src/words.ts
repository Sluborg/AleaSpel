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
  'sun',
  'trophy',
  'medal',
  'present',
  'party',
  'paw',
  'flower',
  'cookie',
];

// Never shown to others, wherever in a word they stand.
const ANYWHERE =
  'fitta fuck kuken kukhuvud knull slyna horunge bitch nigger nigga hitler penis vagina bajskorv jävl jävel satan helvete idiot asshole dickhead pussy whore cunt suicide våldta'.split(
    ' ',
  );
// Bad on their own, but part of ordinary names too (Thora, Nazira, Minne Gerda).
const ALONE =
  'kuk kukar hora horan horor nazi neger porr porn rape slut cp bög bögar bajs runk runka sex dick cock ass shit fan mord död dö hata mobba ful fet äcklig äckel dum'.split(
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

// Finds "fuuuck" too. A word that must stand alone may not have just one consonant doubled: that is
// often another word (hata and Hatta, rape and Rappe).
const loose = (words: string[], alone: boolean) =>
  words
    .map((word) =>
      word.replace(/(.)\1*/g, (run, c: string) =>
        alone && run.length === 1 && !/[aeiouyåäö]/.test(c)
          ? `(?:${c}|${c}{3,})`
          : `${c}{${run.length},}`,
      ),
    )
    .join('|');
const BAD = new RegExp(`${loose(ANYWHERE, false)}|^(?:${loose(ALONE, true)})$`);

export function isBad(name: string): boolean {
  const low = name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^a-zåäö]/g, (c) => c.normalize('NFD')[0]);
  // A digit may stand for a letter (h0ra) or for nothing (hora1).
  return [low.replace(/[013457@$!]/g, (c) => LOOKALIKE[c]), low.replace(/\d/g, '')].some((text) => {
    const words = text.split(/[^a-zåäö]+/).filter(Boolean);
    // Short pieces after each other may be one word: f u c k.
    const pieces = words.map((w) => (w.length < 4 ? w : ' ')).join('');
    return [...words, ...pieces.split(' ')].some((w) => BAD.test(w));
  });
}

// Letters, spaces and hyphens, and at most a number like the one in Gymnast 1: no telephone numbers,
// and no letters that the list above cannot read.
export const isPlain = (name: string) =>
  /^[a-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017f -]+\d{0,2}$/i.test(name);
