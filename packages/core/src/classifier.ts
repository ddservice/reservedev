import type { ProductCategory } from '@reserve/contracts';
import { sanitizeUntrustedText } from './security.js';

export interface ClassificationResult {
  category: ProductCategory;
  variantSlug: string;
  confidence: number;
  reason: string;
}

const ACCESSORY_KEYWORDS = [
  'dualsense',
  'controller',
  'portal',
  'pulse',
  'earbuds',
  'headset',
  'disc drive',
  'vertical stand',
  'charging station',
  'console cover',
  'faceplate',
  'remote',
  'access controller',
  'จอย',
  'หูฟัง',
  'แท่นชาร์จ',
  'ขาตั้ง',
  'ฝาครอบ',
  'อุปกรณ์เสริม',
];

const BUNDLE_KEYWORDS = [
  'bundle',
  'ชุดเครื่อง',
  'พร้อมเกม',
  '2 controllers',
  'two controllers',
  'extra controller',
  '+ dualsense',
  '+ ea sports',
  '+ fc 2',
  '+ astro',
  'with game',
  'แถมเกม',
  'แถมจอย',
];

/**
 * Classifies PlayStation product listings into console, bundle, or accessory
 * and maps them to canonical PS5 Thailand variant slugs.
 */
export function classifyPlayStationListing(rawTitle: string, rawUrl = ''): ClassificationResult {
  const title = sanitizeUntrustedText(rawTitle, 250).toLowerCase();
  const url = rawUrl.toLowerCase();
  const combined = `${title} ${url}`;

  const isPs5Pro = /\bps5\s*pro\b|2tb/i.test(combined);
  const isDigital = /digital\s*edition|รุ่นดิจิทัล|825gb|cfi-2\d{3}b|no\s*disc/i.test(combined);

  const variantSlug = isPs5Pro
    ? 'ps5-pro-2tb'
    : isDigital
      ? 'ps5-digital-825gb'
      : 'ps5-standard-1tb';

  const hasConsoleCore = /\bps5\b|playstation\s*5|คอนโซล\s*ps5/i.test(combined);
  const matchedAccessory = ACCESSORY_KEYWORDS.find((kw) => combined.includes(kw));

  if (matchedAccessory && !/\bconsole\b|คอนโซล|bundle|ชุดเครื่อง/i.test(combined)) {
    return {
      category: 'accessory',
      variantSlug,
      confidence: 0.94,
      reason: `Matched accessory keyword "${matchedAccessory}" without standalone console marker`,
    };
  }

  const matchedBundle = BUNDLE_KEYWORDS.find((kw) => combined.includes(kw));
  if (matchedBundle || (hasConsoleCore && matchedAccessory)) {
    return {
      category: 'bundle',
      variantSlug,
      confidence: 0.9,
      reason: `Matched bundle indicator (${matchedBundle ?? matchedAccessory})`,
    };
  }

  if (hasConsoleCore) {
    return {
      category: 'console',
      variantSlug,
      confidence: 0.92,
      reason: `Matched standalone PS5 console (${variantSlug})`,
    };
  }

  return {
    category: 'accessory',
    variantSlug,
    confidence: 0.5,
    reason: 'Defaulted to accessory due to missing console markers',
  };
}
