import type { ComponentType, SVGProps } from 'react';

import AppleLogo from '@site/static/img/apple.svg';
import LinuxLogo from '@site/static/img/linux.svg';
import WindowsLogo from '@site/static/img/win.svg';

import styles from './DesktopDownloads.module.css';

// The values the inline script in docusaurus.config.js writes to the
// `data-platform` attribute on <html>. The stylesheet shows the matching
// featured panel and hides that platform's row in the list.
type PlatformId = 'windows' | 'mac' | 'linux';

type Download = {
  // Label where the platform is already named, such as the featured panel.
  label: string;
  // Label in the list of all platforms.
  listLabel: string;
  url: string;
};

type Platform = {
  id: PlatformId;
  name: string;
  // An empty `title` drops the tooltip text the source SVG files carry.
  Logo: ComponentType<SVGProps<SVGSVGElement> & { title?: string }>;
  // The first button is the recommended download.
  buttons: Download[];
  alternativesIntro?: string;
  alternatives: Download[];
  hint?: string;
};

const releaseUrl =
  'https://github.com/actualbudget/actual/releases/latest/download';

const platforms: Platform[] = [
  {
    id: 'windows',
    name: 'Windows',
    Logo: WindowsLogo,
    buttons: [
      {
        label: 'Get it from the Microsoft Store',
        listLabel: 'Microsoft Store',
        url: 'https://apps.microsoft.com/detail/9p2hmlhsdbrm?cid=actualbudget.org&mode=direct',
      },
    ],
    alternativesIntro: 'Or download the installer:',
    alternatives: [
      {
        label: '64-bit (x64)',
        listLabel: 'Installer (x64)',
        url: `${releaseUrl}/Actual-windows-x64.exe`,
      },
      {
        label: 'ARM64',
        listLabel: 'Installer (ARM64)',
        url: `${releaseUrl}/Actual-windows-arm64.exe`,
      },
    ],
  },
  {
    id: 'mac',
    name: 'macOS',
    Logo: AppleLogo,
    buttons: [
      {
        label: 'Download for Apple Silicon',
        listLabel: 'Apple Silicon',
        url: `${releaseUrl}/Actual-mac-arm64.dmg`,
      },
      {
        label: 'Download for Intel',
        listLabel: 'Intel',
        url: `${releaseUrl}/Actual-mac-x64.dmg`,
      },
    ],
    alternatives: [],
    hint: 'Not sure which Mac you have? Open the Apple menu and choose About This Mac. A Chip line means Apple Silicon. A Processor line means Intel.',
  },
  {
    id: 'linux',
    name: 'Linux',
    Logo: LinuxLogo,
    buttons: [
      {
        label: 'Get it from Flathub',
        listLabel: 'Flathub',
        url: 'https://flathub.org/en/apps/com.actualbudget.actual',
      },
    ],
    alternativesIntro: 'Or download the AppImage:',
    alternatives: [
      {
        label: '64-bit (x64)',
        listLabel: 'AppImage (x64)',
        url: `${releaseUrl}/Actual-linux-x86_64.AppImage`,
      },
      {
        label: 'ARM64',
        listLabel: 'AppImage (ARM64)',
        url: `${releaseUrl}/Actual-linux-arm64.AppImage`,
      },
    ],
  },
];

export function DesktopDownloads() {
  return (
    <div className={styles.downloads}>
      {platforms.map(platform => (
        <FeaturedDownload key={platform.id} platform={platform} />
      ))}

      <h2 className={styles.listHeading}>
        <span className={styles.whenDetected}>Other Platforms</span>
        <span className={styles.whenUnknown}>Choose Your Platform</span>
      </h2>
      <ul className={styles.list}>
        {platforms.map(platform => (
          <PlatformRow key={platform.id} platform={platform} />
        ))}
      </ul>
    </div>
  );
}

type PlatformProps = {
  platform: Platform;
};

function FeaturedDownload({ platform }: PlatformProps) {
  const { Logo } = platform;

  return (
    <section className={styles.featured} data-platform={platform.id}>
      <h2 className={styles.featuredTitle}>
        <Logo
          className={styles.logo}
          width={22}
          height={22}
          title=""
          aria-hidden
        />
        <span>Actual for {platform.name}</span>
      </h2>
      <p className={styles.featuredNote}>
        This looks like your computer. Other platforms are below.
      </p>

      <div className={styles.buttons}>
        {platform.buttons.map((download, index) => (
          <a
            key={download.url}
            href={download.url}
            className={`${styles.button} ${
              index === 0 ? styles.buttonPrimary : styles.buttonSecondary
            }`}
          >
            {download.label}
          </a>
        ))}
      </div>

      {platform.alternatives.length > 0 && (
        <p className={styles.alternatives}>
          {platform.alternativesIntro}{' '}
          {platform.alternatives.map((download, index) => (
            <span key={download.url}>
              {index > 0 && ' or '}
              <a href={download.url}>
                {download.label}
                <span className={styles.visuallyHidden}>
                  {' '}
                  for {platform.name}
                </span>
              </a>
            </span>
          ))}
        </p>
      )}

      {platform.hint && <p className={styles.hint}>{platform.hint}</p>}
    </section>
  );
}

function PlatformRow({ platform }: PlatformProps) {
  const { Logo } = platform;

  return (
    <li className={styles.row} data-platform={platform.id}>
      <span className={styles.rowName}>
        <Logo
          className={styles.logo}
          width={18}
          height={18}
          title=""
          aria-hidden
        />
        {platform.name}
      </span>
      <span className={styles.rowLinks}>
        {[...platform.buttons, ...platform.alternatives].map(download => (
          <a key={download.url} href={download.url}>
            {download.listLabel}
            <span className={styles.visuallyHidden}> for {platform.name}</span>
          </a>
        ))}
      </span>
    </li>
  );
}
