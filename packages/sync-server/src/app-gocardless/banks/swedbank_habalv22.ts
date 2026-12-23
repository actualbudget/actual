import * as d from 'date-fns';

import type { IBank } from './bank.interface';
import Fallback from './integration-bank';

export default {
  ...Fallback,

  institutionIds: ['SWEDBANK_HABALV22'],

  /**
   * The actual transaction date for card transactions is only available in the remittanceInformationUnstructured field when the transaction is booked,
   * or for pending credit card purchases with a prefix.
   */
  normalizeTransaction(transaction, booked) {
    const editedTrans = { ...transaction };

    // Pending credit card purchases can be prefixed, e.g. "Bez procentiem līdz <date>; PIRKUMS ..."
    const cardText =
      transaction.remittanceInformationUnstructured?.match(
        /(?:^|; )(PIRKUMS.*)/,
      )?.[1];

    if (cardText) {
      if (!booked && !transaction.creditorName) {
        const creditorNameMatch = cardText.match(
          /^PIRKUMS [\d*]+ \d{2}\.\d{2}\.(?:\d{2} \d{2}:\d{2}|\d{4}) [\d.]+ \w{3}\b.*? \(\d+\) (.+)/,
        );

        if (creditorNameMatch) {
          editedTrans.creditorName = creditorNameMatch[1];
        }
      }

      const dateMatch = cardText.match(/^PIRKUMS [\d*]+ (\d{2}\.\d{2}\.\d{4})/);

      if (dateMatch) {
        const extractedDate = d
          .parse(dateMatch[1], 'dd.MM.yyyy', new Date())
          .toISOString();

        editedTrans.date = extractedDate;
      }
    }

    return Fallback.normalizeTransaction(transaction, booked, editedTrans);
  },
} satisfies IBank;
