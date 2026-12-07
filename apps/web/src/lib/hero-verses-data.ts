import "server-only";
import fs from "node:fs";
import path from "node:path";
import type {
  FeaturedVerse,
  PoemLink,
  PoemPage,
  PoetPage,
  PoetRef,
  Provenance,
  VersePage,
} from "./library";

type ReviewStatus = "ok" | "review" | "linked";

interface HeroPoetJson {
  id: string;
  slug: string;
  nameAr: string;
  reviewStatus: ReviewStatus;
  reviewLabel: string | null;
}

interface HeroPoemVerseJson {
  id: string;
  sadr: string;
  ajuz: string | null;
  position: number | null;
  isHero: boolean;
}

interface HeroPoemJson {
  id: string;
  slug: string;
  titleAr: string | null;
  poetId: string;
  poetNameAr: string;
  hasDirectSource: boolean;
  reviewStatus: ReviewStatus;
  reviewLabel: string | null;
  verses: HeroPoemVerseJson[];
}

interface HeroVerseJson {
  id: string;
  originalEntryNumber: number;
  poemId: string;
  poemSlug: string;
  poetId: string;
  poetSlug: string;
  poetNameAr: string;
  poemTitleAr: string | null;
  sadr: string;
  ajuz: string | null;
  position: number | null;
  isHero: boolean;
  reviewStatus: ReviewStatus;
  reviewLabel: string | null;
  section: string | null;
  hasDirectSource: boolean;
}

interface HeroPoetsFile {
  poets: HeroPoetJson[];
}
interface HeroPoemsFile {
  poems: HeroPoemJson[];
}
interface HeroVersesFile {
  verses: HeroVerseJson[];
}

const DATA_DIR = path.join(process.cwd(), "data", "external-poetry", "hero");

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8")) as T;
}

let _poets: HeroPoetJson[] | null = null;
let _poems: HeroPoemJson[] | null = null;
let _verses: HeroVerseJson[] | null = null;
let _poemsBySlug: Map<string, HeroPoemJson> | null = null;
let _poetsBySlug: Map<string, HeroPoetJson> | null = null;
let _poetsById: Map<string, HeroPoetJson> | null = null;
let _versesById: Map<string, HeroVerseJson> | null = null;
let _versesByPoemSlug: Map<string, HeroVerseJson[]> | null = null;

function loadAll() {
  if (
    _poets &&
    _poems &&
    _verses &&
    _poemsBySlug &&
    _poetsBySlug &&
    _poetsById &&
    _versesById &&
    _versesByPoemSlug
  ) {
    return;
  }
  try {
    _poets = readJson<HeroPoetsFile>("hero-poets.json").poets;
    _poems = readJson<HeroPoemsFile>("hero-poems.json").poems;
    _verses = readJson<HeroVersesFile>("hero-verses.json").verses;
  } catch {
    _poets = _poets ?? [];
    _poems = _poems ?? [];
    _verses = _verses ?? [];
  }
  _poetsBySlug = new Map(_poets.map((p) => [p.slug, p]));
  _poetsById = new Map(_poets.map((p) => [p.id, p]));
  _poemsBySlug = new Map(_poems.map((p) => [p.slug, p]));
  _versesById = new Map(_verses.map((v) => [v.id, v]));
  _versesByPoemSlug = new Map();
  for (const v of _verses) {
    const arr = _versesByPoemSlug.get(v.poemSlug) ?? [];
    arr.push(v);
    _versesByPoemSlug.set(v.poemSlug, arr);
  }
}

export function getHeroVerses(): HeroVerseJson[] {
  loadAll();
  return _verses!;
}
export function getHeroPoems(): HeroPoemJson[] {
  loadAll();
  return _poems!;
}
export function getHeroPoets(): HeroPoetJson[] {
  loadAll();
  return _poets!;
}

export function isHeroVerseId(id: string): boolean {
  return id.startsWith("hero-verse-");
}
export function isHeroPoemSlug(slug: string): boolean {
  loadAll();
  return _poemsBySlug!.has(slug);
}
export function isHeroPoetSlug(slug: string): boolean {
  loadAll();
  return _poetsBySlug!.has(slug);
}

