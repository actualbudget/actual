// @ts-check
// Note: type annotations allow type checking and IDEs autocompletion

const prismThemes = require('./src/prism-themes');

const defaultOptions = {
  editUrl: 'https://github.com/actualbudget/actual/tree/master/packages/docs',
  beforeDefaultRemarkPlugins: [
    require('./src/remark/mentions'),
    require('./src/remark/enforce-doc-links'),
    require('./src/remark/lazy-images'),
  ],
};

// GitHub and Discord are icons in the navbar. The name stays in the markup for
// screen readers, and shows in the phone menu, where there is room for it.
function navbarIconLink(icon, name) {
  return `<span class="navbar-icon navbar-icon--${icon}" aria-hidden="true"></span><span class="navbar-icon-label">${name}</span>`;
}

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
  url: 'https://actualbudget.org/',
  baseUrl: '/',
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
            type: 'doc',
            docId: 'index',
            label: 'Docs',
            position: 'left',
          },
          {
            to: '/download',
            label: 'Download',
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
            href: 'https://opencollective.com/actual',
            label: 'Donate',
            position: 'right',
          },
          {
            href: 'https://github.com/actualbudget/actual',
            html: navbarIconLink('github', 'GitHub'),
            className: 'navbar-icon-link',
            position: 'right',
          },
          {
            href: 'https://discord.gg/8JfAXSgfRf',
            html: navbarIconLink('discord', 'Discord'),
            className: 'navbar-icon-link',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        links: [
          {
            title: 'Product',
            items: [
              { label: 'Download', to: '/download' },
              { label: 'Try the Demo', href: 'https://demo.actualbudget.org/' },
              { label: 'Release Notes', to: '/docs/releases' },
              { label: 'Blog', to: '/blog' },
            ],
          },
          {
            title: 'Docs',
            items: [
              { label: 'Documentation', to: '/docs/' },
              { label: 'Installing Actual', to: '/docs/install/' },
              { label: 'A Tour of Actual', to: '/docs/tour/' },
              { label: 'FAQ', to: '/docs/faq' },
              { label: 'API', to: '/docs/api/' },
            ],
          },
          {
            title: 'Community',
            items: [
              { label: 'Discord', href: 'https://discord.gg/8JfAXSgfRf' },
              {
                label: 'GitHub',
                href: 'https://github.com/actualbudget/actual',
              },
              { label: 'Contributing', to: '/docs/contributing/' },
            ],
          },
          {
            title: 'Project',
            items: [
              { label: 'Donate', href: 'https://opencollective.com/actual' },
              { label: 'Privacy Policy', to: '/docs/privacy-policy' },
              {
                label: 'Website Source',
                href: 'https://github.com/actualbudget/actual/tree/master/packages/docs',
              },
              {
                label: 'RSS Feed',
                href: 'https://actualbudget.org/blog/rss.xml',
              },
            ],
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
