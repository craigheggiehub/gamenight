import type { GameMeta, PlayMode } from './types';

// The public game library. Every entry here must have a matching server game
// module (a test checks this), so no card is ever decorative.
export const GAME_CATALOG: GameMeta[] = [
  {
    id: 'quiz-night',
    name: 'Quiz Night',
    tagline: 'The flagship gameshow quiz',
    description:
      'Four choices, true or false, mystery clues and closest-answer rounds. Teams take turns, the TV shows the question and the host reveals the answer at the perfect moment.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [10, 25],
    difficulty: 'easy',
    physicalLevel: 'none',
    icon: '🧠',
    accent: '#7C3AED',
    howToPlay: [
      'Teams take turns in rotation. The TV shows the question, the choices and the timer.',
      'The team talks it over and gives one answer before time runs out.',
      'The host taps the answer the team gave (auto scoring) or reveals the answer and marks it right or wrong.',
      'The correct answer and a short explanation appear on the TV at the reveal.',
    ],
    scoring: '10 points for a correct answer. Who Am I? awards 15, 10 or 5 points depending on how many clues were used. Closest Answer gives 10 to the closest team(s).',
    contentTypes: ['quiz-night'],
    contentLabel: 'questions',
    familyFriendly: true,
  },
  {
    id: 'christmas-quiz',
    name: 'Christmas Quiz',
    tagline: 'Seventy-two festive questions for the whole room.',
    description:
      'A Christmas quiz with four choices per question. Teams take turns on Christmas traditions, food, music, films, the Nativity and Santa while the TV shows the question and timer.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 15],
    difficulty: 'easy',
    physicalLevel: 'none',
    icon: '🎄',
    accent: '#16A34A',
    howToPlay: [
      'The TV shows a Christmas question, four choices and the timer. Teams take turns.',
      'The active team talks it over and gives one answer before time runs out.',
      'The host taps the answer the team gave, or reveals the answer and marks it right or wrong.',
      'The correct answer and a short festive fact appear on the TV at the reveal.',
    ],
    scoring: '10 points for a correct answer. Teams take turns in rotation.',
    contentTypes: ['christmas-quiz'],
    contentLabel: 'festive questions',
    familyFriendly: true,
  },
  {
    id: 'reverse-charades',
    name: 'Reverse Charades',
    tagline: 'One guesses. Everyone else acts.',
    description:
      'The whole team acts out a secret prompt while one guessing player tries to work out what it is. The TV never shows the prompt while the round is live.',
    category: 'Acting',
    minPlayers: 3,
    supportsTeams: true,
    supportsIndividual: false,
    supportsTV: true,
    durationMinutes: [10, 20],
    difficulty: 'easy',
    physicalLevel: 'medium',
    icon: '🎭',
    accent: '#EC4899',
    howToPlay: [
      'The guessing player looks away while the acting team views the secret prompt on the phone.',
      'Hide the prompt, give the phone back to the host, and start the 60 second timer.',
      'Everyone except the guesser acts out the prompt. No words from the actors.',
      'Tap "+1 Correct" each time the guesser gets a prompt right, then end the turn.',
    ],
    scoring: '1 point for every correct guess. Teams take turns in rotation.',
    contentTypes: ['reverse-charades'],
    contentLabel: 'prompts',
    familyFriendly: true,
  },
  {
    id: 'christmas-charades',
    name: 'Christmas Charades',
    tagline: 'Totally random festive things to act out.',
    description:
      'A lucky dip of random Christmas prompts. The whole team acts out everything from a runaway sprout to a tangle of fairy lights while one guesser tries to work out what it is. The TV never shows the prompt while the turn is live.',
    category: 'Acting',
    minPlayers: 3,
    supportsTeams: true,
    supportsIndividual: false,
    supportsTV: true,
    durationMinutes: [10, 20],
    difficulty: 'easy',
    physicalLevel: 'medium',
    icon: '✨',
    accent: '#EF4444',
    howToPlay: [
      'Choose the guessing player on the acting team. They must look away and never see the phone.',
      'The acting team views the secret Christmas prompt on the phone, hides it, and returns the phone to the host.',
      'Start the 60 second timer. Everyone except the guesser acts out the prompt together. No words from the actors.',
      'Tap "+1 Correct" each time the guesser gets it right, then end the turn to reveal the prompt on the TV.',
    ],
    scoring: '1 point for every correct guess. Teams take turns in rotation.',
    contentTypes: ['christmas-charades'],
    contentLabel: 'festive prompts',
    familyFriendly: true,
  },
  {
    id: 'telephone-charades',
    name: 'Telephone Charades',
    tagline: 'Watch the meaning drift down the line',
    description:
      'A physical version of the telephone game. One player acts a secret prompt to the next, who acts their interpretation to the next, until the final player guesses the original.',
    category: 'Acting',
    minPlayers: 3,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [10, 15],
    difficulty: 'easy',
    physicalLevel: 'low',
    icon: '☎️',
    accent: '#06B6D4',
    howToPlay: [
      'Choose at least three players and set the order before the first chain.',
      'The phone is passed privately to the first player, who sees the original prompt and hides it.',
      'Act it out for the next player only. That player then acts their interpretation for the next.',
      'The last player guesses the original prompt out loud. The host marks it right or wrong and reveals it on the TV.',
    ],
    scoring: '5 points to the final guesser\'s team for a correct guess. The host can add manual points at any time.',
    contentTypes: ['telephone-charades'],
    contentLabel: 'prompts',
    familyFriendly: true,
  },
  {
    id: 'sound-effects-charades',
    name: 'Sound Effects Charades',
    tagline: 'No words. No gestures. Just noise.',
    description:
      'Players communicate clues using sound alone. Each prompt carries a variation such as no hands, animals only or machine sounds.',
    category: 'Acting',
    minPlayers: 3,
    supportsTeams: true,
    supportsIndividual: false,
    supportsTV: true,
    durationMinutes: [10, 15],
    difficulty: 'easy',
    physicalLevel: 'low',
    icon: '🔊',
    accent: '#F59E0B',
    howToPlay: [
      'One player from the active team views the secret prompt and its variation on the phone, then hides it.',
      'With the timer running, that player makes sound effects only. No words, no gestures.',
      'The team guesses out loud. Tap "+1 Correct" for each right answer.',
      'The TV shows only the timer, the count of correct guesses and the scores.',
    ],
    scoring: '1 point for every correct guess in the time limit.',
    contentTypes: ['sound-effects-charades'],
    contentLabel: 'prompts',
    familyFriendly: true,
  },
  {
    id: 'human-sculptures',
    name: 'Human Sculptures',
    tagline: 'Freeze a masterpiece',
    description:
      'One team builds a living, frozen sculpture of a secret prompt. The other teams race to guess what they have made.',
    category: 'Acting',
    minPlayers: 4,
    supportsTeams: true,
    supportsIndividual: false,
    supportsTV: true,
    durationMinutes: [10, 20],
    difficulty: 'easy',
    physicalLevel: 'medium',
    icon: '🗿',
    accent: '#2DD4BF',
    howToPlay: [
      'The sculpting team privately views the secret prompt and hides the phone.',
      'Preparation timer: arrange players into a frozen pose. No movement once frozen.',
      'Guessing timer: the other teams watch and call out their guesses.',
      'The host picks the team that guessed correctly, or "No correct guess", and the TV reveals the prompt.',
    ],
    scoring: '3 points to a team that guesses correctly, plus 1 point to the sculptors. No points if nobody guesses.',
    contentTypes: ['human-sculptures'],
    contentLabel: 'prompts',
    familyFriendly: true,
  },
  {
    id: 'blankety-blank',
    name: 'Blankety Blank',
    tagline: 'Fill the gap. Match the room.',
    description:
      'The classic fill-the-blank party game. Read a statement with a gap, every team secretly types what they think fits, then the answers are revealed. Teams that think alike score. No made-up popularity numbers.',
    category: 'Wordplay',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [10, 15],
    difficulty: 'easy',
    physicalLevel: 'none',
    icon: '✍️',
    accent: '#60A5FA',
    howToPlay: [
      'Read the fill-the-blank statement on the TV aloud. One team at a time types a secret answer on the host phone. The TV only shows that a team is locked in, never their words.',
      'Match the Majority: every team answers. After the reveal, each team gets 1 point for every OTHER team that wrote the same answer. Capitals, spaces and punctuation do not matter.',
      'Match the Panel: only two teams play each round. The panel team types a secret answer. The challenger team then tries to guess that exact answer: a match gives the challenger 2 points, no match gives the panel 1 point.',
      'Tap Reveal Answers when the answers are in (it also reveals by itself when the last team locks in). Read every answer aloud, then tap Next Statement.',
    ],
    scoring:
      'Match the Majority: 1 point for each other team with the same answer. Example: 3 teams write "pizza" and 1 writes "pasta" — the 3 pizza teams get 2 points each, pasta gets 0. Match the Panel: match = challenger +2, no match = panel +1.',
    contentTypes: ['blankety-blank'],
    contentLabel: 'statements',
    familyFriendly: true,
  },
  {
    id: 'five-second-challenge',
    name: '5 Second Challenge',
    tagline: 'Three answers. Five seconds.',
    description:
      'Read the category during a short pause, then name three things before five seconds run out. Fast, loud and very funny.',
    category: 'Quickfire',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [5, 10],
    difficulty: 'easy',
    physicalLevel: 'none',
    icon: '⏱️',
    accent: '#FB7185',
    howToPlay: [
      'The TV shows a category for a short reading pause: 2 seconds for adults, or 3 seconds when a child is in the session.',
      'When the reading pause ends, the five second countdown starts automatically.',
      'The active player must call out three answers before the timer reaches zero.',
      'The host taps "Three answers!" for 2 points, or "Missed" for no points.',
      'Turns rotate to the next team.',
    ],
    scoring: '2 points for three answers within five seconds.',
    contentTypes: ['five-second-challenge'],
    contentLabel: 'categories',
    familyFriendly: true,
  },
  {
    id: 'categories',
    name: 'Rapid Categories',
    tagline: 'Name as many as you can',
    description:
      'One team, one category and 30 seconds. The host taps for every correct answer while the TV keeps the count.',
    category: 'Quickfire',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 15],
    difficulty: 'easy',
    physicalLevel: 'none',
    icon: '🗂️',
    accent: '#A3E635',
    howToPlay: [
      'The active team gets ready, then the TV shows the category and starts the timer.',
      'The team calls out answers. The host taps "+1" for each correct, unique answer.',
      'When time runs out, the points are added to the team total.',
    ],
    scoring: '1 point for every correct answer. Host judgement is final.',
    contentTypes: ['categories'],
    contentLabel: 'categories',
    familyFriendly: true,
  },
  {
    id: 'odd-one-out',
    name: 'Odd One Out',
    tagline: 'Which one does not belong?',
    description:
      'Four things appear on the TV. One does not fit with the others. Can your team spot the odd one out?',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 12],
    difficulty: 'medium',
    physicalLevel: 'none',
    icon: '🧩',
    accent: '#8B5CF6',
    howToPlay: [
      'The TV shows four items and the timer starts.',
      'The active team chooses the odd one out.',
      'The host taps the team\'s choice. Correct or not, the answer and explanation are revealed.',
    ],
    scoring: '10 points for a correct answer.',
    contentTypes: ['odd-one-out'],
    contentLabel: 'puzzles',
    familyFriendly: true,
  },
  {
    id: 'emoji-decoder',
    name: 'Emoji Decoder',
    tagline: 'Guess the film from the emojis',
    description:
      'A film or show, reduced to a handful of emojis and four possible titles. It is harder than it looks.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 12],
    difficulty: 'medium',
    physicalLevel: 'none',
    icon: '😎',
    accent: '#F59E0B',
    howToPlay: [
      'The TV shows an emoji clue and four possible titles.',
      'The active team chooses one answer before the timer runs out.',
      'The host taps the team\'s choice to reveal the answer.',
    ],
    scoring: '10 points for a correct answer.',
    contentTypes: ['emoji-decoder'],
    contentLabel: 'puzzles',
    familyFriendly: true,
  },
  {
    id: 'character-quiz',
    name: 'Character Quiz',
    tagline: 'Look at the picture. Name the character.',
    description:
      'A picture quiz with four names to choose from. Each round shows one original character from the super heroes, film characters or pocket creatures sets. Only one name is correct.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 12],
    difficulty: 'easy',
    physicalLevel: 'none',
    icon: '🦸',
    accent: '#3B82F6',
    howToPlay: [
      'The TV shows a character picture and four names. Teams take turns in rotation.',
      'The active team looks at the picture and picks one name before the timer runs out.',
      'The host taps the answer the team gave, or reveals the correct character.',
      'The correct name and a short fact appear on the TV at the reveal. Joined phones can also tap a choice.',
    ],
    scoring: '10 points for a correct answer. Only the team that was asked can score.',
    contentTypes: ['character-quiz'],
    contentLabel: 'picture questions',
    familyFriendly: true,
  },
  {
    id: 'guess-the-year',
    name: 'Guess the Year',
    tagline: 'When did it happen?',
    description:
      'A famous event from history, music, film or technology. Four years to choose from, one right answer.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 12],
    difficulty: 'medium',
    physicalLevel: 'none',
    icon: '📅',
    accent: '#06B6D4',
    howToPlay: [
      'The TV shows the event and four possible years.',
      'The active team picks the year they think is correct.',
      'The host taps the team\'s choice. The true year and a short fact are revealed.',
    ],
    scoring: '10 points for a correct answer.',
    contentTypes: ['guess-the-year'],
    contentLabel: 'events',
    familyFriendly: true,
  },
  {
    id: 'fact-or-fiction',
    name: 'Fact or Fiction',
    tagline: 'Surprising statements. True or false?',
    description:
      'A set of strange but real statements. Some are true and some are myths. Teams decide which is which.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 12],
    difficulty: 'medium',
    physicalLevel: 'none',
    icon: '🤯',
    accent: '#EC4899',
    howToPlay: [
      'The TV shows a surprising statement with two choices: True or False.',
      'The active team decides and the host taps their choice.',
      'The TV reveals whether it is a fact or fiction, with an explanation.',
    ],
    scoring: '10 points for a correct answer.',
    contentTypes: ['fact-or-fiction'],
    contentLabel: 'statements',
    familyFriendly: true,
  },
  {
    id: 'higher-or-lower',
    name: 'Higher or Lower',
    tagline: 'One number. Two choices.',
    description:
      'A fact with a number appears on the TV. Is the second thing higher or lower? Play the percentages and trust your instincts.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [8, 12],
    difficulty: 'medium',
    physicalLevel: 'none',
    icon: '📈',
    accent: '#22C55E',
    howToPlay: [
      'The TV shows a fact and a comparison with two choices: Higher or Lower.',
      'The active team picks one before the timer expires.',
      'The host taps their choice to reveal the figures.',
    ],
    scoring: '10 points for a correct answer.',
    contentTypes: ['higher-or-lower'],
    contentLabel: 'comparisons',
    familyFriendly: true,
  },
  {
    id: 'final-showdown',
    name: 'Final Showdown',
    tagline: 'The dramatic wager finale',
    description:
      'The perfect way to end the night. Every team wagers points from their score before a tricky question, then the answer is revealed and the wagers are settled.',
    category: 'Quiz',
    minPlayers: 2,
    supportsTeams: true,
    supportsIndividual: true,
    supportsTV: true,
    durationMinutes: [10, 15],
    difficulty: 'hard',
    physicalLevel: 'none',
    icon: '🏆',
    accent: '#F59E0B',
    howToPlay: [
      'Each team chooses a wager on the controller, up to their current score. The TV shows who has locked in a wager.',
      'The question appears on the TV with the timer running. Teams lock in an answer out loud.',
      'The host reveals the answer, then marks each team right or wrong. Right adds the wager, wrong takes it away.',
    ],
    scoring: 'Wager points: correct answers gain the wager, wrong answers lose it. Championship placement points are added when the game ends.',
    contentTypes: ['final-showdown'],
    contentLabel: 'questions',
    familyFriendly: true,
  },
];

