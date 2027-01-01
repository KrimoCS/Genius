# Genius

Genius turns a class syllabus into a planner. Paste a schedule or import a PDF, Word document, PowerPoint file, image or text file. Review the dates, mark exams and assignments, and export a calendar file. Study guides pull concepts and practice questions from each class. Assignment prompts and class notes feed editable rough drafts that open a week before the due date.

## Run this preview

Use Node.js 24 and npm. In the repository folder, run `npm ci` followed by `npm run dev`. Open the local address printed by Vite. Use `npm run build` and `npm run preview` to try the production build.

This branch is a standalone version of the interface. Class data stays in local storage in the browser that saved it. Clearing that storage removes the data. Optional email or phone profiles encrypt the planner on this device. These identifiers do not verify ownership. There is no email or SMS delivery or password recovery. Reloading closes the profile. No API key or hosting credentials are included. Document readers and fonts are bundled during setup. Optional voice input uses your browser’s dictation service.

## What to check

The scanner uses US month-first dates and rule-based extraction, including English OCR. Compare the review screen with your original syllabus, especially tables, holidays, recurring dates and missing years. Guides and draft starters use text from the selected class. Add your own evidence and check the wording before using a draft. Calendar exports are one-time snapshots.

## Planner details

- **Classes** manages courses, colors and planning-outline preferences.
- **Deadlines** includes a full timeline, assignment and exam filters, weekly readings, course dates and completed work. Dates marked “week only” or “TBA” stay distinct from exact deadlines.
- **Drafts** prepares editable starters as material is saved and makes them available seven calendar days before each assignment. Edited drafts are preserved.
- **Study** opens a Socratic tutor alongside practice questions, guides, flashcards, source editing and a print view. Try the binary search or photography samples with an empty planner. For your own material, select a class, choose a source and pick a topic in the skill map.
- **Apple Calendar** exports a one-time .ics file. You can select a course, add reminders and include weekly reading blocks.
- The homepage gradient flows automatically without pointer input. It moves gently with reduced motion enabled and stops rendering when it scrolls out of view.
- See [server](server/README.md) for the optional authenticated storage components.

## Study tutor

Answer in your own words or ask for a hint. After a first attempt you can compare your reasoning with the source. Confirm or adjust your suggested level from 0 to 5. It is a self-assessment. Weaker topics return for review sooner. Saving a level keeps the topic, level and review time with the source. Replacing the source text resets its map. Replies stay in memory and sample progress ends when you leave Study.

The tutor builds questions from local notes. When the browser has an on-device language model ready, it can generate follow-up questions. A supported browser may offer a separate model download. Guided questions still work without a model or network. No API key is required.

## Privacy and testing

New visits open the syllabus input directly. The terms still require users to be at least 13 and to have guardian permission if under 18. Genius no longer asks for an age range or a guardian declaration. Dictation and saving the input preference require separate permission. Restrictions already set in an older tab remain in effect for that session. Profile passwords must be at least eight characters. The site does not send marketing emails or collect payments.

Find the policy pages and Cookie settings in the footer. Open Data & help for deletion, request templates and license notices. Full syllabus retention requires a separate opt-in. Use Classes → Planner settings for data export. See [the privacy and accessibility review](SAFETY.md) for the implementation checklist, third-party inventory, review limitations and items still open before a public launch.

Run `npm test` on Node.js 24. Tests use generated credentials, fictional identifiers and sample classes. Run `npm run test:preview` for production build checks covering escaped labels, client configuration, public routes and security headers. See the [security boundaries and release checks](SAFETY.md#security-boundaries) before hosting.

## Interface and sharing

The deadline list labels work due today, tomorrow and on past days in the planner time zone. Date ranges, weekly items and unconfirmed dates retain their original labels. The progress bar counts completed dates across the selected classes. The Study deck tracks the current card.

The Home walkthrough plays automatically while it’s in view. A cursor moves between the five steps and zooms in on each action. In Study it tries “Lens opening” for a question on contrast, then explains the difference between aperture and contrast. Choose any step to try the photography example yourself. Keyboard focus or editing an answer holds the preview. Reduced motion uses shorter cursor paths and a gentler zoom.

The calendar preview highlights three dates. Only the download button creates a sample calendar file, with no reminders or invitations. The walkthrough leaves your planner untouched.

The share card contains only Genius branding. Set `VITE_SITE_ORIGIN` to your public HTTPS origin at build time for absolute social preview URLs. Local builds use a relative asset. The card and the page must be accessible to any service that generates a link preview.
