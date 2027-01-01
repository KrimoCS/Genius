# Genius homepage load test

Run from the website repository with the lockfile dependencies installed.

```sh
npm run build
node tests/load/home.mjs
node tests/load/home.mjs --cold
```

Each invocation serves the production `dist` folder from Vite on a new, OS-assigned
`127.0.0.1` port and closes it afterward. There is no external target, proxy or
redirect following. The script exits with an error if any visit fails.

The default test opens one HTTP/1.1 connection per visitor in groups of 50 with a
small SVG request. It verifies socket reuse for each subsequent homepage request.
The `--cold` test opens all connections in a wave simultaneously. Neither mode
retries failed visits. Both run one unmeasured warm-up visit first.

Each timed wave starts all visits together. Each visitor requests the HTML, two
fonts, logo, entry and React scripts, stylesheet, underline SVG and gradient
worker in sequence. A complete visit requires HTTP 200 and the expected byte
count on every request. Measurements exclude connection probes. Latencies are
for complete visits only, so a low latency alongside many failures can mislead.

## Local results

Measured on Windows on 2027-01-01 with Node 24.22.3 and Vite 8.4.4. Both tests
used the same build with entry `index-CRZbvvKF.js` and 529,597 uncompressed
bytes across nine requests per visit.

### Established connections

| Visitors | Completed | Failed | Successful GETs | Median | 95th percentile | Wave time |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 100 | 0 | 900 | 310 ms | 310 ms | 0.31 s |
| 500 | 500 | 0 | 4,500 | 1,370 ms | 1,370 ms | 1.38 s |
| 1,000 | 1,000 | 0 | 9,000 | 2,431 ms | 2,434 ms | 2.44 s |

### Simultaneous new connections

| Visitors | Completed | Failed | Successful GETs | Median | 95th percentile | Wave time |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 100 | 0 | 900 | 339 ms | 339 ms | 0.34 s |
| 500 | 232 | 268 | 2,088 | 724 ms | 729 ms | 0.74 s |
| 1,000 | 232 | 768 | 2,088 | 724 ms | 728 ms | 0.73 s |

The two larger cold bursts hit `ECONNREFUSED` while opening local TCP
connections, before HTTP. The load generator and Vite share one process on one
machine. These results describe that setup only. They cannot establish Vercel
capacity, browser rendering speed or backend throughput.

## Build comparison

Compared with the previous local build (`index-DpPcBffZ.js`), initial JavaScript
fell from 348,300 to 321,502 bytes, a 7.7% reduction excluding the unchanged
worker. React now has its own 188,581-byte cacheable file. Opening Study for the
first time loads 33,581 bytes of JavaScript and 8,384 bytes of CSS separately.

## Integrated build retest

After adding the inner tab transitions and final mobile header spacing,
`index-Ba3NTOH1.js` and the React chunk total 321,586 bytes. This is still a
7.7% drop from 348,300 bytes. Each visit fetched 529,675 bytes in nine assets.

| Connections | Visitors | Completed | Failed | Successful GETs | Median | 95th percentile |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Established | 100 | 100 | 0 | 900 | 313 ms | 313 ms |
| Established | 500 | 500 | 0 | 4,500 | 1,406 ms | 1,411 ms |
| Established | 1,000 | 1,000 | 0 | 9,000 | 3,678 ms | 3,685 ms |
| New | 100 | 100 | 0 | 900 | 366 ms | 371 ms |
| New | 500 | 232 | 268 | 2,088 | 733 ms | 738 ms |
| New | 1,000 | 232 | 768 | 2,088 | 734 ms | 739 ms |

The 1,000-visitor established-connection p95 varied by 1.25 seconds between
runs. Both runs had the same cold connection failures. Use an independent
client and an authorized, isolated staging environment to estimate capacity
before setting service targets. Measure browser interactivity separately.
