# NavIn

Before proposing any change to the app, read `docs/STYLE.md` and run its « Contrôle à chaque nouvelle fonction » (standing rule from Corban, 2/12/2026): the screens you touch follow its rules, a missing rule is added to the guide in the same pull request, and `npx vitest run src/styles` stays green. Say in the pull request what the check covered.

Concision (Corban, 3/12/2026): one way to do each thing. Add a button, a gesture, a menu or a screen only when nothing else already does the same thing; 👁 in a swiped menu only when nothing else shows the line. The same goes for what NavIn produces (Corban, 18/12/2026, rule F25): an image or a PDF says each piece of information once, NavIn and the date in the header, the footer only for what the header does not say (`src/features/publish/sayOnce.ts`). See « Concision : rien en double » in `docs/STYLE.md`.

Weather bulletin (Corban, 2/12/2026, rule M1): every rule of the bulletin lives in `docs/METEO.md`; a new rule from Corban goes there, with its test, in the same pull request. A new zone or basin follows `docs/METHODE-ZONE.md`.
