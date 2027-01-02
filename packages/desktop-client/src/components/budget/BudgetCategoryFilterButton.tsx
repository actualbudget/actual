import { useRef, useState } from 'react';
import type { CSSProperties, SVGProps } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgCheckmark, SvgFilter } from '@actual-app/components/icons/v1';
import { Menu } from '@actual-app/components/menu';
import { Popover } from '@actual-app/components/popover';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { usePrivacyMode } from '#hooks/usePrivacyMode';

import type { BudgetCategoryFilter } from './categoryFilter';

type BudgetCategoryFilterButtonProps = {
  value: BudgetCategoryFilter;
  /** The filters to offer, in menu order. */
  filters: BudgetCategoryFilter[];
  /** How many categories the selected filter shows. */
  count: number;
  /** How many categories each filter matches, shown in the menu once known. */
  counts?: Partial<Record<BudgetCategoryFilter, number>> | null;
  /** The filter's values are still loading, so the count is not final. */
  isLoading?: boolean;
  onChange: (value: BudgetCategoryFilter) => void;
  onMenuOpenChange?: (isOpen: boolean) => void;
  iconSize?: number;
  style?: CSSProperties;
};

export function BudgetCategoryFilterButton({
  value,
  filters,
  count,
  counts,
  isLoading = false,
  onChange,
  onMenuOpenChange,
  iconSize = 12,
  style,
}: BudgetCategoryFilterButtonProps) {
  const { t } = useTranslation();
  const triggerRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const labels: Record<BudgetCategoryFilter, string> = {
    all: t('All'),
    underbudgeted: t('Underbudgeted'),
    overbudgeted: t('Overbudgeted'),
    available: t('Available'),
    overspent: t('Overspent'),
  };

  const setMenuOpen = (open: boolean) => {
    setIsOpen(open);
    onMenuOpenChange?.(open);
  };
  const isFiltering = value !== 'all';
  // Counts would tell how many categories are over or under, which privacy
  // mode hides
  const isPrivacyEnabled = usePrivacyMode();
  const menuCounts = isPrivacyEnabled ? null : counts;

  return (
    <>
      <Button
        ref={triggerRef}
        variant="bare"
        aria-busy={isLoading}
        aria-label={
          isFiltering
            ? t('Filter categories: {{filter}}, {{count}} shown', {
                filter: labels[value],
                count,
              })
            : t('Filter categories')
        }
        aria-haspopup="menu"
        aria-expanded={isOpen}
        data-testid="budget-category-filter"
        onPress={() => setMenuOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 3,
          padding: 3,
          marginRight: 2,
          color: isFiltering ? theme.pageTextLink : 'currentColor',
          ...style,
        }}
      >
        <SvgFilter
          width={iconSize}
          height={iconSize}
          style={{ flexShrink: 0 }}
        />
        {isFiltering && (
          <View style={{ fontSize: 11, fontWeight: 600, ...styles.tnum }}>
            {count}
          </View>
        )}
      </Button>

      <Popover
        triggerRef={triggerRef}
        isOpen={isOpen}
        onOpenChange={() => setMenuOpen(false)}
        style={{ width: 180 }}
      >
        <Menu<BudgetCategoryFilter>
          onMenuSelect={filter => {
            onChange(filter);
            setMenuOpen(false);
          }}
          items={filters.map(filter => ({
            name: filter,
            text:
              menuCounts?.[filter] == null
                ? labels[filter]
                : t('{{filter}} ({{count}})', {
                    filter: labels[filter],
                    count: menuCounts[filter],
                  }),
            // A blank icon keeps the labels aligned with the checked one
            icon: filter === value ? SvgCheckmark : BlankIcon,
          }))}
        />
      </Popover>
    </>
  );
}

function BlankIcon(props: SVGProps<SVGSVGElement>) {
  return <svg aria-hidden {...props} />;
}
