# AgroSphere AI

## Platform

Responsive web app. The farmer workspace needs to work on a small phone and on desktop.

## Stack

Next.js, React and TypeScript for the web interface. FastAPI, SQLAlchemy, SQLite for local development and PostgreSQL for hosted setups.

## Users and purpose

Smallholder and medium-sized growers in Bangladesh need to identify what to check, prepare for rain and decide how to sell a harvest. A farmer starts from a plot. The plot ties together crop photos, follow-ups, weather evidence, prices and private records. Customers and operators have separate marketplace and admin tasks.

## Operating context

Farmers may have patchy connectivity, limited time and a small screen. Bangla and English are supported. A sample farm lets a first-time user learn the tools without entering account details. Saved notebook snapshots can be read offline.

## Capabilities and constraints

AgroDoctor screens potato and tomato photos, reports uncertainty and stores observations by plot. Follow-up and treatment references retain their source and current-label checks. Weather preparation distinguishes live data from sample rain and links to official flood information. Market comparisons expose the prices and costs behind the result. Marketplace orders and auctions have their own permissions. There is no card charging, crop diagnosis guarantee or chemical dosing. Existing accounts, API routes and private data boundaries apply across the redesign.

## Brand and product principles

Keep the AgroSphere identity and recognizable growing context. Show actions in plain language. Bring the most frequent tasks to the first screen and let users open details as needed. Keep sources and uncertainty near decisions. Treat Bangla, keyboard access, readable type, visible focus and reduced motion as part of the design.

## Evidence

Product specification in `PLAN.md`, implementation and verification in `docs/status.md`, and documented examples in the project's demo and application screens.
