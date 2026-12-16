# Real attacks on the threat map

The map needs a log of attacks in [Loki](https://grafana.com/oss/loki/), with a two-letter `country` on each line. The usual source is a **honeypot**: a decoy server that pretends to be open and records everyone who tries to get in. Leave `"sample": true` until you have one.

## Safety first

A honeypot invites attackers. **Keep it away from everything you care about.** Put it on a cheap rented server, or on a separate network that cannot reach your home devices, and never reuse a real password on it. If that sounds unfamiliar, use a rented server.

## What to run

1. **The decoy.** [Cowrie](https://github.com/cowrie/cowrie) pretends to be a server login, and records the passwords people try. [OpenCanary](https://github.com/thinkst/opencanary) pretends to be remote desktop, databases and more.
2. **Loki**, to store the logs.
3. **[Grafana Alloy](https://grafana.com/docs/alloy/latest/)**, to read the decoy's log, look up each address's country and send it on.
4. **A country database.** DB-IP's free [IP to Country Lite](https://db-ip.com/db/download/ip-to-country-lite) in MMDB format works. Download a fresh one each month, and credit DB-IP if you publish the results.

## Alloy settings

This is cut down from a setup that is in use. Change the paths and the Loki address.

```alloy
local.file_match "honeypot" {
  path_targets = [
    {__path__ = "/var/log/cowrie/cowrie.json", job = "honeypot", source = "honeypot"},
  ]
}

loki.source.file "honeypot" {
  targets    = local.file_match.honeypot.targets
  forward_to = [loki.process.honeypot.receiver]
}

loki.process "honeypot" {
  stage.json {
    expressions = { src_ip = "src_ip", dst_port = "dst_port", eventid = "eventid" }
  }
  stage.geoip {
    source  = "src_ip"
    db      = "/etc/alloy/dbip-country-lite.mmdb"
    db_type = "country"
  }
  stage.structured_metadata {
    values = { src_ip = "", dst_port = "", eventid = "", country = "geoip_country_code" }
  }
  forward_to = [loki.write.default.receiver]
}

loki.write "default" {
  endpoint { url = "http://192.168.1.10:3100/loki/api/v1/push" }
}
```

The queries in `config.example.json` match this. Set `"sample": false` under `threat`, then open `/check`.

## Using a firewall or web log instead

Anything in Loki with a country works. Change `{source="honeypot"}` to your own log, and leave out `words` if nobody is guessing passwords. In `log`, `text` can use any field on the line: `"blocked on port {dst_port}"`.
