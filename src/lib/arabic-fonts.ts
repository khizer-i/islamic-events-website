import { Amiri, Amiri_Quran } from "next/font/google";

/**
 * Arabic type for Qur'an and hadith quotations. Amiri Quran is drawn for the
 * Uthmani script of the mushaf, with its small high letters and pause marks;
 * plain Amiri, from the same family, sets hadith so the two sit together.
 * Loaded only by the pages that import this module.
 */
export const amiriQuran = Amiri_Quran({
  subsets: ["arabic"],
  weight: "400",
  display: "swap",
});

export const amiri = Amiri({
  subsets: ["arabic"],
  weight: "400",
  display: "swap",
});
