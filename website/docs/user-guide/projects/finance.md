---
sidebar_position: 24
title: Project Finance
---

# Project Finance
---

Project finance allows you to track hire, crew and purchasing costs for each project.

:::note Permissions Required
PROJECTS:PROJECT_PAYMENTS:VIEW  
PROJECTS:PROJECT_PAYMENTS:CREATE  
PROJECTS:PROJECT_PAYMENTS:EDIT  
PROJECTS:PROJECT_PAYMENTS:DELETE  
PROJECTS:EDIT:INVOICE_NOTES  
PROJECTS:PROJECT_PAYMENTS:VIEW:FILE_ATTACHMENTS  
PROJECTS:PROJECT_PAYMENTS:CREATE:FILE_ATTACHMENTS  
:::

![Finance Dashboard](/img/tutorial/projects/finance-dashboard.png)
*Finance Dashboard*

## Adding Costs
---

AdamRMS automatically calculates equipment hire costs, but you can add additional costs to a project in the following categories:
- Sub-Hires
- Staffing Costs
- Sales  

Each of these items requires the following information:  
- Quantity
- Supplier
- Description
- Amount

![Add staffing cost to a project](/img/tutorial/projects/finance-add.png)
*Adding Staffing cost to the project*

## Receiving Payments
---

You can record the receiving of payments in each project.  
A payment consists of the following information:

- Payment date
- Reference
- Payment Method:
  - Credit Card
  - Debit Card
  - Bank Transfer
  - Cash
  - Cheque
  - Other
- Description
- Amount received.

![Recording Payment](/img/tutorial/projects/payment-recieved.png)
*Adding a payment record*

## Editing and Duplicating
---

Each cost and payment in the Finance tab has buttons to:

- **Edit** it, for example to correct an amount. You can't change a cost into a different category: delete it and add it again instead. This needs the `PROJECTS:PROJECT_PAYMENTS:EDIT` permission.
- **Duplicate** it, which opens the form to add a new one with the same details already filled in. Files attached to the original aren't copied. This needs the `PROJECTS:PROJECT_PAYMENTS:CREATE` permission.

When upgrading from a version without the `PROJECTS:PROJECT_PAYMENTS:EDIT` permission, it is given to every role that could already both create and delete payments. You can give it to other roles in the business's permission settings.

## Quotes
---
Quotes are documents you can share with clients before a committing to a project. You can customise them to include as much information as you want.  
They can also be used as printouts of project assets.

The footer on the quote can be customised in the business settings (permission 83 is required for this).


![Creating an Quote](/img/tutorial/projects/finance-quote-new.png)
*Create a Quote*

Quotes are stored in the Invoices and Quotes tab, and count towards your business file quota.
Every generated quote is stored, so you can track the history of the project through quotes.

![A Sample Quote](/img/tutorial/projects/finance-quote.png)
*An example quotes*


## Invoices
---
Invoices are documents you can share with clients that sum up a project. You can customise them to include as much information as you want.  
They can also be used as printouts of project assets. 

The footer on the invoice can be customised in the business settings (permission 83 is required for this).


![Creating an Invoice](/img/tutorial/projects/finance-invoice-new.png)
*Create an Invoice*

Invoices are stored in the Invoices and Quotes tab, and count towards your business file quota.
Every generated invoice is stored, so you can track the history of the project through invoices.

![A Sample Invoice](/img/tutorial/projects/finance-invoice.png)
*An example invoice*

## Related Features

- [Ledger](../business/ledger.md) -- view all payments across the business in one place
- [Clients](../business/clients.md) -- view total paid and outstanding balances per client
- [Business Settings](../business/business-settings.md#basic-settings) -- customise invoice and quote footers
- [Project Assets](./assets.md) -- asset pricing, discounts, and custom prices that feed into the finance calculations