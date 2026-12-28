import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Input } from '@actual-app/components/input';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import type { CleanupGroup } from '#hooks/useCleanupGroups';

type CleanupGroupPickerProps = {
  id?: string;
  groups: CleanupGroup[];
  onSelect: (groupId: string) => void;
  onCreate: (name: string) => Promise<string>;
  placeholder?: string;
  autoFocus?: boolean;
};

export function CleanupGroupPicker({
  id,
  groups,
  onSelect,
  onCreate,
  placeholder,
  autoFocus,
}: CleanupGroupPickerProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const trimmed = query.trim();
  const matches = groups.filter(g =>
    g.name.toLowerCase().includes(trimmed.toLowerCase()),
  );
  const exact = matches.find(
    g => g.name.toLowerCase() === trimmed.toLowerCase(),
  );
  const showCreate = trimmed.length > 0 && !exact;
  type Item = { kind: 'group'; group: CleanupGroup } | { kind: 'create' };
  const items: Item[] = [
    ...matches.map(group => ({ kind: 'group' as const, group })),
    ...(showCreate ? [{ kind: 'create' as const }] : []),
  ];

  // Filtering can leave fewer items than the index that was highlighted
  const highlight = Math.max(0, Math.min(selectedIndex, items.length - 1));

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target instanceof Node ? e.target : null;
      if (!containerRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const pick = async (item: Item) => {
    if (item.kind === 'group') {
      onSelect(item.group.id);
    } else {
      const newId = await onCreate(trimmed);
      onSelect(newId);
    }
    setQuery('');
    setOpen(false);
  };

  return (
    <View ref={containerRef} style={{ position: 'relative' }}>
      <Input
        id={id}
        autoFocus={autoFocus}
        value={query}
        placeholder={placeholder ?? t('Type to search or create…')}
        onChangeValue={value => {
          setQuery(value);
          setOpen(true);
          setSelectedIndex(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (!open) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(Math.min(items.length - 1, highlight + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(Math.max(0, highlight - 1));
          } else if (e.key === 'Enter' && items[highlight]) {
            e.preventDefault();
            void pick(items[highlight]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      {open && items.length > 0 && (
        <View
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: 2,
            backgroundColor: theme.menuBackground,
            border: `1px solid ${theme.menuBorder}`,
            borderRadius: 6,
            // oxlint-disable-next-line actual/no-color-literals
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            zIndex: 10,
            maxHeight: 240,
            overflowY: 'auto',
          }}
        >
          {items.map((item, i) => {
            const active = i === highlight;
            const isCreate = item.kind === 'create';
            return (
              <View
                key={item.kind === 'group' ? item.group.id : '__create__'}
                onClick={() => void pick(item)}
                onMouseEnter={() => setSelectedIndex(i)}
                style={{
                  padding: '8px 10px',
                  cursor: 'pointer',
                  backgroundColor: active
                    ? theme.menuAutoCompleteBackgroundHover
                    : 'transparent',
                  fontSize: 12,
                  fontWeight: isCreate ? 500 : undefined,
                  color: isCreate
                    ? active
                      ? theme.menuAutoCompleteTextHover
                      : theme.noticeTextMenu
                    : active
                      ? theme.menuAutoCompleteTextHover
                      : theme.menuItemText,
                }}
              >
                {item.kind === 'group'
                  ? item.group.name
                  : `+ ${t('Create "{{name}}"', { name: trimmed })}`}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
