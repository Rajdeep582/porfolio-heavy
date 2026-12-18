import { describe, expect, it } from 'vitest';
import { skills } from '../../src/content/skills';
import { achievements, counters } from '../../src/content/achievements';
import { projects } from '../../src/content/projects';
import { journey } from '../../src/content/journey';
import { inProgress, KIND_COLOR } from '../../src/content/lab';
import { profile } from '../../src/content/profile';
import { contact } from '../../src/content/contact';
import { isPlaceholder, isRealUrl } from '../../src/content/placeholder';

const HEX = /^#[0-9a-f]{6}$/i;

describe('profile', () => {
  it('has the real name, role and education', () => {
    expect(profile.name).toBe('Rajdeep Biswas');
    expect(profile.currentRole.org).toBe('Accenture');
    expect(profile.education).toMatch(/Brainware University/);
    expect(isPlaceholder(profile.positioning)).toBe(false);
    expect(isPlaceholder(profile.bio)).toBe(false);
  });
  it('keeps about lines short enough for the 3D clouds', () => {
    profile.aboutLines.forEach((l) => expect(l.length).toBeLessThanOrEqual(60));
  });
});

describe('skills', () => {
  it('every cluster has a code, tools and a valid accent', () => {
    const ids = new Set<string>();
    skills.forEach((s) => {
      expect(ids.has(s.id)).toBe(false);
      ids.add(s.id);
      expect(s.code).toMatch(/^[A-Z]{3}$/);
      expect(s.items.length).toBeGreaterThan(0);
      s.accent.forEach((c) => expect(c).toMatch(HEX));
    });
  });
  it('levels are 0–100 numbers or placeholders (never invented strings)', () => {
    skills.flatMap((s) => s.items).forEach((i) => {
      if (typeof i.level === 'number') {
        expect(i.level).toBeGreaterThanOrEqual(0);
        expect(i.level).toBeLessThanOrEqual(100);
      } else expect(isPlaceholder(i.level)).toBe(true);
    });
  });
  it('contains the stated stack', () => {
    const names = skills.flatMap((s) => s.items.map((i) => i.name));
    ['Java', 'Python', 'C', 'JavaScript', 'React.js', 'Java Spring Boot', 'MongoDB', 'PostgreSQL', 'MySQL', 'Docker', 'Playwright'].forEach((n) =>
      expect(names).toContain(n),
    );
  });
});

describe('achievements', () => {
  it('links are either real URLs or placeholders', () => {
    achievements.forEach((a) => {
      if (a.url) expect(isRealUrl(a.url) || isPlaceholder(a.url)).toBe(true);
      a.accent?.forEach((c) => expect(c).toMatch(HEX));
    });
  });
  it('includes the stated LeetCode and HackerRank results', () => {
    expect(achievements.some((a) => a.issuer === 'LeetCode' && a.stat === '340+')).toBe(true);
    expect(achievements.some((a) => a.issuer === 'HackerRank' && a.tiers?.includes('gold'))).toBe(true);
    expect(counters.length).toBeGreaterThan(0);
  });
});

describe('projects', () => {
  it('slugs are unique and never link to source code', () => {
    const slugs = projects.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    projects.forEach((p) => {
      expect(p.liveUrl ?? '').not.toMatch(/github\.com|gitlab\.com/);
      expect(p.media.poster).toMatch(/^\/images\//);
    });
  });
  it('does not include projects that are not his', () => {
    expect(projects.find((p) => /fixmycity/i.test(p.slug + p.title))).toBeUndefined();
  });
});

describe('journey / lab / contact', () => {
  it('journey entries have titles', () => journey.forEach((m) => expect(m.title.length).toBeGreaterThan(2)));
  it('lab kinds have colours', () => inProgress.forEach((w) => expect(KIND_COLOR[w.kind]).toMatch(HEX)));
  it('contact email is set', () => expect(contact.email).toMatch(/@/));
});
