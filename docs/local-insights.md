# Local report insights and comparisons

The report and **Daten einordnen** share the same local, deterministic insight
builder (`app/insights.js`). Those calculations need no AI, API key, external
request, or benchmark dataset. Source records and identifiers stay in page
memory. A separate [optional AI appendix](optional-ai.md) can send an explicitly
approved, filtered summary; it does not change these local calculations.

## Every selected metric

For each selected platform and metric, show a measured summary, a comparison or
the reason it is unavailable, and a metric-specific interpretation/check.
Unavailable metrics remain unavailable. Unselected metrics are not included.

- **Posts:** imported posts divided by the inclusive number of calendar days in
  the filter. This is the publication density represented by the import, not
  proof of complete posting activity or of zero posts on unrepresented days.
  Daily LinkedIn tables cannot supply a post count.
- **Interactions, views, impressions, reach, attributed new followers, clicks:**
  arithmetic mean, median, minimum, and maximum of *present* values, within each
  platform. Units are an imported post or an imported day record, never a
  deduplicated person. Explicit zeros participate; missing cells do not.
- **Rate:** the existing weighted numerator/denominator calculation, not an
  average or median of per-post percentages. Rate definitions remain separate.
- **Partial coverage:** always shown, with known/total record counts. Partial
  means can be biased and do not support change claims.
- **One observation:** explicitly not a reliable “typical” value. There is no
  invented minimum sample size that would certify statistical significance.
- **Mean above median:** when visible at the displayed precision, note that
  individual high values can lift the mean; invite checking the distribution
  locally. Do not infer the best content or a causal explanation.

Means use up to two decimals. Very small nonzero values are labeled below the
display precision instead of becoming a displayed zero. Report overview totals
retain the same formatting as the results page.

## Internal previous-period comparisons

The baseline is the immediately preceding, non-overlapping interval with the
same inclusive calendar-day length as the selected filter. Arithmetic uses UTC
calendar dates to avoid DST and locale-dependent boundaries.

The model computes aggregate statistics for the baseline **in memory**, after
the same deduplication rules as the current period. The current result, its
totals, and its selected period are not changed by baseline calculations.
An overflowing baseline sum becomes unavailable instead of preventing a valid
current analysis.

An automatic comparison requires:

1. Actual records in both windows for the selected platform.
2. The platform's observed import date range to span both complete windows.
   This is a conservative admission rule, **not evidence of export completeness**.
3. Matching sets of account, scope, source type, and normalized content category.
   Identifier sets are checked privately, not retained in result aggregates.
   Matching sets do not prove equal proportions of formats/accounts.
4. No conflicting snapshots for that platform or unresolved Facebook post/video
   overlap.
5. Present, complete values for that metric in both windows.
6. Matching rate definitions when comparing rates.

When LinkedIn post exports lack an account ID, both cohorts must come from the
same source file. Different files are not assumed to describe the same account.
Even within one export, account identity and source completeness cannot be
independently verified.

For count metrics, compare **means per imported post/day record**, not totals
that can change simply because more posts were imported. For posts themselves,
compare the count in equally long windows. For rates, show **percentage-point**
differences. An old value of zero permits only an absolute count/mean change,
not an infinite or fabricated percentage increase.

No observations in a prior window are treated as “no comparison data,” not as
a zero baseline. To enable comparison, explicitly import earlier data and select
a narrower current interval. The default full-import interval usually has no
earlier baseline.

## Interpretation limits

These are descriptive comparisons of the supplied records, not statistical
significance tests, a platform ranking, or claims of good/bad performance.
For content exports, dates select publication cohorts with cumulative metrics:
older posts had more time to acquire views/interactions. A difference is **not**
an activity trend, causal content effect, or a matched-age performance comparison.
LinkedIn daily tables instead refer to activity days; missing days are not filled
with zeros or silently included in a calendar-day average.

Reach is not a deduplicated audience, clicks are not conversions, attributed
followers are not net account growth, and platforms' interaction/click/rate
definitions are not interchangeable. The hints make these limits explicit.

## AI and external comparisons

AI is optional, not necessary to calculate these statistics. With the option off,
nothing is sent to an external provider. The separately configured AI option
requires explicit approval of a filtered-summary preview before each request;
see [optional-ai.md](optional-ai.md).

An externally verified benchmark feed is not implemented. It would need
compatible benchmark sources and dates, not just generated text.
Aggregation alone does not establish anonymity: small cohorts, identifiers,
filenames, precise dates, or unusual combinations can reveal sensitive facts.
Do not silently enable uploads or treat this document as consent to transmit.

Downloaded PDFs are still explicit, local aggregate reports. As before, they
remain on the user's device after the app's data-discard action.
