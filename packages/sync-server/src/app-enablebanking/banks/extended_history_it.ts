import type { IEnableBankingBank } from './bank.interface';
import IntegrationBank from './integration-bank';

// The additional consent step fails at these banks; see #9741 and #10077.
const affectedAspsps = new Set([
  'WEBANK',
  'RAIFFEISENKASSE LANA',
  'RAIFFEISENKASSE MERAN',
  'RAIFFEISENKASSE PRAD-TAUFERS',
]);

const ExtendedHistoryItaly: IEnableBankingBank = {
  ...IntegrationBank,

  matches(aspsp) {
    return (
      aspsp?.country?.trim().toUpperCase() === 'IT' &&
      affectedAspsps.has(aspsp.name?.trim().toUpperCase() ?? '')
    );
  },

  transactionsExtendedHistory: false,
};

export default ExtendedHistoryItaly;