function poetRef(poet: HeroPoetJson): PoetRef {
  return {
    slug: poet.slug,
    nameAr: poet.nameAr,
    fullNameAr: null,
    eraName: poet.reviewStatus === "review" ? "قيد المراجعة" : null,
    deathYearAh: null,
    deathYearCe: null,
  };
}

function provenance(reviewStatus: ReviewStatus): Provenance {
  return {
    attributionConfidence: reviewStatus === "review" ? "unknown" : "attributed",
    verificationStatus: reviewStatus === "review" ? "unreviewed" : "verified",
    verifiedAt: null,
    rightsStatus: "public_domain",
    textOrigin: "source_transcription",
    source: { title: "ديوان (مختارات بطولية)", url: null, license: null },
  };
}

function toFeatured(v: HeroVerseJson): FeaturedVerse {
  loadAll();
  const poet = _poetsBySlug!.get(v.poetSlug);
  return {
    id: v.id,
    sadr: v.sadr,
    ajuz: v.ajuz,
    rhymeLetter: null,
    poem: { slug: v.poemSlug, titleAr: v.poemTitleAr, meterName: null },
    poet: poet
      ? poetRef(poet)
      : {
          slug: v.poetSlug,
          nameAr: v.poetNameAr,
          fullNameAr: null,
          eraName: v.reviewStatus === "review" ? "قيد المراجعة" : null,
          deathYearAh: null,
          deathYearCe: null,
        },
    provenance: provenance(v.reviewStatus),
  };
}

export function getHeroFeaturedVerse(excludeId?: string): FeaturedVerse | null {
  loadAll();
  const pool = _verses!.filter((v) => v.id !== excludeId);
  if (pool.length === 0) return _verses!.length ? toFeatured(_verses![0]!) : null;
  const pick = pool[Math.floor(Math.random() * pool.length)]!;
  return toFeatured(pick);
}

export function getHeroFeaturedVerseDeterministic(dayKey: string): FeaturedVerse | null {
  loadAll();
  const pool = _verses!;
  if (pool.length === 0) return null;
  let h = 0;
  for (let i = 0; i < dayKey.length; i++) h = (h * 31 + dayKey.charCodeAt(i)) >>> 0;
  return toFeatured(pool[h % pool.length]!);
}

export function getAllHeroFeaturedVerses(): FeaturedVerse[] {
  loadAll();
  return _verses!.map(toFeatured);
}

export function getHeroVersePage(id: string): VersePage | null {
  loadAll();
  const v = _versesById!.get(id);
  if (!v) return null;
  const poem = _poemsBySlug!.get(v.poemSlug);
  const poet = _poetsBySlug!.get(v.poetSlug) ?? _poetsById!.get(v.poetId) ?? null;
  const poemVerses = _versesByPoemSlug!.get(v.poemSlug) ?? [v];
  const ordered = [...poemVerses].sort(
    (a, b) =>
      (a.position ?? 9999) - (b.position ?? 9999) || a.originalEntryNumber - b.originalEntryNumber,
  );
  const idx = ordered.findIndex((x) => x.id === v.id);
  const prev = idx > 0 ? ordered[idx - 1] : null;
  const next = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null;

  const poemVerseList =
    poem?.verses && poem.verses.length > 0
      ? poem.verses
      : ordered.map((x) => ({
          id: x.id,
          sadr: x.sadr,
          ajuz: x.ajuz,
          position: x.position,
          isHero: true,
        }));
  const position = v.position ?? (idx >= 0 ? idx + 1 : 1);

  return {
    id: v.id,
    sadr: v.sadr,
    ajuz: v.ajuz,
    position,
    sourceLine: v.position,
    rhymeLetter: null,
    poem: {
      slug: v.poemSlug,
      titleAr: v.poemTitleAr,
      meterName: null,
      verseCount: poemVerseList.length,
    },
    poet: poet
      ? poetRef(poet)
      : {
          slug: v.poetSlug,
          nameAr: v.poetNameAr,
          fullNameAr: null,
          eraName: v.reviewStatus === "review" ? "قيد المراجعة" : null,
          deathYearAh: null,
          deathYearCe: null,
        },
    provenance: provenance(v.reviewStatus),
    previous: prev ? { id: prev.id } : null,
    next: next ? { id: next.id } : null,
  };
}

