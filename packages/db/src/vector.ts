import { customType } from 'drizzle-orm/pg-core';

// pgvector custom type. Until Drizzle ships a first-class vector column,
// this is the community-standard pattern.
export const vector = customType<{
  data: number[];
  driverData: string;
  config: { dimensions: number };
}>({
  dataType(config) {
    return `vector(${String(config?.dimensions ?? 1536)})`;
  },
  toDriver(value: number[]): string {
    return `[${value.join(',')}]`;
  },
  fromDriver(value: string): number[] {
    return JSON.parse(value) as number[];
  },
});
