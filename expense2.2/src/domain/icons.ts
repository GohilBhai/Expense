/** Category icons: a built-in set plus any emoji the user types. Stored as plain text in categories.icon. */
export const ICON_LIBRARY = [
  'restaurant', 'cafe', 'pizza', 'beer', 'ice-cream', 'fast-food', 'nutrition', 'wine',
  'cart', 'bag-handle', 'basket', 'shirt', 'gift', 'diamond', 'pricetag', 'storefront',
  'car', 'bus', 'bicycle', 'airplane', 'boat', 'train', 'subway', 'speedometer',
  'home', 'bed', 'bulb', 'flash', 'water', 'flame', 'construct', 'hammer',
  'medkit', 'fitness', 'heart', 'bandage', 'school', 'book', 'library', 'pencil',
  'film', 'game-controller', 'musical-notes', 'headset', 'tv', 'camera', 'ticket', 'football',
  'phone-portrait', 'wifi', 'laptop', 'card', 'cash', 'wallet', 'trending-up', 'briefcase',
  'paw', 'leaf', 'flower', 'sunny', 'umbrella', 'globe', 'people', 'star',
] as const;

export const EMOJI_PALETTE = [
  '🍔', '🍕', '☕', '🛒', '👗', '💄', '🎬', '🎮', '🏠', '💡', '🚗', '⛽',
  '✈️', '🏖️', '💊', '🏥', '📚', '🎓', '🐶', '🐱', '🎁', '🎉', '💍', '👶',
  '📱', '💻', '🧾', '💰', '📈', '🏦', '🧘', '🏋️', '🛠️', '🌳', '🚌', '🍼',
] as const;

/** Ionicons names are plain ASCII; anything else the user chose is an emoji. */
export const isEmojiIcon = (s: string) => [...s].some((ch) => ch.codePointAt(0)! > 0x7f);

/**
 * Keeps the first emoji from whatever was typed or pasted (with its joiners and skin-tone marks).
 * Returns '' when there is no emoji, so letters and digits can never become an icon.
 */
export function cleanEmoji(raw: string): string {
  const chars = [...raw.trim()];
  const isJoin = (c: string) => { const n = c.codePointAt(0)!; return n === 0x200d || n === 0xfe0f || (n >= 0x1f3fb && n <= 0x1f3ff) || (n >= 0xe0020 && n <= 0xe007f); };
  const start = chars.findIndex((c) => c.codePointAt(0)! > 0x7f && !isJoin(c));
  if (start < 0) return '';
  let out = chars[start];
  for (let i = start + 1; i < chars.length; i++) {
    const c = chars[i], prev = chars[i - 1];
    if (isJoin(c)) out += c;
    else if (prev.codePointAt(0) === 0x200d && c.codePointAt(0)! > 0x7f) out += c;
    else if (isRegional(prev) && isRegional(c) && [...out].filter(isRegional).length % 2 === 1) out += c;
    else break;
  }
  return out;
}
const isRegional = (c: string) => { const n = c.codePointAt(0)!; return n >= 0x1f1e6 && n <= 0x1f1ff; };
