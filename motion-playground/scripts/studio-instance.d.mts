import type { Plugin } from 'vite';
export const INSTANCE_PATH: '/api/studio-instance';
export function studioIdentity(root: string): { app: string; protocol: number; id: string };
export function studioInstancePlugin(): Plugin;