export const GAME_MAP: Record<string, GameMeta> = Object.fromEntries(GAME_CATALOG.map((g) => [g.id, g]));

const HOST_REVEAL_GAMES = new Set(['quiz-night', 'christmas-quiz', 'character-quiz', 'odd-one-out', 'emoji-decoder', 'guess-the-year', 'fact-or-fiction', 'higher-or-lower']);
const HOST_JUDGE_GAMES = new Set(['five-second-challenge', 'categories']);

export interface AnswerRevealInfo {
  /** Short label for game cards and setup. */
  label: string;
  /** True when the answer or prompt appears without the host tapping reveal. */
  automatic: boolean;
  /** Full explanation shown in the game setup sheet. */
  detail: string;
}

/** Explains when answers show on the TV for a game in the selected play mode. */
export function answerRevealFor(gameId: string, playMode: PlayMode): AnswerRevealInfo {
  if (HOST_REVEAL_GAMES.has(gameId)) {
    if (playMode === 'all-playing') {
      return {
        label: 'Answers show automatically',
        automatic: true,
        detail: 'Players can tap a choice on their joined phone. The answer appears on the TV when the timer ends. The host can also tap Reveal Answer early.',
      };
    }
    return {
      label: 'Host must reveal',
      automatic: false,
      detail: 'Players can tap a choice on their joined phone. The answer stays hidden on the TV after the timer ends. The host taps Reveal Answer to show it.',
    };
  }
  if (gameId === 'blankety-blank') {
    return {
      label: 'Answers show automatically',
      automatic: true,
      detail: 'The answers appear on the TV when every team locks in, or when the timer ends. The host can tap Reveal Answers early.',
    };
  }
  if (gameId === 'final-showdown') {
    return {
      label: 'Answer shows at time-up',
      automatic: true,
      detail: 'Players can tap a choice on their joined phone. The answer stays hidden during the question. It shows on the TV when the timer ends, or when the host taps Reveal Answer early.',
    };
  }
  if (HOST_JUDGE_GAMES.has(gameId)) {
    return {
      label: 'Host judges, no reveal',
      automatic: false,
      detail: 'Teams call out their answers. The host marks them right or counts them. There is no hidden answer for the TV to reveal.',
    };
  }
  return {
    label: 'Prompt shows at turn end',
    automatic: true,
    detail: 'The secret prompt stays hidden during play. It appears on the TV in the result when the turn ends or time runs out.',
  };
}

