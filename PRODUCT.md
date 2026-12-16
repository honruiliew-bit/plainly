# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People with no finance background who want to understand the economy they live in. Four groups, weighted equally for the beta:

- Students
- Early-career workers
- Renters
- First-time savers

They meet a finance headline that assumes knowledge they don't have (bond yields, rate holds, core inflation), and they skip it, even though the story moves their rent, loans, savings and job. Their job is to understand what happened, how it works, and what it means for them, without studying finance.

Readers are global: the Americas, Europe and Asia.

## Product Purpose

Plainly rewrites finance news into plain explanations. Every story gets three parts:

1. **What happened**, in plain words.
2. **How it works**: the concept underneath, taught as a framework.
3. **How it affects you**: who gains, who loses and, with a short private profile, how it reaches the reader's own situation.

The gap it closes is explanation, not access to the news.

Success for the beta: readers open deep dives, ask follow-up questions and save stories. That is the evidence used to decide on a Product Hunt launch.

## Positioning

A magazine explainer, not a textbook, a quiz or a market tracker. Each story is tied to its source. Event facts come only from the source text, and anything the source doesn't say is shown openly under "Not in the story". General economics fills in the mechanism. The original headline sits next to the plain rewrite.

## Operating Context

- **Daily brief:** one brief a day, written after 11:00 UTC.
- **Feed:** a live feed refreshed every 10 minutes from finance RSS sources.
- **Explain:** readers paste a headline, an article, a question or a link.
- **Deep dives:** a reader opens one from a card, reads it and asks follow-up questions.
- **Access:** guests can read the Brief and the Feed. An account unlocks Explain, Saved, follow-up questions and the personal profile.

## Capabilities and Constraints

- **Stack:** Next.js 14 frontend; FastAPI backend; Supabase for auth and Postgres; Claude (default `claude-haiku-4-5`) through forced tool calls.
- **Claude spend:** capped daily (`DAILY_CLAUDE_USD`). Guests have tight deep-dive limits.
- **Sources:** mostly US and UK today. Coverage across the Americas, Europe and Asia is the goal, and is not built yet.
- **Full text:** used only where terms allow (public-domain government sources, licensed APIs). Otherwise Plainly works from the RSS summary and links to the original.
- **Terminology:**
  - **Brief:** the daily summary.
  - **Feed:** the live story cards.
  - **Deep dive:** the full explainer for one story.
  - **Explain:** explaining something the reader pasted.
  - **Saved:** stories the reader kept.
  - **You:** the reader's interests and situation.
  - **"Not in the story":** what the source leaves out.
- **Open decision:** how examples handle currency and local context for non-US readers.

## Brand Commitments

- **Name:** Plainly, with "ly" set in the accent colour in the wordmark.
- **Line:** "Financial news, explained like you are a person."
- **Voice:**
  - Plain, short and specific.
  - No em dashes, no filler, no hype.
  - Every AI-written surface carries "Not financial advice".

## Evidence on Hand

- AccessED Hacks (Devpost, education-access hackathon): placed in the top 9 submissions, December 2026.
- Devpost thumbnail: `plainly-thumbnail.png` (1200x800, in the original project folder).
- Seven product screenshots from September 2026: `../plainly-gallery/`.
- Live, real stories and a daily brief are in the production database.
- **Not on hand:** no user testimonials, usage numbers or press yet. Do not invent them.

## Product Principles

1. **Deep-dive explainers, not quizzes or lessons.**
2. **Facts about the event come only from the source.** General economics fills in how things work. Gaps are stated, never invented.
3. **Information, never advice.** No buy, sell, refinance or switch.
4. **Low effort to run.** The backend refreshes itself and writes the daily brief with no human in the loop.
5. **Education first, not profit.**

## Accessibility & Inclusion

- Readers have no finance background, so every term is explained in context, with up to five jargon terms decoded per deep dive.
- A global, multilingual audience is a goal. Reading-level options, read-aloud and translation are not built yet.
- The tabs need keyboard support.
