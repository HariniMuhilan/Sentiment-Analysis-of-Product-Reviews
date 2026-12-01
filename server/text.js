const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'for', 'with', 'in', 'on', 'to', 'by', 'from', 'at',
  'as', 'is', 'are', 'be', 'been', 'being', 'this', 'that', 'these', 'those', 'it', 'its',
  'into', 'over', 'under', 'than', 'then', 'so', 'such', 'via', 'per',
]);

const MAIN_PRODUCT_TERMS = new Set([
  'tv', 'television', 'televisions', 'laptop', 'laptops', 'computer', 'computers', 'monitor',
  'monitors', 'camera', 'cameras', 'headphone', 'headphones', 'earbud', 'earbuds', 'speaker',
  'speakers', 'printer', 'printers', 'vacuum', 'vacuums', 'refrigerator', 'refrigerators',
  'fridge', 'washer', 'washing', 'dryer', 'dishwasher', 'microwave', 'oven', 'stove',
  'blender', 'coffee', 'phone', 'smartphone', 'tablet', 'tablets', 'watch', 'smartwatch',
  'router', 'projector', 'console', 'playstation', 'xbox', 'nintendo', 'purifier', 'heater',
  'fan', 'humidifier', 'toothbrush', 'shaver', 'trimmer', 'straightener', 'curling', 'iron',
  'makeup', 'skincare', 'serum', 'cleanser', 'moisturizer', 'perfume', 'fragrance', 'shoes',
  'sneakers', 'boots', 'dress', 'shirt', 'jacket', 'backpack', 'luggage',
]);

const ACCESSORY_TERMS = new Set([
  'remote', 'remotes', 'mount', 'mounts', 'mounting', 'bracket', 'brackets', 'stand', 'stands',
  'cover', 'covers', 'case', 'cases', 'sleeve', 'sleeves', 'protector', 'protectors', 'cable',
  'cables', 'cord', 'cords', 'adapter', 'adapters', 'charger', 'chargers', 'antenna',
  'antennas', 'replacement', 'replacements', 'compatible', 'filter', 'filters', 'battery',
  'batteries', 'bag', 'bags', 'backpack', 'backpacks', 'strap', 'straps', 'holder', 'holders',
  'dock', 'docks', 'hub', 'hubs', 'keyboard', 'keyboards', 'mouse', 'mice', 'cleaner',
  'cleaners', 'cleaning', 'cloth', 'cloths', 'repair', 'part', 'parts', 'kit', 'kits',
  'accessory', 'accessories', 'lens', 'lenses', 'tripod', 'tripods', 'memory', 'card', 'cards',
  'ink', 'toner', 'cartridge', 'cartridges', 'base', 'bases', 'legs', 'feet', 'caddy',
  'organizer', 'storage', 'carry', 'wall', 'screen', 'hdmi', 'ethernet', 'usb', 'charging',
  'shelf', 'shelves', 'riser', 'risers', 'aerial', 'aerials',
]);

const ACCESSORY_PHRASES = [
  'remote control', 'voice remote', 'universal remote', 'replacement remote', 'replaced remote',
  'remote cover', 'remote holder', 'remote fit', 'remote for', 'tv remote',
  'wall mount', 'tv mount', 'monitor mount', 'mounting bracket', 'wall bracket', 'tv bracket',
  'tv stand', 'tv legs', 'stand base', 'screen protector', 'screen cover',
  'carrying case', 'carry case', 'storage case', 'protective case', 'phone case', 'phone cover',
  'laptop case', 'laptop sleeve', 'camera case', 'keyboard cover', 'lens cap', 'memory card',
  'micro sd', 'microsd', 'sd card', 'hdmi cable', 'audio cable', 'power cable', 'charging cable',
  'tv cable', 'tv antenna', 'tv cover', 'tv case',
  'power adapter', 'ethernet adapter', 'ac adapter', 'charging dock', 'docking station',
  'usb hub', 'replacement part', 'replacement', 'repair kit', 'cleaning cloth',
  'cleaning kit', 'water filter', 'air filter', 'filter replacement', 'ink cartridge',
  'toner cartridge', 'battery organizer', 'battery pack', 'rechargeable battery', 'wall plate',
  'cover assembly', 'door bin', 'gas valve', 'coil kit', 'agitator repair', 'drain pump',
  'lamp door', 'door switch', 'heating element', 'ice maker', 'water inlet', 'belt kit',
  'roller kit', 'vacuum filter', 'vacuum bags', 'vacuum belt', 'brush roll', 'selfie stick',
  'backpack cover', 'backpack strap', 'shoe cover', 'shoe insert', 'makeup brush',
  'eyelash glue', 'nail glue', 'hair brush',
  'tv shelf', 'tv shelves', 'tv riser', 'tv tray', 'tv bench', 'media console',
  'tripod', 'lens', 'accessory', 'organizer', 'caddy',
];

