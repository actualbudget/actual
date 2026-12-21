import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import IconExternalLink from '@theme/Icon/ExternalLink';

import styles from './homepage.module.css';

type RunOption = {
  name: string;
  summary: string;
  // The same four facts for every option, in the same order, so they can be
  // compared across the row.
  budgetLives: string;
  otherDevices: string;
  bankSync: ReactNode;
  cost: string;
  action: {
    label: string;
    to: string;
    isPrimary?: boolean;
    isExternal?: boolean;
  };
};

const options: RunOption[] = [
  {
    name: 'Desktop app',
    summary: 'The simplest start. Download it, open it and begin budgeting.',
    budgetLives: 'On your computer',
    otherDevices: 'This computer only, until you turn on sync',
    bankSync: (
      <>
        After you start the{' '}
        <Link to="/docs/install/desktop-app#setting-up-the-desktop-app-local-server">
          built-in sync server
        </Link>
      </>
    ),
    cost: 'Free',
    action: { label: 'Download Actual', to: '/download', isPrimary: true },
  },
  {
    name: 'Hosted for you',
    summary:
      'PikaPods runs a private sync server for you, with no command line.',
    budgetLives: 'On your server and on each device you use',
    otherDevices: 'Any browser, and your phone',
    bankSync: 'Yes, through a supported provider',
    cost: 'A small monthly fee',
    action: {
      label: 'Set up on PikaPods',
      to: 'https://www.pikapods.com/pods?run=actual',
      isExternal: true,
    },
  },
  {
    name: 'Your own server',
    summary:
      'Run the sync server yourself with Docker, the command-line tool or Fly.io.',
    budgetLives: 'On your server and on each device you use',
    otherDevices: 'Any browser, and your phone',
    bankSync: 'Yes, through a supported provider',
    cost: 'Free, on hardware you provide',
    action: { label: 'Read the setup guides', to: '/docs/install/' },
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
          <h2 className={styles.introTitle}>Three ways to run it</h2>
          <div className={styles.introBody}>
            <p>
              Start on one computer and add the rest when you need it. The app
              is the same whichever you choose, and you can move your budget
              from one to another.
            </p>
          </div>
        </div>

        <div className={styles.options}>
          {options.map(option => (
            <article key={option.name} className={styles.option}>
              <h3 className={styles.optionName}>{option.name}</h3>
              <p className={styles.optionSummary}>{option.summary}</p>
              <Fact label="Where your budget lives">{option.budgetLives}</Fact>
              <Fact label="Other devices">{option.otherDevices}</Fact>
              <Fact label="Bank sync">{option.bankSync}</Fact>
              <Fact label="Cost">{option.cost}</Fact>
              <div className={styles.optionAction}>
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
              </div>
            </article>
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

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      {children}
    </p>
  );
}
