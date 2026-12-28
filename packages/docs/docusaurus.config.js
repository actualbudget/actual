// @ts-check
// Note: type annotations allow type checking and IDEs autocompletion

const prismThemes = require('./src/prism-themes');

const docVersions = require('./doc-versions.json');

const DOCS_DOMAIN = 'https://actualbudget.org';
const CURRENT_DOCS_URL = `${DOCS_DOMAIN}/docs/`;

const isDeployPreview = process.env.CONTEXT === 'deploy-preview';
const DOCS_URL =
  (isDeployPreview && process.env.DEPLOY_PRIME_URL) || DOCS_DOMAIN;

const isDev = process.env.NODE_ENV === 'development';
// DOCS_NEXT is set by the workflow that deploys master to next--
const isNext = isDev || isDeployPreview || process.env.DOCS_NEXT === 'true';
const activeVersion = isNext ? 'next' : docVersions.current;
// Only the current release on actualbudget.org is indexed. DOCS_PRODUCTION is
// set by the release workflow; CONTEXT covers Netlify's own production builds.
const isProduction =
  process.env.DOCS_PRODUCTION === 'true' ||
  process.env.CONTEXT === 'production';

const versionDropdownItems = Object.entries(docVersions.versions || {}).map(
  ([version, url]) => {
    const isCurrent = version === activeVersion;
    const label = version === 'next' ? 'Next' : `v${version}`;
    const key = isCurrent ? 'to' : 'href';
    const link = isCurrent ? '/docs/' : url;

    return { label, [key]: link };
  },
);

const defaultOptions = {
  editUrl: 'https://github.com/actualbudget/actual/tree/master/packages/docs',
  beforeDefaultRemarkPlugins: [
    require('./src/remark/mentions'),
    require('./src/remark/enforce-doc-links'),
    require('./src/remark/lazy-images'),
  ],
};

// Records the visitor's desktop platform on <html data-platform> before the
// first paint, the same way Docusaurus records the color mode. The download
// page reads it to lead with the right download without a flash. Phones,
// tablets and ChromeOS are left unset, and the page then lists every platform.
// An iPad reports itself as a Mac, so a Mac with a touch screen is left unset.
const detectPlatformScript = `
(function () {
  try {
    var hint = (navigator.userAgentData && navigator.userAgentData.platform) || '';
    var agent = navigator.userAgent || '';
    var platform = '';
    if (/Android|iPhone|iPad|iPod|CrOS/.test(agent) || /Android|Chrome OS|Chromium OS|iOS/.test(hint)) {
      platform = '';
    } else if (/Windows/.test(hint || agent)) {
      platform = 'windows';
    } else if (/Mac/i.test(hint || agent)) {
      platform = navigator.maxTouchPoints > 1 ? '' : 'mac';
    } else if (/Linux/.test(hint || agent)) {
      platform = 'linux';
    }
    if (platform) {
      document.documentElement.setAttribute('data-platform', platform);
    }
  } catch (error) {}
})();
`.replace(/\s*\n\s*/g, '');

