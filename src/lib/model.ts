export type PostType = "post" | "reply" | "quote" | "thread" | "poll";
export type ThemeName = "light" | "dark" | "dim" | "custom-light" | "custom-dark";
export type MetricKey = "replies" | "reposts" | "likes" | "views" | "bookmarks";
export type ImageFit = "cover" | "contain";

export interface MediaItem {
  id: string;
  src: string;
  fit: ImageFit;
  position: string;
  zoom: number;
}

export interface TweetProject {
  id: string;
  title: string;
  postType: PostType;
  profile: {
    name: string;
    handle: string;
    verified: boolean;
    handleBelow: boolean;
    badgeColor: string;
    avatar: string;
  };
  content: {
    text: string;
    align: "left" | "center" | "right";
    authorPosition: "top" | "middle";
    footerText: string;
    /** Text size of the bottom text in px. Empty = same size as the post text. */
    footerSize?: number;
  };
  media: MediaItem[];
  engagement: {
    replies: number;
    reposts: number;
    likes: number;
    views: number;
    bookmarks: number;
    show: boolean;
    visible: Record<MetricKey, boolean>;
    numberFormat: "compact" | "full";
  };
  metadata: {
    date: string;
    time: string;
    location: string;
    source: string;
    showTime: boolean;
    showDate: boolean;
    showLocation: boolean;
    showSource: boolean;
  };
  replyContext: string;
  quote: {
    name: string;
    handle: string;
    verified: boolean;
    text: string;
  };
  threadPosts: string[];
  poll: {
    options: { text: string; percent: number }[];
    votes: number;
    duration: string;
  };
  appearance: {
    theme: ThemeName;
    format: "phone" | "desktop";
    ratio: "auto" | "4:5" | "1:1" | "9:16";
    hideFooter: boolean;
    plain: boolean;
    mediaNatural: boolean;
    mediaRatio: "auto" | "custom" | "16:9" | "4:3" | "1:1" | "4:5" | "9:16";
    mediaWidth: number;
    centerCard: boolean;
    /** Where the card sits on the background (px on the artwork) and how large it is (%). */
    cardX: number;
    cardY: number;
    cardScale: number;
    cardRotate: number;
    mediaLayout: "grid" | "row" | "column";
    watermark: string;
    watermarkCorner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
    background: string;
    textColor: string;
    secondaryColor: string;
    accentColor: string;
    borderColor: string;
    badgeColor: string;
    fontFamily: "system" | "serif" | "mono" | "georgia";
    fontSize: number;
    fontWeight: number;
    lineHeight: number;
    letterSpacing: number;
    postWidth: number;
    padding: number;
    avatarSize: number;
    gap: number;
    imageHeight: number;
    imageRadius: number;
    borderWidth: number;
    radius: number;
    shadow: number;
    stageType: "solid" | "gradient" | "image";
    stageColor: string;
    stageGradient: string;
    stageImage: string;
    stageOpacity: number;
    stagePosition: string;
  };
}

export interface SavedProject {
  id: string;
  title: string;
  updatedAt: string;
  project: TweetProject;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  appearance: TweetProject["appearance"];
  builtIn?: boolean;
}

const lightAppearance: TweetProject["appearance"] = {
  theme: "light",
  format: "phone",
  ratio: "auto",
  hideFooter: false,
  plain: false,
  mediaNatural: false,
  mediaRatio: "auto",
  mediaWidth: 100,
  centerCard: false,
  cardX: 0,
  cardY: 0,
  cardScale: 100,
  cardRotate: 0,
  mediaLayout: "grid",
  watermark: "",
  watermarkCorner: "bottom-right",
  background: "#ffffff",
  textColor: "#0f1419",
  secondaryColor: "#536471",
  accentColor: "#1d9bf0",
  borderColor: "#eff3f4",
  badgeColor: "#1d9bf0",
  fontFamily: "system",
  fontSize: 17,
  fontWeight: 400,
  lineHeight: 1.42,
  letterSpacing: 0,
  postWidth: 420,
  padding: 24,
  avatarSize: 48,
  gap: 12,
  imageHeight: 320,
  imageRadius: 16,
  borderWidth: 1,
  radius: 0,
  shadow: 14,
  stageType: "gradient",
  stageColor: "#f1f5f9",
  stageGradient: "linear-gradient(135deg, #eef5f8 0%, #e6edf6 48%, #f1ebf4 100%)",
  stageImage: "",
  stageOpacity: 100,
  stagePosition: "center",
};

