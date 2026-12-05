/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SW_PATH = path.join(ROOT, 'sw.js');

/** Extracts the ASSETS array literal from the service worker source. */
function readSwAssets() {
    const source = fs.readFileSync(SW_PATH, 'utf8');
    const match = source.match(/const ASSETS = \[([\s\S]*?)\];/);
    expect(match, 'sw.js must declare an ASSETS array').toBeTruthy();
    return match[1]
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith("'"))
        .map((line) => line.replace(/^'/, '').replace(/',?$/, ''));
}

const PAGES = [
    'player.html',
    'host/host.html',
    'host/dashboard.html',
    'host/editor.html',
    'host/browser.html',
    'host/login.html',
];

describe('Service worker precache', () => {
    const assets = readSwAssets();

    it('should list only files that actually exist', () => {
        for (const asset of assets) {
            if (asset === './') continue;
            const target = path.join(ROOT, asset.replace(/^\.\//, ''));
            expect(fs.existsSync(target), `${asset} is precached but does not exist`).toBe(true);
        }
    });

    // Regression: the original precache list omitted every page's own
    // script, so the app could not start while offline.
    it('should precache every script the pages load', () => {
        const pageScripts = new Set();
        for (const page of PAGES) {
            const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
            const dir = page.includes('/') ? path.dirname(page) + '/' : '';
            for (const match of html.matchAll(/<script[^>]*src="([^"]+)"/g)) {
                let src = match[1];
                if (/^(https?:)?\/\//.test(src)) continue;
                src = src.split('?')[0];
                if (!src.endsWith('.js')) continue;
                pageScripts.add(path.normalize(dir + src).replace(/^(\.\.\/)+/, ''));
            }
        }

        for (const script of pageScripts) {
            expect(assets, `${script} is loaded by a page but not precached`).toContain(
                './' + script
            );
        }
    });

    it('should precache every page', () => {
        for (const page of PAGES) {
            expect(assets).toContain('./' + page);
        }
    });

    it('should use a versioned cache name', () => {
        const source = fs.readFileSync(SW_PATH, 'utf8');
        const match = source.match(/const CACHE_NAME = '([^']+)'/);
        expect(match).toBeTruthy();
        expect(match[1]).toMatch(/^trivia-v\d+/);
    });

    it('should delete old caches on activate', () => {
        const source = fs.readFileSync(SW_PATH, 'utf8');
        expect(source).toContain("addEventListener('activate'");
        expect(source).toContain('caches.delete');
    });

    it('should not precache Firebase data paths', () => {
        for (const asset of assets) {
            expect(asset).not.toMatch(/\/(questions|quizzes|players|gameState|answers)\$/);
        }
    });
});
