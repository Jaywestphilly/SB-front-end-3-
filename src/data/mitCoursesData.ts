export type UniversityCourseCategory =
  | "Computer Science & AI"
  | "Finance & Economics"
  | "Mathematics";

export interface UniversityCourse {
  id: string;
  snippet: {
    title: string;
    description: string;
    publishedAt: string;
    channelTitle: "MIT OpenCourseWare" | "YaleCourses" | "Stanford Online";
    thumbnails: {
      medium: { url: string };
      default: { url: string };
    };
  };
  category: UniversityCourseCategory;
  playlistUrl: string;
  videoCount: string;
}

export const UNIVERSITY_LECTURES_LAST_UPDATED = "December 15, 2026";

export const FALLBACK_UNIVERSITY_COURSES: UniversityCourse[] = [
  {
    id: "PLUl4u3cNGP63WbdFxL8giv4yhgdMGaZNA",
    snippet: {
      title: "MIT 6.0001 Introduction to Computer Science and Programming in Python",
      description:
        "MIT OpenCourseWare's Fall 2016 introductory course taught by Dr. Ana Bell for students with little or no programming experience. Covers Python basics, decomposition, recursion, debugging, and algorithmic complexity.",
      publishedAt: "2016-09-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/ytpJQpmissU/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/ytpJQpmissU/hqdefault.jpg" },
      },
    },
    category: "Computer Science & AI",
    playlistUrl: "https://www.youtube.com/playlist?list=PLUl4u3cNGP63WbdFxL8giv4yhgdMGaZNA",
    videoCount: "Official Playlist",
  },
  {
    id: "PLtBw6njQRU-rwp5__7C0oIVt26ZgjG9NI",
    snippet: {
      title: "MIT 6.S191 Introduction to Deep Learning",
      description:
        "MIT's introductory deep learning lecture series covering neural networks, sequence modeling, computer vision, generative models, and reinforcement learning.",
      publishedAt: "2023-02-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/QDX-1M5Nj7s/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/QDX-1M5Nj7s/hqdefault.jpg" },
      },
    },
    category: "Computer Science & AI",
    playlistUrl: "https://www.youtube.com/playlist?list=PLtBw6njQRU-rwp5__7C0oIVt26ZgjG9NI",
    videoCount: "Official Playlist",
  },
  {
    id: "PLoROMvodv4rMiGQp3WXShtMGgzqpfVfbU",
    snippet: {
      title: "Stanford CS229 Machine Learning — Prof. Andrew Ng",
      description:
        "Stanford Online's Autumn 2018 graduate machine learning series covering supervised learning, generative algorithms, support vector machines, learning theory, unsupervised learning, and reinforcement learning.",
      publishedAt: "2018-09-24T00:00:00Z",
      channelTitle: "Stanford Online",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/jGwO_UgTS7I/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/jGwO_UgTS7I/hqdefault.jpg" },
      },
    },
    category: "Computer Science & AI",
    playlistUrl: "https://www.youtube.com/playlist?list=PLoROMvodv4rMiGQp3WXShtMGgzqpfVfbU",
    videoCount: "Official Playlist",
  },
  {
    id: "PLUl4u3cNGP63gFHB6xb-kVBiQHYe_4hSi",
    snippet: {
      title: "MIT 6.034 Artificial Intelligence — Prof. Patrick Winston",
      description:
        "MIT OpenCourseWare's Fall 2010 artificial intelligence course covering search, reasoning, constraint satisfaction, game trees, neural nets, and learning principles.",
      publishedAt: "2010-09-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/TjZBTDzGeGg/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/TjZBTDzGeGg/hqdefault.jpg" },
      },
    },
    category: "Computer Science & AI",
    playlistUrl: "https://www.youtube.com/playlist?list=PLUl4u3cNGP63gFHB6xb-kVBiQHYe_4hSi",
    videoCount: "Official Playlist",
  },
  {
    id: "PLUl4u3cNGP63EdVPNLG3ToM6LaEUuStEY",
    snippet: {
      title: "MIT 6.006 Introduction to Algorithms (Spring 2020)",
      description:
        "MIT OpenCourseWare's algorithms course covering data structures, sorting, hashing, graph traversal, shortest paths, and dynamic programming.",
      publishedAt: "2020-02-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/ZA-tUyM_y7s/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/ZA-tUyM_y7s/hqdefault.jpg" },
      },
    },
    category: "Computer Science & AI",
    playlistUrl: "https://www.youtube.com/playlist?list=PLUl4u3cNGP63EdVPNLG3ToM6LaEUuStEY",
    videoCount: "Official Playlist",
  },
  {
    id: "PL8FB14A2200B87185",
    snippet: {
      title: "Yale ECON 252 Financial Markets (2011) — Prof. Robert Shiller",
      description:
        "Open Yale Courses lecture series by Nobel Laureate Robert Shiller examining risk management, behavioral finance, stocks, bonds, real estate, insurance, and banking.",
      publishedAt: "2011-01-18T00:00:00Z",
      channelTitle: "YaleCourses",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/WEDIj9JBTC8/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/WEDIj9JBTC8/hqdefault.jpg" },
      },
    },
    category: "Finance & Economics",
    playlistUrl: "https://www.youtube.com/playlist?list=PL8FB14A2200B87185",
    videoCount: "23 Lectures",
  },
  {
    id: "mit-ocw-15-401-fall-2008",
    snippet: {
      title: "MIT 15.401 Finance Theory I (Fall 2008) — Prof. Andrew Lo",
      description:
        "Official MIT OpenCourseWare course page with full lecture videos, slides, and problem sets covering present value, bonds, equities, CAPM, options, and efficient markets.",
      publishedAt: "2008-09-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/HdHlfiOAJyE/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/HdHlfiOAJyE/hqdefault.jpg" },
      },
    },
    category: "Finance & Economics",
    playlistUrl: "https://ocw.mit.edu/courses/15-401-finance-theory-i-fall-2008/",
    videoCount: "MIT OCW Course",
  },
  {
    id: "PLUl4u3cNGP60V7HxLYRaJMbFzP77bzEjb",
    snippet: {
      title: "MIT 14.01 Principles of Microeconomics (Fall 2023) — Prof. Jonathan Gruber",
      description:
        "MIT OpenCourseWare's microeconomics series covering consumer choice, supply and demand, market competition, monopoly power, market failures, and public policy.",
      publishedAt: "2023-09-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/8ssjKR7nNck/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/8ssjKR7nNck/hqdefault.jpg" },
      },
    },
    category: "Finance & Economics",
    playlistUrl: "https://www.youtube.com/playlist?list=PLUl4u3cNGP60V7HxLYRaJMbFzP77bzEjb",
    videoCount: "Official Playlist",
  },
  {
    id: "PLUl4u3cNGP63ctJIEC1UnZ0btsphnnoHR",
    snippet: {
      title: "MIT 18.S096 Topics in Mathematics with Applications in Finance",
      description:
        "MIT OpenCourseWare lecture series introducing stochastic processes, portfolio math, linear models, volatility, and quantitative market modeling.",
      publishedAt: "2013-09-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/WvMz4N6lG1M/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/WvMz4N6lG1M/hqdefault.jpg" },
      },
    },
    category: "Finance & Economics",
    playlistUrl: "https://www.youtube.com/playlist?list=PLUl4u3cNGP63ctJIEC1UnZ0btsphnnoHR",
    videoCount: "Official Playlist",
  },
  {
    id: "PL221E2BBF13BECF6C",
    snippet: {
      title: "MIT 18.06 Linear Algebra — Prof. Gilbert Strang",
      description:
        "MIT OpenCourseWare's classic linear algebra series covering matrices, vector spaces, eigenvalues, and singular value decomposition — core math behind modern AI and quantitative finance.",
      publishedAt: "2010-05-15T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/7UJ4CFRGd-U/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/7UJ4CFRGd-U/hqdefault.jpg" },
      },
    },
    category: "Mathematics",
    playlistUrl: "https://www.youtube.com/playlist?list=PL221E2BBF13BECF6C",
    videoCount: "35 Lectures",
  },
  {
    id: "PL590CCC2BC5AF3BC1",
    snippet: {
      title: "MIT 18.01 Single Variable Calculus — Prof. David Jerison",
      description:
        "MIT OpenCourseWare's Fall 2006 calculus lecture series covering derivatives, integrals, optimization, Taylor series, and foundational analytical tools.",
      publishedAt: "2006-09-01T00:00:00Z",
      channelTitle: "MIT OpenCourseWare",
      thumbnails: {
        medium: { url: "https://img.youtube.com/vi/7K1sB05pE0A/hqdefault.jpg" },
        default: { url: "https://img.youtube.com/vi/7K1sB05pE0A/hqdefault.jpg" },
      },
    },
    category: "Mathematics",
    playlistUrl: "https://www.youtube.com/playlist?list=PL590CCC2BC5AF3BC1",
    videoCount: "Official Playlist",
  },
];
