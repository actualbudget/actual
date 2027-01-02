import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import type { PropSidebarItem } from '@docusaurus/plugin-content-docs';
import {
  filterDocCardListItems,
  findFirstSidebarItemLink,
  useCurrentSidebarSiblings,
} from '@docusaurus/plugin-content-docs/client';
import type { Props } from '@theme/DocCardList';

import styles from './styles.module.css';

type LinkedItem = Exclude<PropSidebarItem, { type: 'html' }>;

function linkedItems(items: PropSidebarItem[]): LinkedItem[] {
  return filterDocCardListItems(items).filter(
    (item): item is LinkedItem => item.type !== 'html',
  );
}

function Entry({ item }: { item: LinkedItem }) {
  const pageNames =
    item.type === 'category'
      ? linkedItems(item.items).map(page => page.label)
      : [];

  return (
    <li className={styles.entry}>
      <Link className={styles.entryTitle} to={findFirstSidebarItemLink(item)}>
        {item.label}
      </Link>
      {pageNames.length > 0 && (
        <p className={styles.entryPages}>{pageNames.join(', ')}</p>
      )}
    </li>
  );
}

function CurrentSidebarSiblings({ className }: Props) {
  const items = useCurrentSidebarSiblings();
  return <DocCardList items={items} className={className} />;
}

// Section pages use this in place of the theme's grid of cards. A card shows a
// line cut from the page's text, or only a count of pages for a group. A row
// here names the pages in its group, and a page has a row to itself.
export default function DocCardList({ items, className }: Props): ReactNode {
  if (!items) {
    return <CurrentSidebarSiblings className={className} />;
  }

  return (
    <ul className={[styles.list, className].filter(Boolean).join(' ')}>
      {linkedItems(items).map(item => (
        <Entry key={item.label} item={item} />
      ))}
    </ul>
  );
}
