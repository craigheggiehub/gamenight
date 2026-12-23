import { GAME_CATALOG, GAME_MAP } from '../../shared/gameCatalog';
import type { GameModule } from '../engine/types';
import { createCharadeModule } from './charades';
import { createBlanketyModule } from './blankety';
import { createChoiceQuizModule } from './choice-quiz';
import { createFinalShowdownModule } from './final-showdown';
import { createCategoriesModule, createFiveSecondModule } from './quickfire';
import { createTelephoneModule } from './telephone';

function meta(id: string) {
  const m = GAME_MAP[id];
  if (!m) throw new Error(`Missing catalog entry for game "${id}"`);
  return m;
}

function buildRegistry(): Record<string, GameModule> {
  const modules: GameModule[] = [
    createChoiceQuizModule({
      id: 'quiz-night',
      meta: meta('quiz-night'),
      contentTypes: ['quiz-night'],
      formatSpecs: [
        { id: 'multiple-choice', label: 'Multiple Choice', kind: 'choice' },
        { id: 'true-false', label: 'True or False', kind: 'choice' },
        { id: 'who-am-i', label: 'Who Am I?', kind: 'clues' },
        { id: 'higher-or-lower', label: 'Higher or Lower', kind: 'choice' },
        { id: 'closest-answer', label: 'Closest Answer', kind: 'closest' },
      ],
    }),
    createChoiceQuizModule({
      id: 'christmas-quiz',
      meta: meta('christmas-quiz'),
      contentTypes: ['christmas-quiz'],
      formatSpecs: [{ id: 'multiple-choice', label: 'Multiple Choice', kind: 'choice' }],
    }),
    createCharadeModule({ id: 'reverse-charades', meta: meta('reverse-charades'), variant: 'reverse-charades', contentType: 'reverse-charades' }),
    createCharadeModule({ id: 'christmas-charades', meta: meta('christmas-charades'), variant: 'christmas-charades', contentType: 'christmas-charades' }),
    createCharadeModule({ id: 'sound-effects-charades', meta: meta('sound-effects-charades'), variant: 'sound-effects-charades', contentType: 'sound-effects-charades' }),
    createCharadeModule({ id: 'human-sculptures', meta: meta('human-sculptures'), variant: 'human-sculptures', contentType: 'human-sculptures' }),
    createTelephoneModule(meta('telephone-charades')),
    createBlanketyModule(meta('blankety-blank')),
    createFiveSecondModule(meta('five-second-challenge')),
    createCategoriesModule(meta('categories')),
    createChoiceQuizModule({
      id: 'odd-one-out',
      meta: meta('odd-one-out'),
      contentTypes: ['odd-one-out'],
      formatSpecs: [{ id: 'multiple-choice', label: 'Odd One Out', kind: 'choice' }],
    }),
    createChoiceQuizModule({
      id: 'emoji-decoder',
      meta: meta('emoji-decoder'),
      contentTypes: ['emoji-decoder'],
      formatSpecs: [{ id: 'multiple-choice', label: 'Emoji Decoder', kind: 'choice' }],
    }),
    createChoiceQuizModule({
      id: 'character-quiz',
      meta: meta('character-quiz'),
      contentTypes: ['character-quiz'],
      formatSpecs: [{ id: 'multiple-choice', label: 'Picture Choice', kind: 'choice' }],
    }),
    createChoiceQuizModule({
      id: 'guess-the-year',
      meta: meta('guess-the-year'),
      contentTypes: ['guess-the-year'],
      formatSpecs: [{ id: 'multiple-choice', label: 'Guess the Year', kind: 'choice' }],
    }),
    createChoiceQuizModule({
      id: 'fact-or-fiction',
      meta: meta('fact-or-fiction'),
      contentTypes: ['fact-or-fiction'],
      formatSpecs: [{ id: 'true-false', label: 'Fact or Fiction', kind: 'choice' }],
    }),
    createChoiceQuizModule({
      id: 'higher-or-lower',
      meta: meta('higher-or-lower'),
      contentTypes: ['higher-or-lower'],
      formatSpecs: [{ id: 'higher-or-lower', label: 'Higher or Lower', kind: 'choice' }],
    }),
    createFinalShowdownModule(meta('final-showdown')),
  ];
  const registry: Record<string, GameModule> = {};
  for (const m of modules) registry[m.id] = m;
  return registry;
}

export const GAME_MODULES: Record<string, GameModule> = buildRegistry();

export function assertCatalogMatchesRegistry(): void {
  const registered = Object.keys(GAME_MODULES).sort();
  const catalog = GAME_CATALOG.map((g) => g.id).sort();
  if (JSON.stringify(registered) !== JSON.stringify(catalog)) {
    throw new Error(`Game catalog and modules are out of sync.\nCatalog: ${catalog.join(', ')}\nModules: ${registered.join(', ')}`);
  }
}
