# Settings

Everything lives in `config.json`. Start from `config.example.json`, and use `/check` to test as you go.

## Where a number comes from

Every box takes one of these:

| Write | To get |
|---|---|
| `"prom": "count(up)"` | a Prometheus query |
| `"loki": "sum(count_over_time({job=\"web\"}[24h]))"` | a Loki query that returns numbers |
| `"json": "http://192.168.1.10:5000/stats"` | any web address that returns JSON |
| `"number": 3` | a fixed number |

Inside JSON, a quote within a query is written `\"`.

Extras for any of them:

| Setting | Does |
|---|---|
| `label`, `unit`, `decimals` | the text under the number, `"%"` or `" ms"` after it, digits after the point |
| `scale` | multiplies the number: `1000` turns seconds into milliseconds |
| `warn`, `bad` | amber and red from this number up. Add `"lowIsBad": true` to flip it |
| `by` | for lists: which label is the name |
| `names` | nicer names: `{ "192.168.1.10:9100": "Server" }`. Two names set to the same text are added together |
| `empty` | the number to show when the query finds nothing, usually `0` |
| `title`, `note` | the heading of a list or heatmap |

## Reading any web address

For `http://192.168.1.10:5000/stats` returning `{ "visits": { "today": 41 } }`:

```json
{ "label": "Visitors", "json": "http://192.168.1.10:5000/stats", "items": "visits", "value": "today" }
```

For a list such as `{ "data": [ { "country": "GB", "total": 12 } ] }`:

```json
{ "json": "http://192.168.1.10:5000/countries", "items": "data", "name": "country", "value": "total" }
```

Add `"token": "..."`, or `"user"` and `"password"`, if it needs a login.

## The screens

**network**: `country`, `zoom` (`name`, `km`, `lon`, `lat`), `sites`, `status` (6), `numbers` (6), `strip` (3), `bars` (a list), `heatmap` (24 hours), `zones` (a list), `failing` (a list).
A site inside the zoomed box or the country is drawn in place. One further away gets a line off the edge of the map, pointing roughly towards it.

**threat**: `total`, `headline` (3), `countries`, `targets`, `words`, `hours`, `log`. See [threat-map.md](threat-map.md).

**site**: `visitors` and `blocked` (lists), `week` (7 days, hour by hour), `status` (6), `numbers` (3), `bars` (a list).

Countries must be two-letter codes (`GB`, `US`). `heatmap`, `hours` and `week` draw history, so they need `prom` or `loki`. For `week`, count one hour at a time, for example `sum(increase(http_requests_total[1h]))`.

## Environment variables

`PORT` (default 8080) and `CONFIG` (default `./config.json`).
