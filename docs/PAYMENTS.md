# Customer payments

Staff record a payment as a draft with a customer, method, amount, currency and financial account. Confirmation appends a `CUSTOMER_RECEIPT` financial transaction, a payment receipt snapshot and a customer-account credit in one transaction. Reversal requires a reason, checks the financial account balance, and records a matching cash outflow and AR debit.

The payment screen can allocate a draft receipt across issued invoices for the selected customer and currency. It displays invoice balances after confirmed allocations, and the API rechecks invoice ownership and remaining balances when the receipt is confirmed. Any unallocated remainder is an advance. Allocation balances can change between draft and confirmation, so a stale draft may need to be corrected in a future allocation-editing workflow.

Customer refund workflows beyond payment reversal, statement matching, bank import and payment gateways are not implemented.
