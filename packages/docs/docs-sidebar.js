/**
 * Creating a sidebar enables you to:
 - create an ordered group of docs
 - render a sidebar for each doc of that group
 - provide next/previous navigation

 The sidebars can be generated from the filesystem, or explicitly defined here.

 Create as many sidebars as you want.
 */

// @ts-check

// A section header opens a page that lists what the section holds, so the
// breadcrumbs above every page lead somewhere.
function sectionPage(slug, description) {
  return { type: 'generated-index', slug, description };
}

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  docs: [
    'index',
    {
      type: 'category',
      label: 'Getting Started',
      collapsed: false,
      className: 'no-indent section-header',
      link: sectionPage(
        '/getting-started',
        'Find your way around Actual, install it, and set up your first budget.',
      ),
      items: [
        'getting-started/roadmap-for-new-users',
        {
          type: 'category',
          label: 'A Tour of Actual',
          link: { type: 'doc', id: 'tour/index' },
          items: [
            'tour/user-interface',
            'tour/budget',
            'tour/accounts',
            'tour/reports',
            'tour/schedules',
            'tour/payees',
            'tour/rules',
          ],
        },
        {
          type: 'category',
          label: 'Installing Actual',
          link: { type: 'doc', id: 'install/index' },
          items: ['install/desktop-app', 'install/pikapods'],
        },
        'getting-started/starting-fresh',
        'getting-started/envelope-budgeting',
        {
          type: 'category',
          label: 'Switching from Another App',
          link: { type: 'doc', id: 'migration/index' },
          items: ['migration/ynab4', 'migration/nynab'],
        },
      ],
    },

    {
      type: 'category',
      label: 'Using Actual',
      className: 'no-indent section-header',
      link: sectionPage(
        '/using-actual',
        'How each part of the app works, from budgeting and accounts to reports and settings.',
      ),
      items: [
        {
          type: 'category',
          label: 'Budgeting',
          link: { type: 'doc', id: 'budgeting/index' },
          items: ['budgeting/categories', 'getting-started/tracking-budget'],
        },
        {
          type: 'category',
          label: 'Accounts',
          link: { type: 'doc', id: 'accounts/index' },
          items: ['accounts/reconciliation'],
        },
        {
          type: 'category',
          label: 'Transactions',
          link: sectionPage(
            '/transactions',
            'Import transactions, then filter, edit and organize them.',
          ),
          items: [
            'transactions/importing',
            'transactions/filters',
            'transactions/transfers',
            'transactions/merging',
            'transactions/bulk-editing',
            'transactions/split-transactions',
            'transactions/tags',
          ],
        },
        {
          type: 'category',
          label: 'Bank Sync',
          link: { type: 'doc', id: 'advanced/bank-sync' },
          items: [
            'advanced/bank-sync/akahu',
            'advanced/bank-sync/enable-banking',
            'advanced/bank-sync/gocardless',
            'advanced/bank-sync/simplefin',
            'advanced/bank-sync/pluggyai',
          ],
        },
        {
          type: 'category',
          label: 'Payees',
          link: { type: 'doc', id: 'transactions/payees' },
          items: ['transactions/payee-locations'],
        },
        {
          type: 'category',
          label: 'Rules',
          link: { type: 'doc', id: 'budgeting/rules/index' },
          items: ['budgeting/rules/custom'],
        },
        'schedules',
        {
          type: 'category',
          label: 'Reports',
          link: { type: 'doc', id: 'reports/index' },
          items: [
            'reports/custom-reports',
            'reports/monte-carlo-analysis',
            'reports/sankey-report',
          ],
        },
        'notifications',
        {
          type: 'category',
          label: 'Guides',
          link: sectionPage(
            '/guides',
            'How to handle common situations in your budget, such as credit cards, joint accounts and refunds.',
          ),
          items: [
            'budgeting/returns-and-reimbursements',
            'budgeting/credit-cards/index',
            {
              type: 'doc',
              id: 'budgeting/credit-cards/paying-in-full',
              label: 'Credit Cards: Paying in Full',
            },
            {
              type: 'doc',
              id: 'budgeting/credit-cards/carrying-debt',
              label: 'Credit Cards: Carrying Debt',
            },
            'budgeting/multi-currency',
            'budgeting/joint-accounts',
            'advanced/restart',
            'advanced/scripts/modify-transfers',
            'getting-started/tips-tricks',
          ],
        },
        {
          type: 'category',
          label: 'Settings',
          link: { type: 'doc', id: 'settings/index' },
          items: ['custom-themes', 'custom-themes-variables'],
        },
        {
          type: 'category',
          label: 'Experimental Features',
          link: { type: 'doc', id: 'experimental/index' },
          items: [
            'experimental/budget-automation',
            'experimental/goal-templates',
            'experimental/monthly-cleanup',
            'experimental/rule-templating',
            'experimental/formulas',
            'experimental/balance-forecast-report',
            'experimental/budget-analysis-report',
            'experimental/redesigned-sidebar',
          ],
        },
      ],
    },

    {
      type: 'category',
      label: 'Sync and Backups',
      className: 'no-indent section-header',
      link: sectionPage(
        '/sync-and-backups',
        'Keep your budget in sync across your devices, and keep a backup of it.',
      ),
      items: [
        'getting-started/sync',
        'getting-started/manage-files',
        'backup-restore/backup',
        'backup-restore/restore',
      ],
    },

    {
      type: 'category',
      label: 'Self-Hosting',
      className: 'no-indent section-header',
      link: sectionPage(
        '/self-hosting',
        'Run your own Actual server, configure it, and fix problems with it.',
      ),
      items: [
        'install/docker',
        'install/cli-tool',
        'install/fly',
        'install/build-from-source',
        {
          type: 'category',
          label: 'Server Configuration',
          link: { type: 'doc', id: 'config/index' },
          items: [
            'config/https',
            'config/reverse-proxies',
            'config/oauth-auth',
            'config/multi-user',
            'advanced/http-header-auth',
          ],
        },
        'troubleshooting/server',
        'troubleshooting/reset_password',
      ],
    },

    {
      type: 'category',
      label: 'For Developers',
      className: 'no-indent section-header',
      link: sectionPage(
        '/developers',
        'Read and change a budget from your own code, with the API, the command line or ActualQL.',
      ),
      items: [
        'api/index',
        'api/reference',
        'api/cli',
        {
          type: 'category',
          label: 'ActualQL',
          link: { type: 'doc', id: 'api/actual-ql/index' },
          items: ['api/actual-ql/functions', 'api/actual-ql/examples'],
        },
      ],
    },

    {
      type: 'category',
      label: 'Help',
      className: 'no-indent section-header',
      link: sectionPage(
        '/help',
        'Answers to common questions, fixes for known problems, and where to ask for help.',
      ),
      items: [
        'faq',
        {
          type: 'category',
          label: 'Troubleshooting',
          link: sectionPage(
            '/troubleshooting',
            'Fixes for problems you may run into while using Actual.',
          ),
          items: [
            'troubleshooting/browser-storage',
            'troubleshooting/shared-array-buffer',
            'troubleshooting/data-folder-access',
            'troubleshooting/edge-browser',
          ],
        },
        // Lives in the community sidebar. A ref links to it from here without
        // moving it.
        { type: 'ref', id: 'community/index' },
      ],
    },
  ],
  communitySidebar: [
    'community/index',
    'vision',
    'community-repos',
    'releases',
    'upcoming-release-notes',
    {
      type: 'link',
      label: 'Open Bug Reports',
      href: 'https://github.com/actualbudget/actual/issues',
    },
    {
      type: 'link',
      label: 'Feature Requests',
      href: 'https://github.com/actualbudget/actual/issues?q=label%3A%22needs+votes%22+sort%3Areactions-%2B1-desc+',
    },
    {
      type: 'link',
      label: 'Chat with us on Discord',
      href: 'https://discord.gg/8JfAXSgfRf',
    },
    {
      type: 'category',
      label: 'Contributing',
      className: 'no-indent section-header',
      link: { type: 'doc', id: 'contributing/index' },
      items: [
        {
          type: 'category',
          label: 'The Actual Project Structure',
          link: { type: 'doc', id: 'contributing/project-details/index' },
          items: [
            'contributing/project-details/database',
            'contributing/project-details/architecture',
            'contributing/project-details/feature-flags',
            'contributing/project-details/electron',
            'contributing/project-details/migrations',
            'contributing/project-details/advice',
          ],
        },
        'contributing/ai-usage-policy',
        'contributing/development-setup',
        'contributing/testing',
        'contributing/code-style',
        'contributing/troubleshooting',
        'contributing/i18n',
        'contributing/preview-builds',
        'contributing/windows',
        'contributing/writing-docs',
        {
          type: 'category',
          label: 'Maintainer Handbook',
          link: sectionPage(
            '/contributing/maintainer-handbook',
            'How the maintainers release Actual, triage issues and manage the project\u2019s funds.',
          ),
          items: [
            'contributing/releasing',
            'contributing/leadership/funding',
            'contributing/leadership/triaging-issues',
            'contributing/leadership/new-core-contributors-guide',
            'contributing/leadership/maintainer-onboarding',
            'contributing/leadership/architecture-decision-records',
            'contributing/leadership/cursor-ide',
            'contributing/leadership/paying-contributors',
          ],
        },
      ],
    },
  ],
};
module.exports = sidebars;