export function getHeroPoemPage(slug: string): PoemPage | null {
  loadAll();
  const poem = _poemsBySlug!.get(slug);
  if (!poem) return null;
  const poetObj = _poetsById!.get(poem.poetId) ?? null;
  const poemVerses =
    poem.verses && poem.verses.length > 0
      ? poem.verses
      : (_versesByPoemSlug!.get(slug) ?? []).map((v) => ({
          id: v.id,
          sadr: v.sadr,
          ajuz: v.ajuz,
          position: v.position,
          isHero: true,
        }));
  const ordered = [...poemVerses].sort((a, b) => (a.position ?? 9999) - (b.position ?? 9999));

  const samePoet = (_poems ?? []).filter((p) => p.poetId === poem.poetId);
  const pIdx = samePoet.findIndex((p) => p.slug === slug);
  const prevPoem: PoemLink | null =
    pIdx > 0 ? { slug: samePoet[pIdx - 1]!.slug, titleAr: samePoet[pIdx - 1]!.titleAr } : null;
  const nextPoem: PoemLink | null =
    pIdx >= 0 && pIdx < samePoet.length - 1
      ? { slug: samePoet[pIdx + 1]!.slug, titleAr: samePoet[pIdx + 1]!.titleAr }
      : null;

  return {
    id: poem.id,
    slug: poem.slug,
    titleAr: poem.titleAr,
    meterName: null,
    rhymeLetter: null,
    completeness: "excerpt",
    poet: poetObj
      ? poetRef(poetObj)
      : {
          slug: "",
          nameAr: poem.poetNameAr,
          fullNameAr: null,
          eraName: poem.reviewStatus === "review" ? "قيد المراجعة" : null,
          deathYearAh: null,
          deathYearCe: null,
        },
    provenance: provenance(poem.reviewStatus),
    previousPoem: prevPoem,
    nextPoem: nextPoem,
    verses: ordered.map((v, i) => ({
      id: v.id,
      position: v.position ?? i + 1,
      sourceLine: v.position ?? null,
      sadr: v.sadr,
      ajuz: v.ajuz,
    })),
  };
}

export function getHeroPoetPage(slug: string): PoetPage | null {
  loadAll();
  const poet = _poetsBySlug!.get(slug);
  if (!poet) return null;
  const poems = (_poems ?? []).filter((p) => p.poetId === poet.id);
  const poemItems = poems.map((p) => {
    const verses =
      p.verses && p.verses.length > 0
        ? p.verses
        : (_versesByPoemSlug!.get(p.slug) ?? []).map((v) => ({
            id: v.id,
            sadr: v.sadr,
            ajuz: v.ajuz,
            position: v.position,
            isHero: true,
          }));
    const first = verses[0];
    return {
      id: p.id,
      slug: p.slug,
      titleAr: p.titleAr,
      meterName: null,
      rhymeLetter: null,
      completeness: "excerpt" as const,
      verseCount: verses.length,
      verified: p.reviewStatus !== "review",
      popularityScore: p.reviewStatus !== "review" ? 100 : 0,
      firstSadr: first?.sadr ?? "",
      firstAjuz: first?.ajuz ?? null,
    };
  });
  return {
    poet: {
      id: poet.id,
      slug: poet.slug,
      nameAr: poet.nameAr,
      fullNameAr: null,
      eraSlug: null,
      eraName: poet.reviewStatus === "review" ? "قيد المراجعة" : null,
      deathYearAh: null,
      deathYearCe: null,
      birthYearAh: null,
      birthYearCe: null,
      poemCount: poemItems.length,
    },
    poems: poemItems,
  };
}
