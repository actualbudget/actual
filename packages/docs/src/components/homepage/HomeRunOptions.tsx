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
    isPrimary?: boolean;
    isExternal?: boolean;
  };
};

// Actual is an app you install, and a sync server is something you can add to
// it. Each group says once what all of its options give you, so an option
// only has to say how it differs from its neighbours.
type RunGroup = {
  title: string;
  description: string;
  note?: ReactNode;
  options: RunOption[];
};

const groups: RunGroup[] = [
  {
    title: 'Install the app',
    description:
      'Your budget lives on your own device. It is free, and there is nothing else to set up.',
    options: [
      {
        name: 'Desktop app',
        summary: 'For Windows, macOS and Linux.',
        action: { label: 'Download Actual', to: '/download', isPrimary: true },
      },
    ],
  },
  {
    title: 'Add a sync server',
    description:
      'Optional. A server keeps your devices in sync, gives you Actual in any browser, including on your phone, and lets you use bank sync.',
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
          'Free on your own hardware. Run it with Docker or the command-line tool, or pay to host it on Fly.io.',
        action: { label: 'Read the setup guides', to: '/docs/install/' },
      },
    ],
  },
];

export function HomeRunOptions() {
  return (
    <section
      id="run"
      className={`${styles.section} ${styles.run} ${styles.anchorTarget}`}
    >
      <div className={styles.shell}>
        <div className={styles.intro}>
          <h2 className={styles.introTitle}>Getting started</h2>
          <div className={styles.introBody}>
            <p>
              Use the app, a server, or both. You can change your setup later
              and keep your budget.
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
                      className={`${styles.button} ${
                        option.action.isPrimary
                          ? styles.buttonPrimary
                          : styles.buttonSecondary
                      }`}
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
