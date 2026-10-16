import { useRef, useState } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Popover } from '@actual-app/components/popover';
import type { AccountEntity } from '@actual-app/core/types/models';

import { AccountSelector } from '#components/reports/AccountSelector';

export function FxImpactAccountsButton({
  accounts,
  selected,
  onChange,
}: {
  accounts: AccountEntity[];
  selected: string[] | null;
  onChange: (ids: string[]) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button ref={triggerRef} onPress={() => setIsOpen(true)}>
        <Trans>Accounts</Trans>
      </Button>
      <Popover
        triggerRef={triggerRef}
        placement="bottom end"
        isOpen={isOpen}
        onOpenChange={() => setIsOpen(false)}
        style={{ padding: 10, maxHeight: 400, overflowY: 'auto' }}
      >
        <AccountSelector
          accounts={accounts}
          selectedAccountIds={selected ?? accounts.map(account => account.id)}
          setSelectedAccountIds={onChange}
        />
      </Popover>
    </>
  );
}
