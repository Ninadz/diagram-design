/**
 * Every factual claim in the narration points at one of these entries.
 *
 * `tag` is what appears on screen. `claim` is the wording of the source itself,
 * so a line can be checked against it without opening the link again.
 * All links were opened and read on 2026-12-23 unless `via` says otherwise.
 */
export const SOURCES = {
  goldman: {
    tag: "Goldman Sachs Research, 2023",
    url: "https://www.goldmansachs.com/insights/articles/the-creator-economy-could-approach-half-a-trillion-dollars-by-2027",
    claim:
      "The total addressable market of the creator economy could roughly double in size over the next five years to $480 billion by 2027 from $250 billion today. Only about 4% of global creators are deemed professionals, meaning they pull in more than $100,000 a year.",
  },
  adobe: {
    tag: "Adobe / Harris Poll, 16,000+ creators, May 2026",
    url: "https://news.adobe.com/news/2026/06/creators-toolkit-report-2026",
    claim:
      "87% of creators using creative AI say it has accelerated the growth of their business or audience. 93% say creative AI helps them produce content faster. 57% say their creative AI outputs typically require moderate or extensive editing before they're ready to share.",
  },
  tiktok: {
    tag: "TikTok Newsroom, June 2020",
    url: "https://newsroom.tiktok.com/en-us/how-tiktok-recommends-videos-for-you",
    claim:
      "Neither follower count nor whether the account has had previous high-performing videos are direct factors in the recommendation system.",
  },
  youtubeLetter: {
    tag: "YouTube CEO letter, January 2026",
    url: "https://blog.youtube/inside-youtube/the-future-of-youtube-2026/",
    claim:
      "On average, more than 1M channels used our AI creation tools daily in December.",
  },
  instagram: {
    tag: "Instagram Creators, April 2024",
    url: "https://creators.instagram.com/blog/recommendations-and-originality",
    via: "Read through search excerpts; the page refused automated requests.",
    claim:
      "Your reel is initially recommended and shown to a small audience of people we think will enjoy it. The top performing set of reels are shown to a slightly wider audience, then the best of these are shown to an even wider group, and so on.",
  },
  carroll: {
    tag: "Lewis Carroll, 1871",
    url: "https://www.gutenberg.org/files/12/12-h/12-h.htm",
    claim:
      "Now, here, you see, it takes all the running you can do, to keep in the same place.",
  },
  doshiHauser: {
    tag: "Doshi & Hauser, Science Advances, 2024",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11244532/",
    claim:
      "Access to generative AI ideas causes stories to be evaluated as more creative, better written, and more enjoyable. However, generative AI-enabled stories are more similar to each other than stories by humans alone.",
  },
  kapwingTikTok: {
    tag: "Kapwing, June 2026. Manual review, one new account",
    url: "https://thenextweb.com/news/tiktok-ai-slop-59-percent-new-users-kapwing-study",
    via: "The Next Web's report on the Kapwing study.",
    claim:
      "Of the first 500 videos shown on the For You page of a freshly created account, 294 were classified as AI slop.",
  },
  meta: {
    tag: "Meta Q2 2026 earnings call",
    url: "https://s21.q4cdn.com/399680738/files/doc_financials/2026/q2/META-Q2-2026-Earnings-Call-Transcript.pdf",
    claim:
      "Now there is going to be a whole new and nearly infinite universe of personalized content. (Mark Zuckerberg)",
  },
  sprout: {
    tag: "Sprout Social Pulse Survey, Q1 2026",
    url: "https://sproutsocial.com/insights/press/social-media-is-now-the-top-source-for-breaking-news-new-sprout-social-research-finds/",
    claim:
      "50% of Gen Z have already blocked, muted, or unfollowed a brand or creator because their content felt like AI slop.",
  },
  youtubePolicy: {
    tag: "YouTube channel monetization policies",
    url: "https://support.google.com/youtube/answer/1311392",
    claim:
      "Channels where content feels interchangeable from video to video are not allowed to monetize.",
  },
  kapwingRemovals: {
    tag: "Kapwing, January 2026",
    url: "https://www.gizchina.com/youtube/youtube-removes-major-ai-slop-channels-after-study-reveals-billions-of-views",
    via: "Gizchina's report on the updated Kapwing findings; Digital Camera World reports the same figures.",
    claim:
      "16 of the top 100 most-subscribed AI slop YouTube channels have now been taken down or wiped of content. 35 million subscribers.",
  },
  merriamWebster: {
    tag: "Merriam-Webster, Word of the Year 2025 and 2026",
    url: "https://www.merriam-webster.com/wordplay/word-of-the-year",
    claim:
      "2026: agency, in part “the ability and freedom to exert one's own will”. 2025: slop, “digital content of low quality that is produced usually in quantity by means of artificial intelligence”.",
  },
} as const satisfies Record<
  string,
  { tag: string; url: string; claim: string; via?: string }
>;

export type SourceId = keyof typeof SOURCES;
