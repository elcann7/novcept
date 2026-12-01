# Translations

`en.ts` is the source dictionary (dotted keys grouped by screen). Every file in `langs/` is a `Dict`, so `tsc` fails when a key is missing. Plural groups use `.one/.other` (plus `.few/.many` for ru, uk, pl and `.zero/.two/.few/.many` for ar); call `t("common.songs", { count })`. Code outside React uses `tr()`; never store translated text in persisted data.

**Only en and az were written by hand. All other languages were machine-written and should be reviewed by native speakers**, in particular the Ripple brand word and short button labels.