export const DEFAULT_PROJECT: TweetProject = {
  id: "current-project",
  title: "A quiet morning",
  postType: "post",
  profile: {
    name: "Alex Morgan",
    handle: "alexmorgan",
    verified: true,
    handleBelow: true,
    badgeColor: "#1d9bf0",
    avatar: "",
  },
  content: {
    text: "Some mornings make it easier to slow down and notice the little things.\n\nA quiet path, a good cup of coffee, and nowhere else to be.",
    align: "left",
    authorPosition: "top",
    footerText: "",
  },
  media: [{ id: "sample-landscape", src: "/quiet-morning.svg", fit: "cover", position: "center", zoom: 1 }],
  engagement: {
    replies: 128,
    reposts: 482,
    likes: 3270,
    views: 128400,
    bookmarks: 96,
    show: true,
    visible: { replies: true, reposts: true, likes: true, views: true, bookmarks: false },
    numberFormat: "compact",
  },
  metadata: {
    date: "Dec 3, 2026",
    time: "9:41 AM",
    location: "",
    source: "",
    showTime: true,
    showDate: true,
    showLocation: false,
    showSource: false,
  },
  replyContext: "anotheruser",
  quote: {
    name: "Jordan Lee",
    handle: "jordanlee",
    verified: true,
    text: "A reminder to leave a little room in the day for the unexpected.",
  },
  threadPosts: ["The best ideas usually show up when you make space for them."],
  poll: {
    options: [
      { text: "A slow morning", percent: 58 },
      { text: "A long walk", percent: 27 },
      { text: "A fresh playlist", percent: 15 },
    ],
    votes: 1842,
    duration: "1 day left",
  },
  appearance: { ...lightAppearance },
};

const appearanceWith = (changes: Partial<TweetProject["appearance"]>): TweetProject["appearance"] => ({
  ...lightAppearance,
  ...changes,
});

export const BUILT_IN_TEMPLATES: ProjectTemplate[] = [
  { id: "x-light", name: "X Light", description: "The familiar clean light look.", appearance: appearanceWith({}), builtIn: true },
  {
    id: "x-dark",
    name: "X Dark",
    description: "A crisp, low-light canvas.",
    appearance: appearanceWith({ theme: "dark", background: "#000000", textColor: "#e7e9ea", secondaryColor: "#71767b", borderColor: "#2f3336", stageType: "solid", stageColor: "#14181c", stageGradient: "linear-gradient(145deg, #14181c, #20272e)" }),
    builtIn: true,
  },
  {
    id: "minimal-post",
    name: "Minimal Post",
    description: "More breathing room, less chrome.",
    appearance: appearanceWith({ background: "#fffefa", textColor: "#1e252b", secondaryColor: "#69747b", borderColor: "#eee9e1", radius: 0, padding: 30, shadow: 8, stageType: "solid", stageColor: "#f7f4ef" }),
    builtIn: true,
  },
  {
    id: "news-post",
    name: "News Post",
    description: "Editorial contrast for important updates.",
    appearance: appearanceWith({ accentColor: "#c52d32", badgeColor: "#c52d32", background: "#ffffff", textColor: "#13181c", borderColor: "#e5e7eb", fontFamily: "serif", fontWeight: 500, stageType: "gradient", stageColor: "#f4f2ef", stageGradient: "linear-gradient(135deg, #f0eee9, #e6ebee)" }),
    builtIn: true,
  },
  {
    id: "quote-post",
    name: "Quote Post",
    description: "A little extra space for a cited thought.",
    appearance: appearanceWith({ background: "#fbfdff", accentColor: "#1681c4", borderColor: "#e0eaf0", padding: 28, imageRadius: 18, stageType: "gradient", stageGradient: "linear-gradient(135deg, #e8f3f8, #f5edf5)" }),
    builtIn: true,
  },
  {
    id: "premium-dark",
    name: "Premium Dark",
    description: "Deep charcoal with a subtle violet cast.",
    appearance: appearanceWith({ theme: "custom-dark", background: "#17151f", textColor: "#f5f3fb", secondaryColor: "#aaa6b6", accentColor: "#a688fa", badgeColor: "#a688fa", borderColor: "#383443", radius: 0, shadow: 24, stageType: "gradient", stageGradient: "linear-gradient(140deg, #201c2b, #161924 55%, #22283a)" }),
    builtIn: true,
  },
  { id: "custom", name: "Custom", description: "Your current appearance settings.", appearance: appearanceWith({}), builtIn: true },
];

export function compactNumber(value: number, format: TweetProject["engagement"]["numberFormat"]): string {
  if (format === "full") return new Intl.NumberFormat("en-US").format(value);
  if (value >= 999_500) return `${Number((value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1))}M`;
  if (value >= 1_000) return `${Number((value / 1_000).toFixed(value >= 100_000 ? 0 : 1))}K`;
  return new Intl.NumberFormat("en-US").format(value);
}

export function createId(prefix = "item"): string {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}
