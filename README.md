# TV ops wall

Turn a spare TV into an ops-centre wall: a live attack map, a map of your own network, and your website at a glance.

![Global threat map](docs/threat.png)

| Network operations | Website live |
|---|---|
| ![Network map](docs/network.png) | ![Website](docs/site.png) |

It runs on sample data straight away, so you can see it on your TV first and connect your own systems afterwards. There are maps for every country, and nothing to build or install beyond Docker (or Node).

## 1. Start it

You need a computer that stays on: a home server, NAS, Raspberry Pi or old PC.

**With Docker:**

```bash
git clone https://github.com/louij2/tv-ops-wall.git
cd tv-ops-wall
docker compose up -d
```

**Without Docker**, with [Node](https://nodejs.org) 18 or newer:

```bash
git clone https://github.com/louij2/tv-ops-wall.git
cd tv-ops-wall
node server.js
```

Open `http://<that computer's IP address>:8080` in a browser. You should see the wall, marked **SAMPLE DATA**.

## 2. Put it on the TV

- **Android TV or Google TV box:** install a kiosk browser app (for example Fully Kiosk Browser) and set the address above as its start page.
- **A Raspberry Pi or PC plugged into the TV:** `chromium --kiosk http://<IP address>:8080`
- **Casting from Home Assistant**, with no app on the TV: see [docs/home-assistant.md](docs/home-assistant.md).

To protect the TV from burn-in, the whole picture slowly drifts by a few pixels and the screens take turns. On an OLED or plasma TV, also keep its own pixel shift on, turn the brightness down and switch it off overnight.

The three screens take turns, a minute each. Choose which ones, and for how long, in the address:

| Address | Shows |
|---|---|
| `http://<IP address>:8080/` | all three, 60 seconds each |
| `/?s=threat` | only the threat map |
| `/?s=network,threat&every=120` | two of them, 2 minutes each |

## 3. Make it yours

```bash
cp config.example.json config.json
```

Open `config.json` in a text editor and change two things first:

1. **`home`**: your location, so the attack lines land on you.
2. **`country`** and **`sites`**, under `network`: your country's two-letter code, and any other places you want on the map.

Save it. The wall updates itself within a minute or two, with no restart. The numbers are still samples, but the map is yours.

## 4. Connect your real data

The wall reads from **Prometheus** (server numbers), **Loki** (logs), or any web address that returns JSON. You don't need Grafana.

1. Put your Prometheus and Loki addresses under `sources`.
2. Change `"sample": true` to `"sample": false` for one screen. Start with `network`.
3. Open `http://<IP address>:8080/check`. It lists every query as **OK** or **FAILED**, with the reason.
4. Fix or delete whatever failed, then move on to the next screen.

| Screen | What you need | Guide |
|---|---|---|
| Network operations | Prometheus with [node_exporter](https://github.com/prometheus/node_exporter) on your servers. Add [blackbox_exporter](https://github.com/prometheus/blackbox_exporter) for links to other places | [settings.md](docs/settings.md) |
| Global threat map | A decoy server (honeypot), or a firewall log that includes countries | [threat-map.md](docs/threat-map.md) |
| Website live | Whatever counts your visitors | [settings.md](docs/settings.md) |

No Prometheus yet? Leave that screen on sample data, or take it off the wall with `?s=`.

## If something looks wrong

| You see | Do this |
|---|---|
| CONFIG ERROR | Open `/check`. It is usually a missing comma or quote in `config.json` |
| "Not set up, or no data" in a box | That box has no query, or the query found nothing. `/check` says which |
| `cannot reach prometheus` | In Docker, `localhost` means the container itself. Use the computer's IP address |
| The page won't load | Port 8080 may be taken. Change `8080:8080` to `8090:8080` in `docker-compose.yml`, then run `docker compose up -d` |
| Jerky on an old TV box | It draws up to 24 frames a second and slows down on weak boxes. Closing other apps helps |

To update later: `git pull`, then `docker compose restart`. Your `config.json` is left alone.

## Keep it at home

The page has **no password**, and it shows your network. Don't open its port to the internet. To see it when you're out, use a VPN such as Tailscale or WireGuard. Your Prometheus and Loki addresses and passwords stay on the server and are never sent to the wall's page. `/check` does show query errors, so treat it as private too.

## Good to know

- On the threat map, a country means where the attacking machine is, not who is behind it.
- The moving lines are drawn at random in proportion to the last 24 hours. The labelled ones match the top line of "Latest attempts".

## Credits

Code: [MIT](LICENSE). World and country maps: [Natural Earth](https://www.naturalearthdata.com), public domain. British district borders, via [martinjc/UK-GeoJSON](https://github.com/martinjc/UK-GeoJSON): contains National Statistics and OS data © Crown copyright and database right, [Open Government Licence v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Fonts: Rajdhani and Share Tech Mono, SIL Open Font License (texts in `public/fonts`).
