import { get, set } from 'idb-keyval';
import type { Workspace } from './model';

const localKey = 'spark-os:prototype:v1';
export const load = () => get<Workspace>(localKey);
export const save = (value: Workspace) => set(localKey, value);

export const readLocal = (key: string) => get<unknown>(key);
export const writeLocal = (key: string, value: unknown) => set(key, value);
