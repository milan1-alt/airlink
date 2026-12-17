# AirLink • local file sharing

Move files between a laptop and phone on the same private Wi-Fi. Node.js hosts a temporary room and coordinates direct WebRTC connections. No external signaling service or npm install required.

## Run on Windows

1. Download the repository using **Code → Download ZIP** and extract it. The nested AirLink.zip is the original v1 archive.
2. Install Node.js 22 or newer. Double-click **AirLink.cmd** for an Edge app window, or run `node server.js` and open the printed localhost link.
3. Expand **Pair a phone via QR**. Choose the Wi-Fi IPv4 address listed by `ipconfig` and scan it from your phone. Keep both pages open.
4. Match the six-character label on the receiving screen to the sender’s device menu. Choose a file under **Direct send**. Tap Download on the receiver. Save it before closing the page.
5. Stop the server with Ctrl+C. The server needs a laptop or other Node host. GitHub hosts the source code.

## Two ways to transfer

| | Direct send | Shared room |
|---|---|---|
| Delivery | One selected connected browser | Anyone with the room link |
| Transport | WebRTC data channel with DTLS | Plain HTTP through the laptop |
| Storage | Receiver browser memory until saved | Temporary laptop folder until normal shutdown |
| Controls | In-session pause, resume and average send rate | Upload progress and multi-file queue |

Maximum 200 MiB per file. Direct transfers use 16 KiB chunks. Pause stops queueing new chunks, so buffered data may continue briefly. Speed includes pauses. Delivery means the receiver assembled the file in memory. Refreshing loses direct transfers. Large files may exceed mobile memory. Room uploads share a 1000 MiB session allowance.

## Privacy and limitations

Use trusted private Wi-Fi only. The room URL grants access. The host serves the UI and signaling over HTTP, so an active attacker or modified host could substitute code or peers. Direct channels encrypt traffic between peers but do not independently authenticate identities. Avoid sensitive files. Verify downloads before opening. A crash can leave temporary room files behind.

Discovery lists browsers that joined this room. No network scanning. Guest Wi-Fi isolation, browser restrictions or blocked WebRTC can prevent connections. Try a personal hotspot. Direct transfers never silently switch to shared uploads.

## Development

Run `node --test test.js` with Node.js 22+. Tests cover loopback file integrity, duplicate names, invalid paths, room access, QR generation, signaling and simulated direct transfers. For a manual check, open two devices, send a video, pause and resume, save the download and compare hashes.

The qr directory contains the QRCode implementation by Kazuhiko Arase (MIT), adapted by qrcode-terminal. See qr/LICENSE and source notices.
