// The slices of each AnyAPI response the cards actually read. Narrow on purpose:
// a card only ever touches fields the OpenAPI spec marks as always present, so a
// provider adding or dropping an optional field cannot break a generator.

export interface Found<T> {
  found: boolean;
  data: T | null;
}

export interface ScrapePage {
  url: string;
  title: string;
  description: string;
  markdown?: string;
  html?: string;
}
export type ScrapeOutput = Found<ScrapePage>;

export interface RedditPost {
  id: string;
  title: string;
  author: string;
  subreddit: string;
  permalink: string;
  url: string;
  score: number;
  numComments: number;
  createdUtc: number;
}
export type RedditSearchOutput = Found<{ posts: RedditPost[]; nextCursor: string | null }>;

export interface SubredditDetails {
  name: string;
  description: string;
  weeklyActiveUsers: number;
}
export type SubredditDetailsOutput = Found<SubredditDetails>;

export interface Tweet {
  id: string;
  url: string;
  text: string;
  authorUsername?: string;
  authorName?: string;
  createdUtc?: number;
  likeCount?: number;
  replyCount?: number;
  viewCount?: number;
  isReply?: boolean;
}
export type TwitterSearchOutput = Found<{ items: Tweet[]; nextCursor?: string | null }>;

export type AutocompleteOutput = Found<{ query: string; suggestions: Array<{ value: string }> }>;

export interface SearchResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
}
export type GoogleSearchOutput = Found<{ query: string; results: SearchResult[] }>;

export interface HackerNewsStory {
  id: string;
  title: string;
  url: string;
  author: string;
  points: number;
  comments: number;
  createdUtc: number;
}
export type HackerNewsSearchOutput = Found<{ results: HackerNewsStory[] }>;

export interface GoogleAd {
  adUrl: string;
  advertiserName: string;
  format: string;
  firstShown: string;
  lastShown: string;
}
export type GoogleAdsOutput = Found<{ ads: GoogleAd[]; adsEstimate: number }>;
export type AdvertiserSearchOutput = Found<{
  advertisers: Array<{ advertiserId: string; name: string; region: string; adsEstimate: number }>;
}>;

export interface FacebookAd {
  id: string;
  text: string;
  pageName: string;
  active: boolean;
  adCount: number;
  startDate: number;
}
export type FacebookAdsOutput = Found<{ ads: FacebookAd[] }>;

export interface TikTokUser {
  handle: string;
  nickname: string;
  followers: number;
}
export type TikTokUserSearchOutput = Found<{ users: TikTokUser[] }>;
export type TikTokContactOutput = Found<{
  handle: string;
  profileUrl?: string;
  primaryEmail?: string;
  emails?: Array<{ email: string }>;
  followers?: number;
  bio?: string;
}>;

export interface InstagramProfile {
  handle: string;
  displayName: string;
  bio: string;
  followers: number;
  private: boolean;
}
export type InstagramSearchOutput = Found<{ profiles: InstagramProfile[] }>;
export type InstagramContactOutput = Found<{
  handle: string;
  publicEmail?: string;
  emails?: string[];
  externalUrl?: string;
}>;

export interface YouTubeVideo {
  id: string;
  title: string;
  url: string;
  channel: string;
  views: number;
  publishedTime: string;
}
export type YouTubeSearchOutput = Found<{ videos: YouTubeVideo[] }>;

export interface LinkedInPost {
  id: string;
  url: string;
  text: string;
  createdUtc: number;
  engagement?: { likes?: number; comments?: number; shares?: number };
}
export type LinkedInPostsOutput = Found<{ items: LinkedInPost[] }>;
export type LinkedInReactionsOutput = Found<{
  items: Array<{ actor: { name: string; position?: string; linkedinUrl?: string }; reactionType: string }>;
}>;
export type LinkedInCommentsOutput = Found<{
  items: Array<{
    actor?: { name?: string; position?: string; linkedinUrl?: string };
    commentary: string;
    url?: string;
  }>;
}>;

export interface JobListing {
  title: string;
  url: string;
  location?: string;
  company?: { name?: string } | string;
  workplaceType?: string;
  createdUtc?: number;
}
export type LinkedInJobsOutput = Found<{ items: JobListing[] }>;
export type IndeedJobsOutput = Found<{
  items: Array<{ title: string; url: string; city?: string; state?: string; company?: string; datePublished?: string }>;
}>;

export type G2ReviewsOutput = Found<{
  items: Array<{ id: string; title?: string; dislikes?: string; rating: number; url?: string; marketSegment?: string }>;
}>;
export type TrustpilotReviewsOutput = Found<{
  items: Array<{ title?: string; text: string; rating: number; url?: string; createdUtc?: number }>;
}>;
export type CapterraReviewsOutput = Found<{
  items: Array<{ id: string; title?: string; cons?: string; rating: number; productUrl?: string; authorTitle?: string }>;
}>;

export type AhrefsOverviewOutput = Found<{
  items: Array<{ domain: string; domainRating?: number; backlinks?: number; referringDomains?: number }>;
}>;
export type AhrefsKeywordsOutput = Found<{
  items: Array<{ keyword: string; difficulty?: number; referringDomainsToRank?: number; country?: string }>;
}>;
export type AhrefsBacklinksOutput = Found<{
  items: Array<{ urlFrom: string; title?: string; anchor?: string; domainRating?: number }>;
}>;