const STREAMING_PATTERN = /\b(fire tv stick|fire tv cube|streaming stick|streaming device|streaming media player|media player|roku express|roku streaming|chromecast|apple tv)\b/;

const COMPATIBILITY_MARKER = /\b(?:compatible\s+with|compatibility\s+with|works?\s+with|fits?|fit\s+for|for|replacement\s+for|designed\s+for|made\s+for)\b/gi;

const ACCESSORY_WORD_PATTERN = /^(?:remote|remotes|mount|mounts|mounting|bracket|brackets|stand|stands|cover|covers|case|cases|cable|cables|adapter|adapters|charger|chargers|antenna|antennas|replacement|filter|filters|battery|batteries|bag|bags|strap|straps|holder|holders|dock|docks|hub|hubs|keyboard|keyboards|mouse|cleaner|cleaners|repair|part|parts|kit|kits|accessory|accessories|lens|lenses|tripod|tripods|cartridge|cartridges)\b/;

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function tokensOf(value) {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(' ') : [];
}

export function stripCompatibilityText(name) {
  const raw = String(name ?? '');
  let lastIndex = -1;
  COMPATIBILITY_MARKER.lastIndex = 0;
  for (const match of raw.matchAll(COMPATIBILITY_MARKER)) {
    if (match.index > 0) lastIndex = match.index;
  }
  if (lastIndex <= 0) return raw;
  return raw.slice(0, lastIndex).trim();
}

export function classifyProductName(name) {
  const normalized = normalizeText(name);
  const streamingMatch = STREAMING_PATTERN.exec(normalized);
  const streamingIndex = streamingMatch ? streamingMatch.index : -1;
  const streaming = streamingIndex >= 0;
  const firstWord = normalized.split(' ')[0] || '';
  const phraseIndex = ACCESSORY_PHRASES.reduce((earliest, phrase) => {
    const index = normalized.indexOf(phrase);
    if (index < 0) return earliest;
    return earliest < 0 ? index : Math.min(earliest, index);
  }, -1);
  const startsAccessory = ACCESSORY_WORD_PATTERN.test(firstWord);
  const hasCompatible = /\bcompatible with\b/.test(normalized);
  const hasMainSignal = /\b(tv|television|smart tv|monitor|laptop|computer|printer|camera|speaker|headphone|vacuum|refrigerator|washer|dryer|dishwasher|microwave|oven|blender|phone|tablet|watch|router|projector|console|purifier|heater|fan)\b/.test(normalized)
    || /\b\d{2,3}\s*(?:inch|class)\b/.test(normalized);
  const withIndex = normalized.indexOf(' with ');
  const accessoryIncludedWithMain = hasMainSignal && withIndex >= 0 && phraseIndex > withIndex;
  // A streaming-device name can mention accessories (e.g. "with voice remote") and
  // an accessory can mention streaming devices in compatibility text. The first
  // strong signal wins: an accessory phrase before the streaming phrase means the
  // listing is an accessory, not a streaming device.
  const accessoryFirst = phraseIndex >= 0 && (streamingIndex < 0 || phraseIndex < streamingIndex);
  const accessory = streaming
    ? (accessoryFirst && !accessoryIncludedWithMain)
    : ((phraseIndex >= 0 || startsAccessory || hasCompatible) && !accessoryIncludedWithMain);
  return {
    normalizedName: normalized,
    primaryName: stripCompatibilityText(name),
    primaryNormalizedName: normalizeText(stripCompatibilityText(name)),
    isAccessory: accessory,
    isStreamingDevice: streaming && !accessory,
  };
}

