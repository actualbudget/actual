import type { IEnableBankingBank } from './bank.interface';
import IntegrationBank from './integration-bank';

const SasMastercardNorway: IEnableBankingBank = {
  ...IntegrationBank,

  matches(aspsp) {
    // Sync may send only the bank name after the session cache expires.
    return (
      aspsp?.name?.trim().toUpperCase() === 'SAS EUROBONUS MASTERCARD' &&
      (!aspsp.country || aspsp.country.toUpperCase() === 'NO')
    );
  },

  getFallbackBalance(balances) {
    // SAS Norway reports remaining credit in ITAV and outstanding debt in XPCD.
    const debt = balances.find(b => b.balanceType === 'XPCD');
    if (
      !debt ||
      !balances.every(b => b.balanceAmount.currency === 'NOK') ||
      !balances.some(b => b.balanceType === 'ITAV') ||
      !balances.some(b => b.balanceType === 'VALU')
    ) {
      return IntegrationBank.getFallbackBalance(balances);
    }

    const trimmed = debt.balanceAmount.amount.trim();
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return debt;
    }

    return {
      ...debt,
      balanceAmount: {
        ...debt.balanceAmount,
        amount: `-${trimmed.replace(/^\+/, '')}`,
      },
    };
  },
};

export default SasMastercardNorway;
