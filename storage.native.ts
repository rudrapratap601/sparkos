import database from 'expo-sqlite/kv-store';
import type { Workspace } from './model';

const localKey = 'spark-os:prototype:v1';
export async function load(): Promise<Workspace | undefined> {
  const raw = await database.getItem(localKey);
  return raw == null ? undefined : JSON.parse(raw);
}
export async function save(value: Workspace) {
  await database.setItem(localKey, JSON.stringify(value));
}

export async function readLocal(key: string): Promise<unknown> {
  const raw = await database.getItem(key);
  return raw == null ? undefined : JSON.parse(raw);
}
export async function writeLocal(key: string, value: unknown) {
  await database.setItem(key, JSON.stringify(value));
}
