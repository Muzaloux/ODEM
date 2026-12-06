# Public website

Public routes use the `en` and `fr` prefixes. The home page lists visible published categories; the catalogue and product pages expose only published records and never return purchase cost. Product request selections are held in `sessionStorage` and submitted as a business enquiry rather than a checkout.

Public metadata includes locale alternates. `/sitemap.xml` reads the current public catalogue at request time, and `/robots.txt` excludes locale-prefixed admin pages. Verify both against the configured production origin before release.
