# Casting from Home Assistant

Home Assistant can show the wall on a Chromecast, Google TV or Android TV box, with nothing installed on the TV.

**You need:**
- Home Assistant reachable on an **https** address, with its Cast integration set up.
- The wall on an **https** address too, through your reverse proxy (SWAG, Caddy, Nginx Proxy Manager). The TV's cast page is https and refuses to show a plain http page inside it. Many cast devices use Google's DNS, so the name must also resolve there. Allow only your home network in the proxy.

If that is too much, use a kiosk browser app on the TV instead. Plain http is fine there.

## 1. A dashboard holding the wall

In `configuration.yaml`:

```yaml
lovelace:
  dashboards:
    tv-wall:
      mode: yaml
      title: TV wall
      filename: dashboards/tv-wall.yaml
      show_in_sidebar: false
```

In `dashboards/tv-wall.yaml`:

```yaml
views:
  - title: Wall
    path: wall
    type: panel
    cards:
      - type: iframe
        url: https://wall.example.com/
        aspect_ratio: "56.25%"
```

Restart Home Assistant.

## 2. Keep it on the TV

Change `media_player.living_room_tv` to your TV. This starts the wall when the TV has shown nothing for 3 minutes, and leaves it alone while you watch something.

```yaml
automation:
  - alias: TV wall when idle
    triggers:
      - trigger: state
        entity_id: media_player.living_room_tv
        to: ["idle", "off"]
        for: "00:03:00"
    actions:
      - action: cast.show_lovelace_view
        data:
          entity_id: media_player.living_room_tv
          dashboard_path: tv-wall
          view_path: wall
```

Some TVs start the wall again soon after you switch them off. If yours does, remove `"off"`.
