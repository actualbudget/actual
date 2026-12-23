import Link from '@docusaurus/Link';
import IconExternalLink from '@theme/Icon/ExternalLink';
import ThemedImage from '@theme/ThemedImage';

import styles from './homepage.module.css';

export function HomeHero() {
  return (
    <header className={styles.hero}>
      <div className={styles.shell}>
        <h1 className={styles.heroTitle}>Your Finances&nbsp;— made simple</h1>
        <p className={styles.heroLead}>
          Actual is a free, open-source budgeting app used by over 140,000
          people. It runs on your own computer, with no account to create and no
          subscription to pay. You can also use it on your phone and link it to
          your bank.
        </p>
        <div className={styles.actions}>
          {/* The main button favours neither way of getting Actual: it leads
              to the section that sets the two side by side. */}
          <Link
            className={`${styles.button} ${styles.buttonPrimary}`}
            to="#getting-started"
            onClick={scrollSmoothlyOnce}
          >
            Get started
          </Link>
          <Link
            className={`${styles.button} ${styles.buttonSecondary}`}
            to="https://demo.actualbudget.org/"
          >
            Try the demo
            <IconExternalLink />
          </Link>
        </div>
        <ul className={styles.heroWays}>
          <li>
            <strong>Desktop app</strong> for Windows, macOS and Linux:{' '}
            <Link to="/download">download it for free</Link>.
          </li>
          <li>
            <strong>Web app</strong> in any browser:{' '}
            <Link to="https://www.pikapods.com/pods?run=actual">
              set up on PikaPods in 2 minutes
            </Link>
            , or <Link to="/docs/install/">host it yourself</Link>.
          </li>
        </ul>
        <div className={styles.shotFrame}>
          <ThemedImage
            className={styles.shot}
            alt="The budget screen in Actual. Each month has a column showing what was budgeted, spent and left over in every category."
            sources={{
              light: '/img/homepage/actual-main-budget.webp',
              dark: '/img/homepage/actual-main-budget-dark.webp',
            }}
            width={1900}
            height={1069}
            // Both themes' images are in the page, and an eager one downloads
            // even while hidden. Lazy fetches only the one that is shown.
            loading="lazy"
          />
        </div>
      </div>
    </header>
  );
}

// Makes the jump that this click starts a smooth scroll, then puts instant
// scrolling back. Leaving smooth scrolling on for the page would also animate
// the jump to the top that the site makes on every change of page.
function scrollSmoothlyOnce() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const root = document.documentElement;
  root.style.scrollBehavior = 'smooth';
  const restore = () => {
    root.style.scrollBehavior = '';
  };
  window.addEventListener('scrollend', restore, { once: true });
  // For browsers without the scrollend event, and for a click made when the
  // section is already in place, so that nothing scrolls.
  window.setTimeout(restore, 1500);
}
