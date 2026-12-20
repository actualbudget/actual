import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Menu } from '@actual-app/components/menu';
import { Popover } from '@actual-app/components/popover';

export function FxImpactCurrenciesButton({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: string[] | null;
  onChange: (codes: string[] | null) => void;
}) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button ref={triggerRef} onPress={() => setIsOpen(true)}>
        <Trans>Currencies</Trans>
      </Button>
      <Popover
        triggerRef={triggerRef}
        placement="bottom end"
        isOpen={isOpen}
        onOpenChange={() => setIsOpen(false)}
      >
        <Menu
          onMenuSelect={name => {
            if (name === 'all') {
              onChange(null);
              return;
            }
            const current = selected ?? options;
            onChange(
              current.includes(name)
                ? current.filter(code => code !== name)
                : [...current, name],
            );
          }}
          items={[
            {
              name: 'all',
              text: t('All currencies'),
              toggle: selected === null,
            },
            Menu.line,
            ...options.map(code => ({
              name: code,
              text: code,
              toggle: selected === null || selected.includes(code),
            })),
          ]}
        />
      </Popover>
    </>
  );
}
