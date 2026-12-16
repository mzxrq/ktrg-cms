# Concept: analytics and the monthly report

What we want to build and why, in plain words. The building steps are in [task.md](task.md); the full design is in
[superpowers/specs/2026-12-16-manager-report-design.md](superpowers/specs/2026-12-16-manager-report-design.md).

## The problem
We need to tell our manager how the site is doing. Today the admin shows visits and some totals, but there is no report,
no device or browser data, and no way to take the raw data out and make our own graphs.

## The idea
1. **Save** one raw row every time someone opens a page.
2. **Export** those rows as CSV, to use in Excel, Google Sheets, Looker Studio or anything else.
3. **Show** the main graphs on a report page in the admin.
4. **Turn it into a PDF.**
5. **Email the PDF** to the manager every month, if an admin has switched that on.

## What we want to know

| # | Question | Graph | Do we have it today? |
|---|---|---|---|
| 1 | New or repeat visitors? | Two lines, by month | No |
| 2 | Desktop, mobile or tablet? | Donut | No |
| 3 | Which browser? | Bars | No |
| 4 | Which country, prefecture, city? | Bars | Yes (on Linux it needs Cloudflare) |
| 5 | How many visits per page, by month? | Lines | Yes, saved daily |
| 6 | How many users by age range, gender, registration year, and visits by OS? | Bars and donuts | Age, gender, year: yes. OS: no |
| 7 | How many visits per course and per place, by month? | Top 10 + table | Yes, saved daily |
| 8 | How did users find us? | Bars | Yes, asked after sign-up |

## Example of the raw data

| time | page | visitor | device | os | browser | country | prefecture | city |
|---|---|---|---|---|---|---|---|---|
| 12-16 09:14 | /routes/2 | new | mobile | iOS | Safari | JP | Osaka | Sakai |
| 12-16 13:02 | /rallies | repeat | desktop | Windows | Edge | JP | Wakayama | Wakayama |

## The admin screen for the email

```
Monthly report email

  Send automatically      [ OFF ]        <- off by default

  Send to                 manager@company.co.jp   [x]
                          [+ Add email]

  When                    1st of every month

                          [ Send me a test ]  [ Save ]
```

## Rules
- Never save the IP address, email or user ID with a visit.
- Only admins can export, and every export is logged.
- Raw rows are deleted after 2 years. Monthly totals are kept.
- The privacy policy is updated **before** we start saving raw data.
- Visitors who turn on Do Not Track get no raw row.
- Age and gender leave the system as totals only, never one row per user.
- The automatic email is **off** until an admin turns it on.

## Not in this version
- Following one person from page to page (journeys, funnels), or time spent on the site.
- Old data for the new fields. Device, browser, OS and new/repeat start on the day this goes live.
- Google Analytics or other outside tools.
