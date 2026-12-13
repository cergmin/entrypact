# 06 · Language and region

Requested and implemented on 2026-12-13. See the [decision](../decisions.md#2026-12-13--language-and-region) and [frontend](01-frontend.md).

## Scenario and product requirements

A visitor can use the globe button on any page to choose a language and region separately. Show the detected language and region as initial values. Fall back to English and infer a likely region from the browser language when the tag lacks one. Use the [shared Select](01-frontend.md#shared-select) with an external label for each choice. Include language badges and region flags. Use [pastel mesh gradients](../../packages/frontend/src/styles/locale.css) based on representative flag colors behind each language's letters. Blend abstract, overlapping pools of color on an opaque base. Avoid gaps, literal stripes and crosses. Russian uses white above blue above red. Spanish uses a gold center between red areas. French, Irish and Italian use vertical arrangements. For English use diagonal blue and rose accents, shifting the blue toward the upper left in the US region. Provide solid alternatives for higher contrast. Keep the dialog name accessible without a visible heading. Show the translated name in a tooltip after 550 ms on hover or keyboard focus. Omit browser-default options, reset and apply buttons.

Support English, Russian, Serbian in both Latin and Cyrillic, Belarusian, Ukrainian, Kazakh, Spanish, Chinese, Arabic, Irish, Hebrew, French, Portuguese and Italian. A language appears under its own name. Region names use the active interface language. Allow combinations such as Russian in Ireland.

## Technical requirements

- [Resolve preferences](../../packages/common/locale.ts) from the first supported language in descending `Accept-Language` quality order. Skip malformed tags and zero weights. Apply explicit preferences independently. Use Serbian Cyrillic for an unspecified Serbian script.
- Generate [static views](../../packages/frontend/src/views/) for each [message catalog](../../packages/common/messages/index.ts) with Astro. The production listener and development middleware select files before delivery. Resolve the shared route table through Vite in development so new routes are localized without a server restart. Send `Content-Language` and vary by `Accept-Language` and `Cookie`. Keep internal variants private and enforce the same registration policy for every language. No SSR or client translation bundle is needed.
- Use the active language, script and region for dates and times. English has US, UK, Ireland, Australia and Canada variants. Spanish covers Spain, Mexico, Argentina and Latin America. Arabic covers Egypt, Saudi Arabia, the UAE and Morocco. Share translations wherever the wording matches. Other regions use the base translation and available Intl formats.
- Use `lang` and `dir` on the document. Mirror layout and directional actions for Arabic and Hebrew. Keep email and verification code input left to right. Preserve application names, slugs, user data, protocol fields and identifiers.
- Submit the [native form](../../packages/frontend/src/components/LanguagePicker.astro) to `POST /api/locale`. Validate origin, supported values and a local return path. Store the two preferences in a host-only HttpOnly SameSite=Lax cookie for one year with Secure over HTTPS. Selecting an option submits its form immediately. Send `keep` for the other preference. With scripts enabled, apply the current theme to the detached HTML before replacing the page. Keep the settings panel open. On phones use the [second drawer screen](01-frontend.md#mobile-drawers) for the list. Restore focus to the changed control.

## Acceptance criteria

- A browser requesting Arabic in Egypt gets a right-to-left page before JavaScript runs. Without supported preferences the page is in English.
- A visitor can change one setting without losing the other, reload or navigate with and without scripts.
- Load [search aliases](../../packages/common/locale-search.ts) on demand. Search localized names in every supported language, codes and common aliases regardless of the interface language. Ignore case, diacritics, spaces and punctuation. Show exact matches followed by prefix matches. Fall back to substring matching when neither matches. `UK` and `U.K.` return the United Kingdom followed by Ukraine. `England` and `Великобритания` find the United Kingdom. `Castellano` finds Spanish.
- Scripted search handles empty results and supports arrow keys, Enter and Escape. Desktop lists reach the viewport edge with a small margin and shrink for short results. Mobile lists keep the search field and back button stationary. Without scripts, the lists remain usable through native submit buttons. The static catalog can only show a region when it identifies one.
- Labels, accessibility text, validation, password requirements and account pages use the selected language. Check the title, picker and response language on passkey enrollment, authenticator setup, recovery codes and both verification screens with Russian selected. Catalogs contain the same keys and interpolation parameters. Use the localized sign-in title for the heading and document title. Use a separate verb for actions. Omit terminal full stops from errors, retaining punctuation between sentences.
- Invalid preferences cannot set arbitrary cookies or redirect to external URLs. A translated URL cannot open private registration.

## Assumptions and open questions

The first translation uses Simplified Chinese and European Portuguese. Arabic uses shared written Modern Standard Arabic with regional vocabulary. Local spoken dialects are outside the current catalogs. Native speaker review is pending. See [AUC on Arabic varieties](https://www.aucegypt.edu/academics/arabic-language-and-culture-program/FAQ) and [W3C on browser language priorities](https://www.w3.org/International/questions/qa-lang-priorities).
