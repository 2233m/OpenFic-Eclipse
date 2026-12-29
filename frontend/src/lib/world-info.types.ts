// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
/**
 * World Info Types
 *
 * 世界书相关类型定义。
 */

// ============================================
// 世界书类型
// ============================================

/** 世界书 */
export interface WorldInfo {
  id: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================
// 世界书条目类型
// ============================================

export interface WorldBook {
  id: string;
  name: string;
  enabled: boolean;
}

export interface Activation {
  group: string;
  group_weight: number;
  group_override: boolean;
  delay: number;
  sticky: number;
  cooldown: number;
  outlet: string;
  exclude_recursion: boolean;
  prevent_recursion: boolean;
  constant: boolean;
  keys: string[];
  secondary: string[];
  logic: number;
  case_sensitive: boolean;
  whole_words: boolean;
  scan: number;
  position: number;
  depth: number;
  role: number;
  order: number;
  probability: number;
}

/** 世界书条目（完整，编辑用） */
export interface WorldInfoEntry {
  id: string;
  worldInfoId: string;
  bookId?: string | null;
  activation?: Activation | null;
  uid: number;
  name: string;
  order: number;
  content: string;
  tokenCount: number;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 世界书条目轻量（列表用，不含 content） */
export interface WorldInfoEntryBrief {
  id: string;
  worldInfoId: string;
  bookId?: string | null;
  activation?: Activation | null;
  uid: number;
  name: string;
  order: number;
  tokenCount: number;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 创建条目请求 */
export interface WorldInfoEntryCreate {
  bookId?: string;
  name: string;
  content?: string;
  tokenCount?: number;
  isEnabled?: boolean;
}

/** 更新条目请求 */
export interface WorldInfoEntryUpdate {
  activation?: Activation;
  name?: string;
  content?: string;
  tokenCount?: number;
  isEnabled?: boolean;
}

/** 条目轻量列表响应 */
export interface WorldInfoEntryBriefListResponse {
  books?: WorldBook[];
  items: WorldInfoEntryBrief[];
  total: number;
}

export interface WorldInfoImportPreviewEntry {
  uid: number;
  name: string;
  contentPreview: string;
  isEnabled: boolean;
}

export interface WorldInfoImportPreviewResponse {
  entryCount: number;
  enabledCount: number;
  entries: WorldInfoImportPreviewEntry[];
}

export type WorldInfoImportMode = "book" | "append" | "overwrite";

export interface WorldInfoImportProgressEvent {
  type: "progress";
  stage: "reading" | "parsing" | "importing_entries";
  progress: number;
  current?: number;
  total?: number;
}

export interface WorldInfoImportCompleteEvent {
  type: "complete";
  book_id?: string | null;
  world_info_id: string;
  imported_count: number;
}

export interface WorldInfoImportErrorEvent {
  type: "error";
  message: string;
}

export type WorldInfoImportEvent =
  | WorldInfoImportProgressEvent
  | WorldInfoImportCompleteEvent
  | WorldInfoImportErrorEvent;

// ============================================
// 搜索类型
// ============================================

export interface WorldInfoEntrySearchMatch {
  lineNumber: number;
  lineText: string;
}

export interface WorldInfoEntrySearchResult {
  entryId: string;
  entryName: string;
  uid: number;
  matches: WorldInfoEntrySearchMatch[];
}

export interface WorldInfoEntrySearchResponse {
  results: WorldInfoEntrySearchResult[];
  totalEntries: number;
  totalMatches: number;
}
