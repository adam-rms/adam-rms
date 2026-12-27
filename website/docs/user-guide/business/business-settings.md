---
sidebar_position: 33
title: Business Settings
---

# Business Settings

## Basic Settings
---
Basic settings cover a number of useful settings about your business, including business information and invoice settings.

:::note Permissions Required
BUSINESS:BUSINESS_SETTINGS:VIEW  
BUSINESS:BUSINESS_SETTINGS:EDIT  
:::

![Basic Settings](/img/tutorial/businesses/settings-basic.png)
*Business Settings*

The Basic Settings page includes the following information:
- Basic Business settings:
  - Name
  - Address 
  - Email Address
  - Phone Number
  - Website
- Business Logo
- Email Header
- Invoice Footer - Note on the bottom of all generated invoices
- Cable length colours - assign a colour to each length in metres, such as 5 or 1.5, for ease of identification. A cable whose length has no colour of its own gets the colour of the closest length
- Asset Statuses - used for asset dispatch
- Calendar Settings - configure how calendars are displayed across the dashboard

## Asset Tag Pattern
---
Assets added without a tag are given the next one in your business's asset tag pattern, which is set on the Barcodes settings page. The default is `A-{4}`, which gives `A-0001`, `A-0002` and so on.

A pattern has one counter: a number from 1 to 18 in curly brackets, which is the fewest digits the counter has. Text before and after the counter is kept as it is.

| Pattern | First tag |
| ------- | --------- |
| `A-{4}` | `A-0001` |
| `E-{7}` | `E-0000001` |
| `CABLE-{3}-LX` | `CABLE-001-LX` |

The counter carries on from the highest tag in your business that already matches the pattern, and gets longer when it runs out of digits. Changing the pattern does not change existing tags, and you can still enter a tag by hand. Each business has its own counter, so an asset transferred to a business that already uses its tag is given a new one.

:::note Permissions Required
BUSINESS:BUSINESS_SETTINGS:VIEW
BUSINESS:BUSINESS_SETTINGS:EDIT
:::

## Calendar Settings
---
Calendar settings allow you to customize how calendars are displayed across the AdamRMS dashboard.

:::note Permissions Required
BUSINESS:BUSINESS_SETTINGS:VIEW
BUSINESS:BUSINESS_SETTINGS:EDIT
:::

The Calendar Settings page includes:
- **Show Project Statuses**: Displays the status of each project alongside its name on the calendar.
- **Show SubProjects**: Choose whether to display subprojects as individual entries on the calendar.
- **Default Calendar View**: Set the default view (Month, Week, Day, or List) for the business calendar.
- **Custom Week Labels**: Enable or disable the use of custom labels for weeks.

### Week Labels
Calendars across AdamRMS usually use the week number of the year as the week number, but this can be overwritten on a week-by-week basis.

![Week Labels](/img/tutorial/businesses/settings-weekLabels.png)

The date of each label can be any date in the required week. If two labels for the same week are found, the one lower in the list will be used.

## Public Site
---
AdamRMS supports provides a number of widgets to business, to allow information about business assets to be shared publicly.  
For example, this can be used to show a list of vacancies for crew roles.

:::note Permissions Required
BUSINESS:BUSINESS_SETTINGS:VIEW  
BUSINESS:BUSINESS_SETTINGS:EDIT  
:::

![Public site settings](/img/tutorial/businesses/settings-publicSite.png)
*AdamRMS public site settings*

Currently, there is one widget available:

- **Crew Vacancies** - This shows a list of crew roles that are currently vacant.

You can enable different pieces of information to be shared from the Public site settings page for each of these widgets.

## Project Types
---
Project types are a way to change what elements of [Projects](./../projects/overview.md) are available to each project. AdamRMS provides a “Full Project” by default which has all elements enabled.

