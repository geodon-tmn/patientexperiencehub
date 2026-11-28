---
name: Comfidental production boundaries
description: Release scope, design authority and patient privacy rules for the ComfiDental production system.
---

ComfiDental (Comfidental Inc., Belleville, St Michael, Barbados) is now a production system: real bookings, staff accounts and patient records are stored in Postgres. Follow the approved homepage design and the supplied ComfiDental logo (blue wordmark, green tagline "Comfort. Confidence. Care.").

**Scope:** Release 1 (live booking, staff calendar, availability, manage/cancel links, content editing, security, reports) and Release 2 (intake, waiting list, attendance confirmation, feedback, recalls, advanced reporting). WhatsApp and email delivery are deliberately NOT built yet — the notification layer records messages with status 'disabled' until a provider is approved.

**How to apply:** Collect the minimum patient data. Never log patient details, never put treatment or health details in patient messages, and keep health intake data encrypted. Do not invent staff, qualifications, reviews or clinical claims; photography remains conceptual until the practice supplies real photos. Do not enable messaging providers without explicit approval.
