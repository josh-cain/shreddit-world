// Types for importing the seed builder from tests.
import type { NewRace } from '../src/db';

export type SeedRace = Partial<NewRace> & Pick<NewRace, 'slug' | 'name' | 'categories' | 'capacity'> & { demo_riders: number };
export const RACES: SeedRace[];
export function buildSeedSql(races?: SeedRace[], photoKeys?: Set<string> | null): string;
