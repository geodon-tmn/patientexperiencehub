# Comfidental Inc. — Website Prototype

A frontend-only client demonstration for Comfidental Inc., a family dental practice in Belleville, St Michael, Barbados. Built with React, TypeScript, Vite, Tailwind CSS, React Router and Lucide icons. It has no backend, database, authentication, analytics, cookies or local/session storage.

## Run

In Replit, start the configured **artifacts/comfidental: web** workflow. It supplies the port and base path automatically.

For a standalone terminal outside the managed workflow:

```bash
pnpm install
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/comfidental run dev
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/comfidental run build
pnpm --filter @workspace/comfidental run typecheck
```

## Structure

- `src/config/site.ts` — practice name, wordmark text, brand colours, phone, WhatsApp number (currently `null`), address, directions URL, opening hours, social links, photography, appointment durations, simulated availability, prototype mode, testimonial visibility.
- `src/config/services.ts` — service list, clinical copy, FAQs and booking types.
- `src/lib/availability.ts` — simulated availability. Uses Barbados time (`America/Barbados`), blocks past dates and times already passed today, Wednesdays, Sundays (unless `sundayAvailable`), and Saturday afternoons. Slots must finish before closing time.
- `src/context/booking.tsx` — booking state, kept only in React memory. It is cleared when the visitor leaves `/book*`, resets, or returns home from the confirmation page. Nothing is written to router history state or browser storage, so a refresh clears it.
- `src/components/` — layout (header, mobile menu, footer, WhatsApp demo panel, prototype information dialog, floating WhatsApp button, mobile booking bar), primitives and booking components.
- `src/pages/` — `/`, `/services`, `/services/:slug`, `/about`, `/contact`, `/book`, `/book/confirmation`, `/privacy`, plus a 404 page.

## Replacing content

- **Logo:** change `practice.logoText` or swap the `Wordmark` component in `src/components/primitives.tsx` for an image.
- **Photographs:** replace `src/assets/photos/hero.jpg` and `comfort.jpg` and update the alt text in `site.photography`. Converting them to WebP/AVIF is recommended. This wasn't done here because no image tooling was available.
- **Contact details / hours:** edit `site.contact` and `site.hours`.
- **WhatsApp:** set `contact.whatsappNumber` after the practice confirms it. Until a live integration exists, every WhatsApp control only opens the demonstration panel.
- **Testimonials:** `showTestimonials` is `false`. Turn it on only after verified reviews are supplied. Until then the section shows labelled placeholders only.

## Provisional content needing client approval

- Typographic wordmark. The official logo hasn't been supplied.
- Hero and comfort photographs. These are AI-generated conceptual placeholders and don't show the actual Comfidental team or patients.
- All service descriptions, "what to expect" and "how to prepare" text, and FAQs.
- The About page values copy, plus the team and biography placeholders.
- The footer practice description.
- Appointment durations and simulated availability.
- Social links. None are configured, and there's no email address.

Verified from the brief: practice name, Belleville, St Michael location (general area only, no street address), telephone +1 (246) 622-6634, opening hours, and "since 2013".

## Future production integrations

- Scheduling and availability backend, connected to the practice's calendar or practice-management system
- WhatsApp Business API for confirmations and reminders, using the verified number
- Privacy notice and consent handling for real patient data
- Removing `noindex` and adding verified structured data and SEO
- Analytics, if needed, without collecting patient information

## Verification limitations

The TypeScript typecheck passes. The preview server started successfully without startup errors. Homepage screenshots were inspected at desktop (1440 × 1000) and mobile (390 × 844) sizes; both rendered without visible clipping or browser errors. The availability implementation was inspected for Barbados timezone handling, closed days, past slots and appointments ending before closing.

No automated tests, interactive end-to-end tests, Lighthouse audits, comprehensive accessibility audits or full target-width checks have been run in this first build. Screenshots do not verify interactive navigation, the complete booking journey, keyboard focus or screen-reader behaviour. The implementation targets WCAG 2.2 AA, but compliance and all specified viewport widths remain unverified.
