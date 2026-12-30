import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import type { PropSidebarItem } from '@docusaurus/plugin-content-docs';
import {
  filterDocCardListItems,
  findFirstSidebarItemLink,
  useCurrentSidebarSiblings,
} from '@docusaurus/plugin-content-docs/client';
import type { Props } from '@theme/DocCardList';
import clsx from 'clsx';

import styles from './styles.module.css';

type LinkedItem = Exclude<PropSidebarItem, { type: 'html' }>;

function linkedItems(items: PropSidebarItem[]): LinkedItem[] {
  return filterDocCardListItems(items).filter(
    (item): item is LinkedItem => item.type !== 'html',
  );
}

type PageLinkProps = {
  item: LinkedItem;
  className?: string;
};

function PageLink({ item, className }: PageLinkProps) {
  return (
    <Link className={className} to={findFirstSidebarItemLink(item)}>
      {item.label}
    </Link>
  );
}

function Entry({ item }: { item: LinkedItem }) {
  const pages = item.type === 'category' ? linkedItems(item.items) : [];

  return (
    <li className={styles.entry}>
      <PageLink item={item} className={styles.entryTitle} />
      {pages.length > 0 && (
        <ul className={styles.pages}>
          {pages.map(page => (
            <li key={page.label}>
              <PageLink item={page} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function CurrentSidebarSiblings({ className }: Props) {
  const items = useCurrentSidebarSiblings();
  return <DocCardList items={items} className={className} />;
}

// Section pages use this in place of the theme's grid of cards. A card shows a
// line cut from the page's text, or only a count of pages for a group. This
// lists the pages themselves, so each one in the section is a click away.
export default function DocCardList({ items, className }: Props): ReactNode {
  if (!items) {
    return <CurrentSidebarSiblings className={className} />;
  }

  return (
    <ul className={clsx(styles.list, className)}>
      {linkedItems(items).map(item => (
        <Entry key={item.label} item={item} />
      ))}
    </ul>
  );
}