:::note Permissions Required
PROJECTS:PROJECT_TYPES:VIEW  
PROJECTS:PROJECT_TYPES:CREATE  
PROJECTS:PROJECT_TYPES:EDIT  
PROJECTS:PROJECT_TYPES:DELETE  
:::

![Custom project types](/img/tutorial/businesses/settings-types.png)
*Project types*

Each Project is split into the following sections that can be enabled or disabled on a Project Type basis:
- Finance - Should asset charge calculations occur, and is billing enabled.
- Files - Can projects have files associated with them
- Assets - Assign assets to projects
- Client Assignment - Is this project associated with a client or an internal event.
- Venue - Associate a venue with this project.
- Notes - Use notes and comments in the project
- Crew - Use Crew assignment and recruitment in this project.

## Project Statuses
---
Project statuses allow you to track the progress of a project. You can define custom statuses to fit your business workflow.

:::note Permissions Required
PROJECTS:PROJECT_STATUSES:VIEW
PROJECTS:PROJECT_STATUSES:CREATE
PROJECTS:PROJECT_STATUSES:EDIT
PROJECTS:PROJECT_STATUSES:DELETE
:::

Each project status has the following properties:
- **Name**: The name of the status (e.g., Draft, Confirmed, Cancelled).
- **Description**: A short description of what the status means.
- **Icon**: An icon to represent the status in lists and calendars.
- **Colours**: Custom foreground and background colours for the status label.
- **Cancelled (release assets)?**: If enabled, assets assigned to projects with this status are released and become available for other projects. This also removes the project from calendars and releases assigned crew, so only use it for cancelled projects. Projects that have finished should have a status without it, or they disappear from calendars and from the crew's list of past projects. It can't be turned off once it has been saved.

## Asset Statuses
---
Asset statuses are used to track individual assets during a project, particularly during the dispatch and return process.

:::note Permissions Required
BUSINESS:BUSINESS_SETTINGS:VIEW
BUSINESS:BUSINESS_SETTINGS:EDIT
:::

Each asset status includes:
- **Name**: The name of the status (e.g., In Warehouse, Dispatched, On Site, Returned).
- **Description**: A short description of the status.
- **Rank**: The order in which statuses appear.
- **Availability**: Whether assets with this status are considered available or unavailable for other projects.

## Pricing

By default, an asset is charged its day rate for every day of a project. **Pricing** lets you charge a number of day rates for a hire lasting a number of days instead, for example:

| From (days) | To (days) | Day rates charged |
| ----------- | --------- | ----------------- |
| 2 | 2 | 1.5 |
| 3 | 4 | 2 |
| 5 | 7 | 3 |

- Hires lasting a number of days that isn't covered are charged one day rate per day.
- On a project with a custom duration, the multipliers apply to its number of days. Each week is still charged one week rate, so with the example above 1 week and 2 days is charged as 1 week rate and 1.5 day rates.
- Assets with a custom price on a project aren't affected.

:::warning
Saving multipliers reprices every project, including past projects.
:::

If you don't use weekly rates, **Hide weekly rates** removes them from assets and projects. Weekly rates you've already set are kept, and projects with a custom duration in weeks still show it.

## Custom Categories
---
All Assets have an associated category that groups assets. AdamRMS comes with 29 sub-categories by default, but you can add new subcategories on a business basis.

:::note Permissions Required
ASSETS:ASSET_CATEGORIES:VIEW  
ASSETS:ASSET_CATEGORIES:CREATE  
ASSETS:ASSET_CATEGORIES:EDIT  
ASSETS:ASSET_CATEGORIES:DELETE  
:::

![Custom asset categories](/img/tutorial/businesses/settings-category.png)
*Asset Categories*

All subcategories have:
- A Name
- An Icon ([AdamRMS uses the Font Awesome Icon Set](https://fontawesome.com/v5.15/icons?d=gallery&p=2&m=free))
- A parent Category.

If you want to add a new parent category, please contact AdamRMS support.
