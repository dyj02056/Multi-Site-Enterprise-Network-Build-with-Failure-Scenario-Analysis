// Copies lab/devices/** to public/downloads/ so the portal can link config files (generated; gitignored).
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const src = path.join(root, 'lab', 'devices');
const dest = path.join(root, 'public', 'downloads');

if (!existsSync(src)) throw new Error(`missing ${src}`);
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`synced ${src} -> ${dest}`);
