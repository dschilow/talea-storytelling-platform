/**
 * The story lab's fixed test families and briefs. Every round writes the same scenarios with the same seeds, so a round
 * differs from the last only in the pipeline (prompts, checks, models) and in the writer's own randomness.
 */
export interface LabHero {
  id: string;
  name: string;
  age: number;
  description: string;
  imageUrl: string;
  visualProfile: Record<string, unknown>;
  narrativeProfile: Record<string, unknown>;
}

const hero = (id: string, name: string, age: number, description: string, look: string, dominant: string, traits: string[]): LabHero => ({
  id, name, age, description, imageUrl: '',
  visualProfile: { characterType: 'human', consistentDescriptors: [look] },
  narrativeProfile: { dominantPersonality: dominant, traits },
});

/** Fictional families; their wording mirrors avatars families really create (short, a look, two traits). */
export const FAMILIES: Record<string, LabHero[]> = {
  noraBen: [
    hero('fictional-nora', 'Nora', 8, 'Neugierig, praktisch, manchmal vorschnell. Plant gern und muss Ben zu Wort kommen lassen.', 'girl, brown hair in short pigtails, large round red glasses, yellow raincoat', 'neugierig', ['plant gern alles im Voraus', 'manchmal vorschnell']),
    hero('fictional-ben', 'Ben', 7, 'Beobachtet genau, stellt kurze Fragen, trockener Humor. Möchte mitentscheiden.', 'boy, brown skin, short tightly curled dark hair, blue hoodie', 'ruhig', ['beobachtet genau', 'trockener Humor']),
  ],
  alexanderAdrian: [
    hero('hero-alexander', 'Alexander', 8, 'Ein aufgeweckter Junge mit braunen, zerzausten Haaren, grünen Augen und leicht abstehenden Ohren.', 'boy, messy brown hair, green eyes, light green t-shirt, blue jeans', 'neugierig', ['merkt sich Wege und kleine Beobachtungen', 'schnell und frech, wenn es brenzlig wird']),
    hero('hero-adrian', 'Adrian', 7, 'Ein fröhlicher Junge mit blonden Haaren und blauen Augen, der am liebsten tanzt.', 'boy, blond hair, blue eyes, grey-green t-shirt, jeans', 'herzlich', ['tanzt und bringt andere mit seinem Rhythmus in Bewegung', 'freundlich und direkt']),
  ],
  mila: [
    hero('hero-mila', 'Mila', 6, 'Ein Mädchen mit dunklen Locken und einer Zahnlücke, das am liebsten Regenwürmer rettet und Höhlen aus Decken baut.', 'girl, dark curly hair, gap in her front teeth, red raincoat, green rubber boots', 'schüchtern, aber stur', ['redet mit Tieren, als wären es Menschen', 'gibt nie auf, wenn sie etwas für richtig hält']),
  ],
  lio: [
    hero('hero-lio', 'Lio', 4, 'Ein kleiner Junge mit roten Gummistiefeln, der alles fragt und jeden Stock aufhebt.', 'small boy, short red hair, freckles, striped yellow sweater, red rubber boots', 'fröhlich', ['fragt immer warum', 'sammelt Stöcke und Steine']),
  ],
  emmaJonas: [
    hero('hero-emma', 'Emma', 10, 'Liest heimlich unter der Bettdecke, kennt jedes Sternbild und gibt ungern zu, wenn sie etwas nicht weiß.', 'girl, long dark-blonde braid, round glasses, purple jacket', 'klug', ['liest alles, was sie findet', 'will immer recht haben']),
    hero('hero-jonas', 'Jonas', 9, 'Baut aus Schrott Fahrzeuge und erklärt dabei jedem, wie sie funktionieren.', 'boy, short black hair, dark eyes, orange t-shirt, cargo shorts', 'tüftelig', ['baut aus allem etwas', 'redet viel, wenn er aufgeregt ist']),
  ],
};

export interface LabScenario {
  id: string;
  lane: 'folge' | 'series';
  family: keyof typeof FAMILIES;
  genre: string;
  setting: string;
  ageGroup: '3-5' | '6-8' | '9-12';
  length: 'short' | 'medium' | 'long';
  seriesId?: string;
  episode?: number;
  /** Wizard feelings: humour 2 = "Lachfreude", suspense 2 = "Prickeln". */
  humorLevel: number;
  suspenseLevel: number;
}

export const SCENARIOS: LabScenario[] = [
  // Eigene Geschichte (Talea-Folge, talea-folge-v1)
  { id: 'folge-maerchen-noraben', lane: 'folge', family: 'noraBen', genre: 'fairy_tales', setting: 'fantasy', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 1 },
  { id: 'folge-magie-alexadrian', lane: 'folge', family: 'alexanderAdrian', genre: 'magic', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
  { id: 'folge-tiere-mila', lane: 'folge', family: 'mila', genre: 'animals', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 1 },
  { id: 'folge-abenteuer-noraben', lane: 'folge', family: 'noraBen', genre: 'adventure', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 1, suspenseLevel: 2 },
  { id: 'folge-alltag-alexadrian', lane: 'folge', family: 'alexanderAdrian', genre: 'modern', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 1 },
  { id: 'folge-klein-lio', lane: 'folge', family: 'lio', genre: 'magic', setting: 'varied', ageGroup: '3-5', length: 'medium', humorLevel: 2, suspenseLevel: 1 },
  { id: 'folge-weltraum-emmajonas', lane: 'folge', family: 'emmaJonas', genre: 'scifi', setting: 'varied', ageGroup: '9-12', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
  // Figurenabenteuer (character-series-v1), first episode of each series
  { id: 'serie-tilda-noraben', lane: 'series', family: 'noraBen', seriesId: 'tilda-tueftel', episode: 1, genre: 'adventure', setting: 'mountain', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
  { id: 'serie-blubbert-alexadrian', lane: 'series', family: 'alexanderAdrian', seriesId: 'kapitaen-blubbert', episode: 1, genre: 'adventure', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
  { id: 'serie-nebelfee-mila', lane: 'series', family: 'mila', seriesId: 'nebelfee', episode: 1, genre: 'adventure', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
  { id: 'serie-funkelflug-noraben', lane: 'series', family: 'noraBen', seriesId: 'funkelflug', episode: 1, genre: 'adventure', setting: 'mountain', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
  { id: 'serie-graf-alexadrian', lane: 'series', family: 'alexanderAdrian', seriesId: 'graf-griesgram', episode: 1, genre: 'adventure', setting: 'varied', ageGroup: '6-8', length: 'medium', humorLevel: 2, suspenseLevel: 2 },
];

export const scenarioById = (id: string) => {
  const found = SCENARIOS.find(s => s.id === id);
  if (!found) throw new Error(`Unknown scenario ${id}`);
  return found;
};
