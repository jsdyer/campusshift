# Campus Shift

[Open Campus Shift](https://coolcode.ca/campusshift/) to compare Canadian and international enrolment at public colleges and universities. It runs from a checked-in dataset, with no account or file upload required.

<!-- coolcode:guide -->
Choose a school and two fall terms to see whether Canadian enrolment gains covered an international decline. Switch to the province view to find other schools with a similar pattern. In the separate IRCC chart, compare the same month across years to avoid treating a partial year as a full year.
<!-- /coolcode:guide -->

## Reading the figures

[Statistics Canada table 37-10-0232-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3710023201) measures fall program enrolments. A student can be counted in multiple programs. The comparison uses published totals, not sums of rounded components. For 2023/24 to 2024/25 this table shows 39,585 fewer international enrolments, while the [national release](https://www150.statcan.gc.ca/n1/daily-quotidien/261001/dq261001a-eng.htm) reports a drop of 39,582. Reporting changes, mergers, missing data and school-specific notes matter. Peer rankings leave out schools with missing comparison counts or flagged endpoints. The coverage percentage divides the Canadian gain by the size of the international decline. It can exceed 100%.

The [IRCC study permit workbook](https://www.ircc.canada.ca/opendata-donneesouvertes/data/EN_ODP-TR-Study-DLI_name_PT_Inst_type.xlsx) reports holders in the period when permits became effective. These counts have a different population, time frame and definition. Annual totals come from the workbook. A person may appear in multiple months. Suppressed counts remain blank on export. The latest year can be partial. Neither series establishes the impact of a particular policy.

Search terms stay in the browser. The share link encodes the selected geography, years, permit record and edition in its fragment. No local account, cookies or persistence are required. Opening source links visits a third party. The standard CoolCode site navigation and metrics scripts remain enabled.

## Expand or customize

1. Edit `config.json`. Add a StatCan geography key from `web/data/edition.json` to `presets`, for example `"21": "NSCC"`. Search already covers the entire table. Enter an exact IRCC institution name under the same key in `aliases` only after reviewing both sources. The match requires one name within the same region. Missing or ambiguous records stay independent.
2. For publisher URL changes update `statcan` and `ircc`. Review the schema, school identifiers and coverage before adjusting either minimum. Run `python3 scripts/refresh.py` from the repository root with Python 3.11+ and curl. The 99 MB enrolment ZIP is streamed through a CSV filter after download. The IRCC XLSX is parsed directly. Normal builds make no network requests.
3. Check `web/data/status.json` and the newest `web/data/history/index.json` entry. Each changed normalized edition is a content-addressed JSON file retaining all available years, coverage, presets and source checksums in its index. Unchanged results update the check time only. A failed validation leaves the previous release in place. The first capture is a record of what the sources reported on capture day, including past observations. It does not recover previous releases.
4. Run the checks below, inspect the browser screenshots, commit configuration and all changed files under `web/data/` together, then merge into main. The Pages workflow builds and publishes `dist/`. Never commit `dist/`. For title or scope changes also update the catalogue and guide via the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md).

## Checks and preview

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server --directory dist 8000
```

Adapted from Statistics Canada under the [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/reference/licence) and Immigration, Refugees and Citizenship Canada under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). These agencies have not endorsed this analysis.

## Source interruptions

An IRCC connection timeout can leave the Statistics Canada portion available. After verifying the prior edition checksum the collector can preserve the last good permit series while updating enrolment. The page flags that condition. The IRCC check date stays unchanged and the shared check date is the earlier of the two successful checks. An unreadable or incomplete workbook still fails validation. Scheduled weekly retries give both sources a chance to recover without losing changes.
