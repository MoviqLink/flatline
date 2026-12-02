---
inclusion: always
---

# Privacy

- Volunteer devices (probes, sensors, receivers, sentinels) are never drawn as individual points below country level. They are aggregated into cells. A cell of about 10 km is shown only when it holds at least 3 devices. On a world or continent view the cells are 100 km or larger and may show any count.
- Device identifiers from public sources are used for counting and are not displayed, with one exception.
- The exception is the amateur radio call sign. The operator transmits it and the source publishes it, and it is the only stable key of a receiver. A call sign is kept as the receiver's id and may be shown, next to the credit of the source. The observatory adds nothing about the operator: no name, no licence record, no lookup of any kind. The position of a receiver stays as coarse as that of any other device.
- A sentinel report contains only: charging true or false, the event time, a random per-tab id, and an approximate zone derived on the server at city level or coarser. No IP address is stored. No cookies, no accounts, no analytics.
- The sentinel page says this in plain words before it starts, and has an obvious stop button.
- A node is a sentinel that its owner installs on purpose. Its report holds the same fields, with two differences: the random id is kept in a local file so that it survives a restart, and the zone is the one the owner typed, a country or a cell of about 100 km, never an address or coordinates. A line sent over radio carries no id at all.
- A query that arrives over radio is answered and forgotten. The gateway keeps the sender's address only in memory and only for as long as its rate limit needs.
- Nothing personal is committed: no names, emails, tokens or local paths.