// The stage order used by Smart Game Night playlists.
export const SMART_NIGHT_ORDER = [
  'quiz-night',
  'christmas-quiz',
  'reverse-charades',
  'christmas-charades',
  'blankety-blank',
  'sound-effects-charades',
  'telephone-charades',
  'final-showdown',
  'categories',
  'five-second-challenge',
  'higher-or-lower',
  'guess-the-year',
  'odd-one-out',
  'emoji-decoder',
  'character-quiz',
  'fact-or-fiction',
];

export const SMART_NIGHT_DURATIONS = [30, 45, 60, 90];

export interface PlannedStage {
  gameId: string;
  gameName: string;
  minutes: number;
  rounds: number;
}

export function buildNightPlan(
  minutes: number,
  eligibleGameIds: string[],
  teamCount: number,
  random: boolean,
  rng: () => number = Math.random,
): { title: string; totalMinutes: number; stages: PlannedStage[] } {
  const eligible = SMART_NIGHT_ORDER.filter((id) => eligibleGameIds.includes(id) && GAME_MAP[id]);
  const stageCount = Math.min(minutes <= 30 ? 4 : minutes <= 60 ? 6 : minutes <= 90 ? 7 : 8, eligible.length);
  let pool = [...eligible];
  if (random) {
    // keep quiz first and final showdown last for a good show, shuffle the middle
    const middle = pool.filter((id) => id !== 'quiz-night' && id !== 'final-showdown');
    for (let i = middle.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [middle[i], middle[j]] = [middle[j], middle[i]];
    }
    pool = ['quiz-night', ...middle, 'final-showdown'].filter((id) => eligible.includes(id));
  }
  let chosen: string[];
  if (random && pool.length > stageCount) {
    // always keep the quiz opener and the finale, fill the middle from the shuffled pool
    const hasFinale = pool.includes('final-showdown');
    const opener = pool.includes('quiz-night') ? ['quiz-night'] : [];
    const middlePool = pool.filter((id) => id !== 'quiz-night' && id !== 'final-showdown');
    const middleCount = Math.max(0, stageCount - opener.length - (hasFinale ? 1 : 0));
    chosen = [...opener, ...middlePool.slice(0, middleCount), ...(hasFinale ? ['final-showdown'] : [])];
  } else {
    chosen = pool.slice(0, Math.min(stageCount, pool.length));
  }
  const perStage = Math.max(5, Math.round(minutes / chosen.length));
  const stages: PlannedStage[] = chosen.map((gameId) => {
    const meta = GAME_MAP[gameId];
    let rounds: number;
    if (gameId === 'quiz-night') rounds = Math.max(3, Math.min(10, Math.round(perStage * 0.6)));
    else if (gameId === 'blankety-blank') rounds = Math.max(2, Math.min(6, Math.round(perStage * 0.4)));
    else if (gameId === 'five-second-challenge') rounds = Math.max(4, Math.min(12, Math.round(perStage * 1.2)));
    else if (gameId === 'final-showdown') rounds = 1;
    else if (gameId === 'telephone-charades') rounds = Math.max(1, Math.min(3, Math.round(perStage / 5)));
    else rounds = Math.max(2, Math.min(8, Math.max(2, teamCount)));
    return { gameId, gameName: meta.name, minutes: perStage, rounds };
  });
  const totalMinutes = stages.reduce((sum, s) => sum + s.minutes, 0);
  return {
    title: random ? `Surprise Me: ${minutes} Minutes` : `${minutes}-Minute Party Night`,
    totalMinutes,
    stages,
  };
}

export function eligibleGamesForPlan(meta: GameMeta[], opts: { familyFriendly: boolean; physical: 'all' | 'low' | 'medium'; maxPhysical: 'none' | 'low' | 'medium' | 'high' }): string[] {
  const rank: Record<string, number> = { none: 0, low: 1, medium: 2, high: 3 };
  const max = opts.physical === 'all' ? 3 : opts.physical === 'low' ? 1 : 2;
  return meta
    .filter((g) => g.supportsTeams)
    .filter((g) => (opts.familyFriendly ? g.familyFriendly : true))
    .filter((g) => rank[g.physicalLevel] <= max)
    .map((g) => g.id);
}