function splitSegments(raw) {
  const segments = [];
  let buffer = '';
  let inQuote = false;
  for (const char of raw) {
    if (char === '"') {
      if (inQuote) {
        segments.push({ text: buffer, quoted: true });
        buffer = '';
        inQuote = false;
      } else {
        if (buffer.trim()) segments.push({ text: buffer, quoted: false });
        buffer = '';
        inQuote = true;
      }
    } else {
      buffer += char;
    }
  }
  if (buffer.trim()) segments.push({ text: buffer, quoted: false });
  return segments;
}

export function parseSearchQuery(rawInput) {
  const raw = String(rawInput ?? '').trim().slice(0, 120);
  const segments = splitSegments(raw);
  const words = [];
  const phrases = [];
  const seenWords = new Set();
  const orderedTokens = [];

  for (const segment of segments) {
    const normalized = normalizeText(segment.text);
    if (!normalized) continue;
    const tokens = normalized.split(' ').filter((token) => token && !STOPWORDS.has(token));
    if (tokens.length === 0) continue;
    if (segment.quoted && tokens.length >= 2) {
      const text = tokens.join(' ');
      phrases.push({ tokens, text });
      orderedTokens.push(...tokens);
    } else {
      for (const token of tokens) {
        orderedTokens.push(token);
        if (!seenWords.has(token)) {
          seenWords.add(token);
          words.push(token);
        }
      }
    }
  }

  const allTokens = [...new Set(orderedTokens)];
  const explicitAccessory = allTokens.some((token) => ACCESSORY_TERMS.has(token));
  const genericMainProduct = !explicitAccessory && allTokens.some((token) => MAIN_PRODUCT_TERMS.has(token));
  const meaningfulQuery = orderedTokens.join(' ');
  const normalizedQuery = normalizeText(raw);

  return {
    raw,
    normalizedQuery,
    meaningfulQuery,
    words,
    phrases,
    allTokens,
    explicitAccessory,
    genericMainProduct,
    isEmpty: allTokens.length === 0,
    rawEndsWithSpace: /\s$/.test(raw),
  };
}

function ftsToken(token) {
  return `"${token.replace(/"/g, '""')}"`;
}

export function buildFtsQuery(parsed, { prefixLast = false } = {}) {
  const parts = [];
  for (const phrase of parsed.phrases) {
    parts.push(`"${phrase.text}"`);
  }
  for (let index = 0; index < parsed.words.length; index += 1) {
    const word = parsed.words[index];
    const isLast = index === parsed.words.length - 1 && parsed.phrases.length === 0;
    if (prefixLast && isLast && !parsed.rawEndsWithSpace) {
      parts.push(`${ftsToken(word)}*`);
    } else {
      parts.push(ftsToken(word));
    }
  }
  return parts.join(' AND ');
}

export function percent(count, total) {
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.round((count / total) * 1000) / 10;
}

export function average(sum, count) {
  if (!Number.isFinite(sum) || !Number.isFinite(count) || count <= 0) return null;
  return Math.round((sum / count) * 100) / 100;
}

export function formatCategory(value) {
  const map = {
    'All Beauty': 'Beauty',
    Appliances: 'Appliances',
    Electronics: 'Electronics',
    'Smart Home Devices': 'Smart Home',
    Uncategorized: 'Uncategorized',
  };
  return map[value] || value || 'Uncategorized';
}

export { STOPWORDS, MAIN_PRODUCT_TERMS, ACCESSORY_TERMS };
