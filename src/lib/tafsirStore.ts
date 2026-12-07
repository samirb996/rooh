export interface TafsirDataset {
  id: string;
  nameAr: string;
  nameEn: string;
  source: string;
  ayahCount: number;
  ayahs: Record<string, string>;
}

let cachedDataset: TafsirDataset | null = null;
let inflightPromise: Promise<TafsirDataset> | null = null;

/**
 * Lazily fetches the static Tafsir Al-Muyassar JSON only when the user taps "Tafsir"
 * (zero startup bandwidth or RAM cost). Once fetched, Workbox CacheFirst + in-memory cache
 * keep it 100% offline.
 */
export async function loadTafsirDataset(): Promise<TafsirDataset> {
  if (cachedDataset) return cachedDataset;
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch('/data/tafsir-muyassar.json', { cache: 'force-cache' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as TafsirDataset;
      cachedDataset = data;
      return data;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function getTafsirText(dataset: TafsirDataset | null, globalAyahNumber: number): string | null {
  if (!dataset) return null;
  return dataset.ayahs[String(globalAyahNumber)] ?? null;
}
