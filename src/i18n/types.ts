export type LanguageGroup = 'default' | 'scheduled' | 'regional';

export type LanguageDirection = 'ltr' | 'rtl';

export type ScriptId =
  | 'latin'
  | 'devanagari'
  | 'bengali'
  | 'gujarati'
  | 'gurmukhi'
  | 'kannada'
  | 'malayalam'
  | 'odia'
  | 'tamil'
  | 'telugu'
  | 'arabic'
  | 'ol-chiki'
  | 'meetei-mayek';

export type CoverageTier = 'complete' | 'partial' | 'fallback';

export interface LanguageMeta {
  /** BCP-47 / ISO-639 style identifier */
  code: string;
  /** English display name */
  englishName: string;
  /** Native language name in its standard script */
  nativeName: string;
  /** Compact button label for headers (keep short to prevent overflow) */
  shortLabel: string;
  /** Grouping section in the selector */
  group: LanguageGroup;
  /** Writing script id used for font family selection */
  script: ScriptId;
  /** Human-readable script label */
  scriptLabel: string;
  /** Text direction */
  dir: LanguageDirection;
  /** Extra search aliases (romanized names, alternate spellings, regions) */
  searchKeywords: string[];
  /** Optional short honest note shown inside the selector */
  note?: string;
}

export interface LanguageCoverage {
  translatedKeys: number;
  totalKeys: number;
  percent: number;
  tier: CoverageTier;
}

export interface LanguageWithCoverage extends LanguageMeta {
  coverage: LanguageCoverage;
}
