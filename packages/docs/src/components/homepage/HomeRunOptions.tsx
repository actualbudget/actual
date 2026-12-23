import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import IconExternalLink from '@theme/Icon/ExternalLink';

import styles from './homepage.module.css';

type RunOption = {
  name: string;
  summary: string;
  action: {
    label: string;
    to: string;
    isExternal?: boolean;
  };
};

// Actual comes as a desktop app and as a web app, and the page treats them as
// equals: neither group is the main one, so no button here is the primary
// one. Each group says once what all of its options give you, so an option
// only has to say how it differs from its neighbours.
type RunGroup = {
  title: string;
  description: string;
  note?: ReactNode;
  options: RunOption[];
};

const groups: RunGroup[] = [
  {
    title: 'Desktop app',
    description:
      'A standalone app, with nothing else to set up. Your budget lives on that one device and does not sync with others on its own.',
    options: [
      {
        name: 'Free download',
        summary: 'For Windows, macOS and Linux.',
        action: { label: 'Download Actual', to: '/download' },
      },
    ],
  },
  {
    title: 'Web app and server',
    description:
      'The most fully featured way to run Actual. Open it in any browser, including on your phone, and the server keeps your devices in sync and lets you use bank sync.',
    note: (
      <>
        The desktop app can also{' '}
        <Link to="/docs/install/desktop-app#setting-up-the-desktop-app-local-server">
          run a sync server of its own
        </Link>
        .
      </>
    ),
    options: [
      {
        name: 'Hosted for you',
        summary:
          'PikaPods runs it for a small monthly fee, with no command line.',
        action: {
          label: 'Set up on PikaPods',
          to: 'https://www.pikapods.com/pods?run=actual',
          isExternal: true,
        },
      },
      {
        name: 'Your own server',
        summary:
          'Free on your own hardware. Run it with Docker or the command-line tool.',
        action: { label: 'Read the setup guides', to: '/docs/install/' },
      },
    ],
  },
];

export function HomeRunOptions() {
  return (
    <section
      id="getting-started"
      className={`${styles.section} ${styles.run} ${styles.anchorTarget}`}
    >
      <div className={styles.shell}>
        <div className={styles.intro}>
          <h2 className={styles.introTitle}>Getting started</h2>
          <div className={styles.introBody}>
            <p>
              Use the desktop app, the web app, or both. You can switch between
              them later without losing your budget.
            </p>
          </div>
        </div>

        <div className={styles.runGroups}>
          {groups.map(group => (
            <div key={group.title} className={styles.runGroup}>
              <div>
                <h3 className={styles.runGroupTitle}>{group.title}</h3>
                <p className={styles.runGroupDescription}>
                  {group.description}
                </p>
                {group.note && (
                  <p className={styles.runGroupNote}>{group.note}</p>
                )}
              </div>
              <div className={styles.runOptions}>
                {group.options.map(option => (
                  <article key={option.name} className={styles.runOption}>
                    <h4 className={styles.runOptionName}>{option.name}</h4>
                    <p className={styles.runOptionSummary}>{option.summary}</p>
                    <Link
                      className={`${styles.button} ${styles.buttonSecondary}`}
                      to={option.action.to}
                    >
                      {option.action.label}
                      {option.action.isExternal && <IconExternalLink />}
                    </Link>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className={styles.disclosure}>
          PikaPods donates 20% of the fees from people running Actual to{' '}
          <Link to="https://opencollective.com/actual">
            our Open Collective
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
