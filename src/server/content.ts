import fs from 'node:fs';
import path from 'node:path';
import { CHILD_AGE_GROUPS, type ContentItem, type Difficulty } from '../shared/types';

export interface ContentPack {
  pack: string;
  version: string;
  items: ContentItem[];
}

export interface ValidationIssue {
  index?: number;
  id?: string;
  field: string;
  message: string;
}

export function validateContentItem(item: unknown, index?: number): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (field: string, message: string) =>
    issues.push({ index, id: typeof (item as any)?.id === 'string' ? (item as any).id : undefined, field, message });
  if (!item || typeof item !== 'object') {
    add('item', 'Item must be an object');
    return issues;
  }
  const it = item as Partial<ContentItem>;
  if (typeof it.id !== 'string' || !it.id.trim()) add('id', 'Missing id');
  if (typeof it.gameType !== 'string' || !it.gameType.trim()) add('gameType', 'Missing gameType');
  if (typeof it.category !== 'string' || !it.category.trim()) add('category', 'Missing category');
  if (!['easy', 'medium', 'hard'].includes(it.difficulty as string)) add('difficulty', 'difficulty must be easy, medium or hard');
  if (typeof it.prompt !== 'string' || !it.prompt.trim()) add('prompt', 'Missing prompt');
  if (it.choices !== undefined) {
    if (!Array.isArray(it.choices) || it.choices.length < 2 || it.choices.some((c) => typeof c !== 'string' || !c.trim())) {
      add('choices', 'choices must be an array of at least two non-empty strings');
    } else if (new Set(it.choices.map((c) => c.trim().toLowerCase())).size !== it.choices.length) {
      add('choices', 'choices must be unique');
    }
  }
  if (it.format === 'multiple-choice' || it.format === 'true-false' || it.format === 'who-am-i' || it.format === 'higher-or-lower' || it.format === 'closest-answer') {
    if (it.format === 'multiple-choice') {
      if (!it.choices || !Array.isArray(it.choices) || it.choices.length < 2) add('choices', 'multiple-choice needs choices');
      if (typeof it.correctAnswer !== 'string' || !it.choices?.includes(it.correctAnswer)) add('correctAnswer', 'correctAnswer must be one of the choices');
    }
    if (it.format === 'true-false' && !['true', 'false'].includes(String(it.correctAnswer).toLowerCase())) add('correctAnswer', "true-false correctAnswer must be 'true' or 'false'");
    if (it.format === 'who-am-i') {
      if (!Array.isArray(it.clues) || it.clues.length < 2) add('clues', 'who-am-i needs at least two clues');
      if (typeof it.correctAnswer !== 'string' || !it.correctAnswer.trim()) add('correctAnswer', 'who-am-i needs a correctAnswer');
    }
    if (it.format === 'closest-answer' && typeof it.numericAnswer !== 'number') add('numericAnswer', 'closest-answer needs a numericAnswer');
    if (it.format === 'higher-or-lower' && typeof it.prompt === 'string' && /\([^)]*\d[^)]*\)/.test(it.prompt)) {
      add('prompt', 'higher-or-lower prompt must not give the comparison value in brackets — it gives the answer away');
    }
    if ((it.gameType === 'quiz-night' || it.gameType === 'christmas-quiz') && it.format === 'multiple-choice' && typeof it.prompt === 'string' && typeof it.correctAnswer === 'string') {
      const promptText = it.prompt.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const answerText = it.correctAnswer.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (answerText.length >= 4) {
        const escaped = answerText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(^| )${escaped}s?( |$)`).test(promptText)) {
          add('prompt', 'multiple-choice prompt must not contain the correct answer');
        }
      }
    }
  }
  if (it.format === undefined && it.correctAnswer !== undefined && it.choices && !it.choices.includes(it.correctAnswer)) {
    add('correctAnswer', 'correctAnswer must be one of the choices');
  }
  if (it.ageGroups !== undefined) {
    if (!Array.isArray(it.ageGroups) || it.ageGroups.length === 0) {
      add('ageGroups', 'ageGroups must be a non-empty array of child age bands');
    } else if (it.ageGroups.some((g) => !CHILD_AGE_GROUPS.includes(g))) {
      add('ageGroups', 'ageGroups values must be 5-7, 8-10 or 11-13');
    } else if (new Set(it.ageGroups).size !== it.ageGroups.length) {
      add('ageGroups', 'ageGroups must be unique');
    }
  }
  if (it.survey) {
    if (!Array.isArray(it.survey.answers) || it.survey.answers.length === 0) add('survey.answers', 'survey needs answers');
    if (typeof it.survey.source !== 'string' || !it.survey.source.trim()) add('survey.source', 'survey needs a source for provenance');
  }
  if (it.media !== undefined) {
    if (!it.media || typeof it.media !== 'object') {
      add('media', 'media must be an object with a type and url');
    } else {
      if (it.media.type !== 'image' && it.media.type !== 'audio') add('media.type', 'media.type must be image or audio');
      if (typeof it.media.url !== 'string' || !/^(\/|https?:\/\/)/.test(it.media.url.trim())) {
        add('media.url', 'media.url must start with / or http(s)://');
      }
      if (it.media.alt !== undefined && typeof it.media.alt !== 'string') add('media.alt', 'media.alt must be text');
    }
  }
  if (it.gameType === 'character-quiz') {
    if (it.format !== 'multiple-choice') add('format', 'character-quiz must use multiple-choice');
    if (!Array.isArray(it.choices) || it.choices.length !== 4) add('choices', 'character-quiz needs exactly four choices');
    if (!it.media || it.media.type !== 'image' || typeof it.media.url !== 'string' || !it.media.url.trim()) {
      add('media', 'character-quiz needs an image in media');
    }
    if (typeof it.correctAnswer === 'string' && typeof it.media?.alt === 'string' && it.media.alt.toLowerCase().includes(it.correctAnswer.toLowerCase())) {
      add('media.alt', 'media.alt must not give away the correct answer');
    }
  }
  if (typeof it.explanation !== 'string' || !it.explanation.trim()) {
    if (it.gameType === 'quiz-night' || it.gameType === 'christmas-quiz' || it.gameType === 'character-quiz' || it.gameType === 'fact-or-fiction' || it.gameType === 'guess-the-year' || it.gameType === 'odd-one-out') {
      add('explanation', 'factual quiz content needs an explanation');
    }
  }
  return issues;
}

export function validateContentItems(items: unknown[]): { accepted: ContentItem[]; rejected: ValidationIssue[] } {
  const accepted: ContentItem[] = [];
  const rejected: ValidationIssue[] = [];
  const seenIds = new Set<string>();
  const seenPrompts = new Set<string>();
  const promptText = (value: string) => value.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\p{Extended_Pictographic}]+/gu, ' ').trim();
  const key = (it: ContentItem) => `${it.gameType}::${promptText(it.prompt)}${it.format === 'who-am-i' ? '::' + promptText(it.correctAnswer ?? '') : ''}`;
  // Prompts are unique within each audience: adult/general content and each child age group.
  // The same simple prompt can appear for different age groups, because those pools are used separately.
  const audiences = (it: ContentItem) => (Array.isArray(it.ageGroups) && it.ageGroups.length > 0 ? [...it.ageGroups].sort() : ['adult']);
  items.forEach((raw, index) => {
    const issues = validateContentItem(raw, index);
    if (issues.length === 0) {
      const it = raw as ContentItem;
      if (seenIds.has(it.id)) issues.push({ index, id: it.id, field: 'id', message: 'Duplicate id' });
      const promptKeys = audiences(it).map((aud) => `${aud}::${key(it)}`);
      if (promptKeys.some((k) => seenPrompts.has(k))) issues.push({ index, id: it.id, field: 'prompt', message: 'Duplicate prompt' });
      if (issues.length === 0) {
        seenIds.add(it.id);
        for (const k of promptKeys) seenPrompts.add(k);
        accepted.push(it);
        return;
      }
    }
    rejected.push(...issues);
  });
  return { accepted, rejected };
}

export interface ContentOverride {
  id: string;
  deactivated: boolean;
  flagged: boolean;
  note?: string;
  updatedAt: number;
}

export interface PickedContent {
  item: ContentItem;
  exhausted: boolean;
}

export class ContentStore {
  private baseItems: ContentItem[] = [];
  private adminItems = new Map<string, ContentItem>();
  private overrides = new Map<string, ContentOverride>();
  private derivedFinal: ContentItem[] = [];

  loadFromDir(dir: string): void {
    const items: ContentItem[] = [];
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
      for (const file of files) {
        const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
        const packItems: ContentItem[] = Array.isArray(raw) ? raw : Array.isArray(raw.items) ? raw.items : [];
        for (const item of packItems) items.push(item);
      }
    }
    this.baseItems = items;
    this.rebuildDerived();
  }

  loadItems(items: ContentItem[]): void {
    this.baseItems = items;
    this.rebuildDerived();
  }

  setAdminData(items: ContentItem[], overrides: ContentOverride[]): void {
    this.adminItems = new Map(items.map((i) => [i.id, i]));
    this.overrides = new Map(overrides.map((o) => [o.id, o]));
  }

  private rebuildDerived(): void {
    // Use the dedicated Final Showdown pack when one is loaded. Older or custom
    // content sets without one fall back to the hardest Quiz Night questions.
    if (this.baseItems.some((i) => i.gameType === 'final-showdown')) {
      this.derivedFinal = [];
      return;
    }
    // Fallback: derive from the hardest multiple-choice questions in the quiz pack.
    const quiz = this.baseItems.filter((i) => i.gameType === 'quiz-night' && i.format === 'multiple-choice');
    const hard = quiz.filter((i) => i.difficulty === 'hard');
    const source = hard.length >= 8 ? hard : quiz;
    this.derivedFinal = source.map((q) => ({
      ...q,
      id: `final-${q.id}`,
      gameType: 'final-showdown',
      category: q.category,
      tags: [...(q.tags ?? []), 'final-showdown'],
    }));
  }

  private mergedItems(includeDeactivated: boolean): ContentItem[] {
    const merged = new Map<string, ContentItem>();
    for (const item of [...this.baseItems, ...this.derivedFinal]) merged.set(item.id, item);
    for (const [id, item] of this.adminItems) merged.set(id, item);
    for (const [id, ov] of this.overrides) {
      if (ov.deactivated && !includeDeactivated) merged.delete(id);
    }
    return [...merged.values()];
  }

  allItems(): ContentItem[] {
    return this.mergedItems(false);
  }

  /** Every loaded item, including hidden ones. Used only by the admin console. */
  allItemsIncludingDeactivated(): ContentItem[] {
    return this.mergedItems(true);
  }

  byType(gameType: string): ContentItem[] {
    return this.allItems().filter((i) => i.gameType === gameType);
  }

  stats(): Record<string, number> {
    const stats: Record<string, number> = {};
    for (const item of this.allItems()) stats[item.gameType] = (stats[item.gameType] ?? 0) + 1;
    return stats;
  }

  verifiedSurveyCount(): number {
    return this.byType('blankety-blank').filter((i) => i.survey && i.survey.source).length;
  }

  pick(
    gameType: string,
    opts: { excludeIds?: Set<string> | string[]; predicate?: (item: ContentItem) => boolean; rng?: () => number } = {},
  ): PickedContent | null {
    const rng = opts.rng ?? Math.random;
    const exclude = opts.excludeIds instanceof Set ? opts.excludeIds : new Set(opts.excludeIds ?? []);
    const pool = this.byType(gameType).filter((i) => (opts.predicate ? opts.predicate(i) : true));
    if (pool.length === 0) return null;
    const unused = pool.filter((i) => !exclude.has(i.id));
    const candidates = unused.length > 0 ? unused : pool;
    const item = candidates[Math.floor(rng() * candidates.length)];
    return { item, exhausted: unused.length === 0 };
  }

  get(id: string): ContentItem | undefined {
    return this.allItems().find((i) => i.id === id);
  }

  /** Lookup that still finds a hidden item, so an admin override can restore it. */
  getAny(id: string): ContentItem | undefined {
    return this.allItemsIncludingDeactivated().find((i) => i.id === id);
  }

  getOverrides(): ContentOverride[] {
    return [...this.overrides.values()];
  }

  getAdminItems(): ContentItem[] {
    return [...this.adminItems.values()];
  }
}

export function difficultyMatches(itemDifficulty: Difficulty, pref: string): boolean {
  return pref === 'mixed' || itemDifficulty === pref;
}