/** @type {import('@docusaurus/types').Config} */
module.exports = {
  title: 'Actual Budget',
  tagline: 'Your finances - made simple',
  url: `${DOCS_URL}/`,
  baseUrl: '/',
  noIndex: !isProduction,
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  favicon: 'img/favicon.ico',
  headTags: [
    {
      tagName: 'script',
      attributes: {},
      innerHTML: detectPlatformScript,
    },
  ],

  projectName: 'actualbudget.github.io',
  organizationName: 'actualbudget',
  deploymentBranch: 'main',

  // Even if you don't use internalization, you can use this field to set useful
  // metadata like html lang. For example, if your site is Chinese, you may want
  // to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  customFields: {
    mainHost: new URL(DOCS_DOMAIN).hostname,
    currentDocsUrl: CURRENT_DOCS_URL,
    docVersion: docVersions.current,
    isNext,
  },

  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },

  themes: ['@docusaurus/theme-mermaid'],

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          routeBasePath: 'docs',
          sidebarPath: require.resolve('./docs-sidebar.js'),
          ...defaultOptions,
        },
        blog: {
          ...defaultOptions,
          blogSidebarTitle: 'All posts',
          blogSidebarCount: 'ALL',
          feedOptions: {
            type: 'rss',
            title: 'Actual Budget Blog',
            description:
              'Stay updated with the latest blog posts from Actual Budget',
            copyright: `Copyright © ${new Date().getFullYear()} Actual Budget. All rights reserved.`,
          },
          onUntruncatedBlogPosts: 'ignore',
        },
        theme: {
          customCss: [
            require.resolve('@fontsource-variable/inter/wght.css'),
            require.resolve('@fontsource-variable/inter/wght-italic.css'),
            require.resolve('./src/css/custom.css'),
          ],
        },
      }),
    ],
  ],
  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      image: 'img/og.webp',
      navbar: {
        title: 'Actual Budget',
        logo: {
          alt: 'Actual Open Source',
          src: 'img/logo.webp',
        },
        items: [
          {
            to: '/#features',
            // never render as active
            activeBaseRegex: '^$',
            label: 'Features',
            position: 'left',
          },
          {
            type: 'docSidebar',
            sidebarId: 'tourSidebar',
            label: 'Tour',
            position: 'left',
          },
          {
            type: 'doc',
            docId: 'index',
            label: 'Docs',
            position: 'left',
          },
          {
            to: 'blog',
            label: 'Blog',
            position: 'left',
          },
          {
            type: 'docSidebar',
            sidebarId: 'communitySidebar',
            label: 'Community',
            position: 'left',
          },
          {
            to: '/download',
            label: 'Download',
            position: 'left',
          },
          {
            href: 'https://opencollective.com/actual',
            label: 'Donate',
            position: 'left',
          },
          ...(activeVersion
            ? [
                {
                  type: 'custom-versionDropdown',
                  position: 'right',
                  label:
                    activeVersion === 'next' ? 'Next' : `v${activeVersion}`,
                  items: versionDropdownItems,
                },
              ]
            : []),
          {
            href: 'https://discord.gg/8JfAXSgfRf',
            label: 'Discord',
            position: 'right',
          },
          {
            href: 'https://github.com/actualbudget/actual',
            label: 'GitHub',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        links: [
          {
            label: 'Discord',
            href: 'https://discord.gg/8JfAXSgfRf',
          },
          {
            label: 'GitHub',
            href: 'https://github.com/actualbudget/actual',
          },
          {
            href: 'https://opencollective.com/actual',
            label: 'Donate',
          },
          {
            label: 'Website Source',
            href: 'https://github.com/actualbudget/actual/tree/master/packages/docs',
          },
          {
            label: 'Privacy Policy',
            to: '/docs/privacy-policy',
          },
          {
            label: 'RSS Feed',
            href: 'https://actualbudget.org/blog/rss.xml',
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} Actual Budget. Built with Docusaurus.`,
      },
      prism: {
        theme: prismThemes.light,
        darkTheme: prismThemes.dark,
        additionalLanguages: ['nginx'],
      },

      colorMode: {
        defaultMode: 'light',
        disableSwitch: false,
        respectPrefersColorScheme: true,
      },
    }),
  plugins: [
    [
      '@docusaurus/plugin-client-redirects',
      {
        redirects: [
          {
            from: '/contact',
            to: '/docs/community/',
          },
          {
            from: '/docs/actual-server-repo-move',
            to: '/docs/install/',
          },
          {
            from: '/docs/experimental/monte-carlo-analysis',
            to: '/docs/reports/monte-carlo-analysis',
          },
          {
            from: '/docs/experimental/sankey-report',
            to: '/docs/reports/sankey-report',
          },
        ],
      },
    ],
    [
      '@docusaurus/plugin-ideal-image',
      {
        quality: 70,
        max: 1030, // max resized image's size.
        min: 640, // min resized image's size. if original is lower, use that size.
        steps: 2, // the max number of images generated between min and max (inclusive)
        disableInDev: false,
      },
    ],
    [
      require.resolve('@easyops-cn/docusaurus-search-local'),
      /** @type {import("@easyops-cn/docusaurus-search-local").PluginOptions} */
      ({
        hashed: true,
        indexDocs: true,
        indexPages: false,
        language: 'en',
        ignoreFiles: [
          // Release notes are left out of search: they make up over a third of the index
          /^blog\/release-/,
          'docs/upcoming-release-notes',
          // Blog list pages have no content of their own
          /^blog\/(page|archive|authors)(\/|$)/,
        ],
        ignoreCssSelectors: [
          // Keep the release notes page findable by its title, but leave its content out of search
          '.docs-doc-id-releases .theme-doc-markdown > :not(header)',
          '.docs-doc-id-releases meta[name="description"]',
        ],
      }),
    ],
  ],
};
