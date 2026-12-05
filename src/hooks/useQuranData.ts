import { useEffect, useMemo, useState } from 'react';
import type { EnrichedAyah, QuranDataset, QuranSurah } from '../types/domain';
import { buildQuranSearchIndex, type IndexedAyah } from '../lib/arabicSearch';
import { buildHizbQuarterEntries, type HizbQuarterEntry } from '../lib/quranIndex';
import { fetchStaticJsonOfflineFirst } from '../lib/offlineEngine';

export interface JuzStartEntry {
  juz: number;
  page: number;
  surahNumber: number;
  surahName: string;
  surahEnglishName: string;
  ayahNumber: number;
}

interface CachedQuranMemory {
  dataset: QuranDataset;
  pagesMap: Map<number, EnrichedAyah[]>;
  juzStarts: JuzStartEntry[];
  hizbQuarters: HizbQuarterEntry[];
  searchIndex: IndexedAyah[];
}

let memoryCache: CachedQuranMemory | null = null;
let loadingPromise: Promise<CachedQuranMemory> | null = null;

async function fetchAndIndexQuran(): Promise<CachedQuranMemory> {
  if (memoryCache) return memoryCache;
  if (!loadingPromise) {
    loadingPromise = fetchStaticJsonOfflineFirst<QuranDataset>('/data/quran-uthmani.json')
      .then(async (dataset) => {
        const pagesMap = new Map<number, EnrichedAyah[]>();
        const juzStartsMap = new Map<number, JuzStartEntry>();

        for (const surah of dataset.surahs) {
          for (const ayah of surah.ayahs) {
            const enriched: EnrichedAyah = {
              ...ayah,
              surahNumber: surah.number,
              surahName: surah.name,
              surahEnglishName: surah.englishName,
              revelationType: surah.revelationType,
            };
            const list = pagesMap.get(ayah.page);
            if (list) {
              list.push(enriched);
            } else {
              pagesMap.set(ayah.page, [enriched]);
            }

            if (!juzStartsMap.has(ayah.juz)) {
              juzStartsMap.set(ayah.juz, {
                juz: ayah.juz,
                page: ayah.page,
                surahNumber: surah.number,
                surahName: surah.name,
                surahEnglishName: surah.englishName,
                ayahNumber: ayah.nInSurah,
              });
            }
          }
        }

        const juzStarts = Array.from(juzStartsMap.values()).sort((a, b) => a.juz - b.juz);
        const hizbQuarters = buildHizbQuarterEntries(dataset.surahs);
        const searchIndex = buildQuranSearchIndex(dataset);

        memoryCache = {
          dataset,
          pagesMap,
          juzStarts,
          hizbQuarters,
          searchIndex,
        };
        return memoryCache;
      })
      .catch((err) => {
        loadingPromise = null;
        throw err;
      });
  }
  return loadingPromise;
}

export function useQuranData() {
  const [data, setData] = useState<CachedQuranMemory | null>(memoryCache);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(!memoryCache);

  useEffect(() => {
    if (memoryCache) {
      setData(memoryCache);
      setLoading(false);
      return;
    }
    let active = true;
    fetchAndIndexQuran()
      .then((loaded) => {
        if (!active) return;
        setData(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'LOAD_ERROR');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const surahs: QuranSurah[] = useMemo(() => data?.dataset.surahs ?? [], [data]);

  return {
    loading,
    error,
    surahs,
    pagesMap: data?.pagesMap ?? null,
    juzStarts: data?.juzStarts ?? [],
    hizbQuarters: data?.hizbQuarters ?? [],
    searchIndex: data?.searchIndex ?? [],
  };
}
