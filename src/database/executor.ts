import { db } from ".";
export type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
