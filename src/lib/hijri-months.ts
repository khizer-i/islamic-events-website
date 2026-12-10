/**
 * The month pages (/rajab, and later /shaban and /ramadan). Each is one
 * entry here plus a three-line route file; components/HijriMonthPage.tsx
 * does the rest.
 *
 * Wording stays factual: the month's dates and the events organisers are
 * running. Views on marking particular nights differ across the audience,
 * so the pages say nothing about what anyone should do (agreed Dec 2026).
 */
export type HijriMonthConfig = {
  /** 1 = Muharram ... 12 = Dhu al-Hijjah. */
  month: number;
  /** The page's path without the slash, e.g. "rajab". */
  slug: string;
  /** One or two plain sentences under the heading. */
  intro: string;
  /** Days of the month worth flagging, with a short factual label. */
  keyDates: {
    day: number;
    label: string;
    /** Mark when the night before matters: the page names that evening. */
    nightBefore?: boolean;
  }[];
  /** Events mentioning these (whole words, any case) are listed first. */
  keywords: RegExp;
  /** Heading for the events that match `keywords`. */
  highlightHeading: string;
  /** What following the WhatsApp channel gets you, ending "...on". */
  followText: string;
  /**
   * Qur'an or hadith texts about the month, shown under the intro. Only
   * sound sources, quoted exactly; Arabic from quran.com and sunnah.com.
   * In Qur'an text the sukun is written as U+06E1, the mushaf's jazm form,
   * rather than quran.com's U+0652: in Amiri Quran the round U+0652 sat on
   * top of the next letter's fatha (in ithna, 9:36).
   */
  texts?: {
    /** Qur'an is set in Amiri Quran (Uthmani script), hadith in Amiri. */
    kind: "quran" | "hadith";
    arabic?: string;
    english: string;
    source: string;
    /** Who translated the English, when it is not our own rendering. */
    translator?: string;
  }[];
};

export const RAJAB: HijriMonthConfig = {
  month: 7,
  slug: "rajab",
  intro:
    "Rajab is the seventh month of the Islamic calendar, two months before Ramadan. These are the talks, classes and gatherings being held across the UK during the month.",
  keyDates: [
    { day: 1, label: "First day of Rajab" },
    { day: 27, label: "Al-Isra' wal-Mi'raj", nightBefore: true },
  ],
  keywords: /\b(rajab|isra|isra'|isra’|mi'?raj|mi’raj|me'?raj|meraj|mehraj)\b/i,
  highlightHeading: "Rajab and Isra wal-Mi'raj programmes",
  followText: "Get Rajab, Sha'ban and Ramadan events as they are added, on",
  texts: [
    {
      kind: "quran",
      arabic: "إِنَّ عِدَّةَ ٱلشُّهُورِ عِندَ ٱللَّهِ ٱثۡنَا عَشَرَ شَهۡرًا فِى كِتَـٰبِ ٱللَّهِ يَوۡمَ خَلَقَ ٱلسَّمَـٰوَٰتِ وَٱلۡأَرۡضَ مِنۡهَآ أَرۡبَعَةٌ حُرُمٌ ۚ ذَٰلِكَ ٱلدِّينُ ٱلۡقَيِّمُ ۚ فَلَا تَظۡلِمُوا۟ فِيهِنَّ أَنفُسَكُمۡ",
      english:
        "Lo! the number of the months with Allah is twelve months by Allah's ordinance in the day that He created the heavens and the earth. Four of them are sacred: that is the right religion. So wrong not yourselves in them.",
      source: "Qur'an, At-Tawbah 9:36",
      translator: "Marmaduke Pickthall",
    },
    {
      kind: "hadith",
      arabic: "السَّنَةُ اثْنَا عَشَرَ شَهْرًا، مِنْهَا أَرْبَعَةٌ حُرُمٌ، ثَلاَثَةٌ مُتَوَالِيَاتٌ ذُو الْقَعْدَةِ وَذُو الْحِجَّةِ وَالْمُحَرَّمُ، وَرَجَبُ مُضَرَ الَّذِي بَيْنَ جُمَادَى وَشَعْبَانَ",
      english:
        "The Prophet \u{FDFA} said: \u201cThe year is twelve months, four of which are sacred: three in succession, Dhu al-Qa'dah, Dhu al-Hijjah and Muharram, and Rajab of Mudar, which comes between Jumada and Sha'ban.\u201d",
      source: "Sahih al-Bukhari 3197",
    },
  ],
};
