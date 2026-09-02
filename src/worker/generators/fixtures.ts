// Real AnyAPI responses, captured with scripts/run-card.ts against linear.app on
// 2026-09-02 and trimmed to the fields the generators read. Tests run against
// these rather than invented payloads so a shape change in production shows up
// here as a failing test.

import type {
  AhrefsBacklinksOutput,
  AhrefsKeywordsOutput,
  AhrefsOverviewOutput,
  RedditSearchOutput,
  SubredditDetailsOutput,
  TwitterSearchOutput,
} from './shapes';
import type { CompanyProfile } from '@shared/contract';

export const LINEAR_PROFILE: CompanyProfile = {
  domain: 'linear.app',
  name: 'Linear',
  tagline: 'The system for product development',
  category: 'issue tracking and project management tool for software teams',
  audience: 'product and engineering teams planning and building software',
  competitors: [
    { name: 'Jira', domain: 'atlassian.com' },
    { name: 'Asana', domain: 'asana.com' },
  ],
  keywords: ['issue tracking software', 'project management tool for software teams', 'jira alternative'],
  isSaaS: true,
  social: { x: 'linear' },
};

export const REDDIT_SEARCH: RedditSearchOutput = {
  "found": true,
  "data": {
    "posts": [
      {
        "id": "1pwtbd9",
        "title": "Looking for Honest experiences about Linear App",
        "author": "Sweaty_Macaroon3669",
        "subreddit": "ProductManagement",
        "permalink": "/r/ProductManagement/comments/1pwtbd9/looking_for_honest_experiences_about_linear_app/",
        "url": "https://www.reddit.com/r/ProductManagement/comments/1pwtbd9/looking_for_honest_experiences_about_linear_app/",
        "score": 5,
        "numComments": 23,
        "createdUtc": 1766825902
      },
      {
        "id": "1u00vzh",
        "title": "my side project scraped linear.app and rendered this launch video automatically",
        "author": "Environmental-Heron8",
        "subreddit": "SideProject",
        "permalink": "/r/SideProject/comments/1u00vzh/my_side_project_scraped_linearapp_and_rendered/",
        "url": "https://v.redd.it/83gxi9twf06h1",
        "score": 1,
        "numComments": 4,
        "createdUtc": 1780903629
      },
      {
        "id": "1txks74",
        "title": "8 days in \u2014 building a tool that generates cinematic product launch videos from a URL. here\'s what it made for linear.app",
        "author": "Environmental-Heron8",
        "subreddit": "buildinpublic",
        "permalink": "/r/buildinpublic/comments/1txks74/8_days_in_building_a_tool_that_generates/",
        "url": "https://v.redd.it/gxrpqgqssg5h1",
        "score": 1,
        "numComments": 1,
        "createdUtc": 1780665573
      },
      {
        "id": "1s0otbq",
        "title": "Linear.app projects/tasks missing from \u201cAll\u201d view - anyone seen this?",
        "author": "No_Progress_5160",
        "subreddit": "Linear",
        "permalink": "/r/Linear/comments/1s0otbq/linearapp_projectstasks_missing_from_all_view/",
        "url": "https://www.reddit.com/r/Linear/comments/1s0otbq/linearapp_projectstasks_missing_from_all_view/",
        "score": 0,
        "numComments": 3,
        "createdUtc": 1774193938
      },
      {
        "id": "1qhmf3i",
        "title": "Linear App Performance Tracking",
        "author": "Muratanar92",
        "subreddit": "Linear",
        "permalink": "/r/Linear/comments/1qhmf3i/linear_app_performance_tracking/",
        "url": "https://www.reddit.com/r/Linear/comments/1qhmf3i/linear_app_performance_tracking/",
        "score": 2,
        "numComments": 6,
        "createdUtc": 1768870240
      },
      {
        "id": "1rmjm0e",
        "title": "What does the Linear App / connection in ChatGPT (not Codex) do?",
        "author": "spacenglish",
        "subreddit": "Linear",
        "permalink": "/r/Linear/comments/1rmjm0e/what_does_the_linear_app_connection_in_chatgpt/",
        "url": "https://www.reddit.com/r/Linear/comments/1rmjm0e/what_does_the_linear_app_connection_in_chatgpt/",
        "score": 3,
        "numComments": 0,
        "createdUtc": 1772816617
      }
    ],
    "nextCursor": null
  }
};

export const SUBREDDIT_DETAILS_A: SubredditDetailsOutput = {
  "found": true,
  "data": {
    "name": "projectmanagement",
    "description": "RULES:\n\nSee [New Reddit] (https://www.reddit.com/r/projectmanagement/) for rules",
    "weeklyActiveUsers": 55428
  }
};

export const SUBREDDIT_DETAILS_B: SubredditDetailsOutput = {
  "found": true,
  "data": {
    "name": "Software_Finder",
    "description": "Official community of Software Finder | softwarefinder.com\n\nShare reviews, discu",
    "weeklyActiveUsers": 2172
  }
};

