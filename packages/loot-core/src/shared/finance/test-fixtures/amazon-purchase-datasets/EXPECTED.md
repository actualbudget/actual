# Synthetic fixture expectations

Every name, order number, message, address, payment marker and transaction described here is invented. These are consumer-observed example headers, not a guarantee about any Amazon export.

- `delivery.eml`: November 10, 2026 in the message's stated time zone; order `111-1111111-1111116`; summary `Delivered: Garden gloves`; amount and currency unknown. A synthetic manually selected bank debit could be -$18.00, but the message does not establish that amount or an automatic match.
- `Retail.OrderHistory.1.csv`: one order, containing two blue pencil packs and one ruled notebook. Currency USD; charge unknown despite repeated $25.00 aggregate. The invented address and card marker must not be copied to provider evidence. A synthetic bank debit of -$25.00 is a review candidate, not proof of a match.
- `Retail.OrdersReturned.Payments.1.csv`: one completed refund of $6.75 on November 6; pending $2.00 skipped with a warning. Product scope is unknown. A synthetic +$6.75 bank transaction on November 6 has the same direction and amount.