export const TWITTER_SEARCH: TwitterSearchOutput = {
  "found": true,
  "data": {
    "items": [
      {
        "id": "2094654623495643305",
        "url": "https://x.com/i/web/status/2094654623495643305",
        "text": "https://t.co/chKEo1O705\n\nScience SARU\'s incredibly faithful 2026 adaptation of The Ghost in the Shell is nearing the end of its first cour, and mounting evidence points to a second season arriving to ",
        "authorUsername": "bw_rosas",
        "authorName": "bw rosas",
        "createdUtc": 1788239553,
        "likeCount": 0,
        "replyCount": 0,
        "isReply": false
      },
      {
        "id": "2094598255761834176",
        "url": "https://x.com/i/web/status/2094598255761834176",
        "text": "Podcast Summary | The Shawn Ryan Show: #335 Ed Barnhart - The Amazon Rainforest is Hiding a Lost Civilization?\n\nOverview\n\nDr. Ed Barnhart, a Maya archaeologist and founder of the Maya Exploration Cent",
        "authorUsername": "podcast_quickie",
        "authorName": "Podcast Quickie",
        "createdUtc": 1788226114,
        "likeCount": 0,
        "replyCount": 0,
        "isReply": false
      },
      {
        "id": "2094378193469759924",
        "url": "https://x.com/i/web/status/2094378193469759924",
        "text": "Wrong. Not even slightly wrong, but all the way wrong.\n\nLike every other anti-communist narrative, the \"economic calculation problem\" narrative relies on straw men, half-truths, distortions, and outri",
        "authorUsername": "khrachvik",
        "authorName": "Noah Khrachvik",
        "createdUtc": 1788173647,
        "likeCount": 133,
        "replyCount": 12,
        "isReply": false
      },
      {
        "id": "2094345256821272976",
        "url": "https://x.com/i/web/status/2094345256821272976",
        "text": "\ud83e\udd16 @saturdayrobotic Reading Club #26.1: Video Generation to Robot Manipulation: Bridging Embodiment Gap\n\ud83c\udfa4 @KDharmarajan123 (@UCBerkeley)\nHosts: @junfanzhu98, @aurorafeng_01, @jerryhuang01\nDream2Flow / ",
        "authorUsername": "junfanzhu98",
        "authorName": "Junfan Zhu \u6731\u4fca\u5e06 \u2708\ufe0f IROS",
        "createdUtc": 1788165794,
        "likeCount": 13,
        "replyCount": 1,
        "isReply": false
      }
    ],
    "nextCursor": null
  }
};

export const AHREFS_OVERVIEW_MINE: AhrefsOverviewOutput = {
  "found": true,
  "data": {
    "items": [
      {
        "backlinks": 240573,
        "domain": "linear.app",
        "domainRating": 84,
        "referringDomains": 12235
      }
    ]
  }
};

export const AHREFS_OVERVIEW_RIVAL: AhrefsOverviewOutput = {
  "found": true,
  "data": {
    "items": [
      {
        "backlinks": 140047816,
        "domain": "atlassian.com",
        "domainRating": 92,
        "referringDomains": 122150
      }
    ]
  }
};

export const AHREFS_KEYWORD_A: AhrefsKeywordsOutput = {
  "found": true,
  "data": {
    "items": [
      {
        "country": "us",
        "difficulty": 16,
        "keyword": "issue tracking software",
        "referringDomainsToRank": 18
      }
    ]
  }
};

export const AHREFS_KEYWORD_B: AhrefsKeywordsOutput = {
  "found": true,
  "data": {
    "items": [
      {
        "country": "us",
        "difficulty": 0,
        "keyword": "project management tool for software teams",
        "referringDomainsToRank": 0
      }
    ]
  }
};

export const AHREFS_BACKLINKS: AhrefsBacklinksOutput = {
  "found": true,
  "data": {
    "items": [
      {
        "urlFrom": "https://reclaim.ai/blog/collaboration-platforms",
        "title": "12 Best Online Collaboration Platforms (2026 Comparison) | Reclaim",
        "anchor": "Linear",
        "domainRating": 81
      },
      {
        "urlFrom": "https://motion.dev/",
        "title": "Motion (prev Framer Motion): JavaScript & React animation library",
        "anchor": "",
        "domainRating": 79
      },
      {
        "urlFrom": "https://www.figma.com/resource-library/web-design-and-development/",
        "title": "What Is Web Design and Development? | Figma",
        "anchor": "Linear",
        "domainRating": 92
      }
    ]
  }
};

// What every SKU returns when it has nothing: the shape is present, the list is empty.
export const EMPTY_REDDIT: RedditSearchOutput = { found: false, data: { posts: [], nextCursor: null } };
export const EMPTY_TWITTER: TwitterSearchOutput = { found: false, data: { items: [], nextCursor: null } };

// The head and one social link from the same linear.app capture, with the body
// replaced by filler long enough to pass the readability check.
export const LINEAR_HTML = [
  '<html><head>',
  '<link rel="apple-touch-icon" href="/static/apple-touch-icon.png?v=2" sizes="180x180">',
  '<meta property="og:image" content="https://linear.app/static/og/homepage.jpg">',
  '</head><body>',
  '<a href="https://x.com/linear" rel="noopener noreferrer">X</a>',
  '<a href="https://www.linkedin.com/company/linearapp/">LinkedIn</a>',
  '<img src="/static/brand/logo-dark.svg" alt="Linear logo">',
  '<img src="/static/screenshot.png" alt="A screenshot">',
  '</body></html>',
].join('\n');

export const LINEAR_MARKDOWN = [
  '# Linear',
  'The system for product development.',
  'Purpose-built for planning and building products with AI agents.',
  'Teams use Linear to plan issues, cycles and projects, track bugs, and ship software on a cadence.',
  'Thousands of engineering and product teams run their roadmap here.',
].join('\n\n');

// Long enough to pass the length check, so a test proves the wording is what
// gives a bot wall away rather than the size of the body.
export const BLOCK_PAGE_MARKDOWN = [
  'Just a moment...',
  'Please verify you are human. Checking your browser before you continue.',
  'This process is automatic. Your browser will redirect to the requested content shortly.',
  'Please allow up to five seconds. Ray ID 8f2c1a. Performance and security by a content delivery network.',
].join(' ');
